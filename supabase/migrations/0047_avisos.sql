-- Aba "Avisos" (pedido do Pedro, 24/12/2026): avisos da plataforma separados
-- por área, aviso programado por ele e notificação de verdade no celular.
--
-- Só acrescenta: uma tabela nova (avisos_programados), duas funções novas,
-- um gatilho novo em vitrine_avisos e um agendamento novo no pg_cron.
-- Nenhuma tabela, coluna, função ou dado que já existia muda.

-- ---------------------------------------------------------------------
-- Avisos programados pelo lojista
-- ---------------------------------------------------------------------
create table if not exists public.avisos_programados (
  id uuid primary key default gen_random_uuid(),
  loja_id uuid not null default public.phoneitz_current_loja_id() references public.lojas (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  titulo text not null check (char_length(btrim(titulo)) between 2 and 80),
  detalhe text check (detalhe is null or char_length(detalhe) <= 300),
  area text not null default 'tarefas' check (area in ('financeiro', 'loja', 'clientes', 'tarefas')),
  quando timestamptz not null,
  repetir text not null default 'nunca' check (repetir in ('nunca', 'diario', 'semanal', 'mensal')),
  concluido_em timestamptz,
  notificado_para timestamptz,
  criado_em timestamptz not null default now()
);

create index if not exists avisos_programados_loja_idx on public.avisos_programados (loja_id, quando);
create index if not exists avisos_programados_pendentes_idx on public.avisos_programados (quando) where concluido_em is null;

alter table public.avisos_programados enable row level security;

create policy "avisos_programados: equipe lê" on public.avisos_programados
  for select to authenticated using (public.phoneitz_tem_acesso_loja(loja_id));
create policy "avisos_programados: equipe cria" on public.avisos_programados
  for insert to authenticated with check (public.phoneitz_tem_acesso_loja(loja_id) and user_id = auth.uid());
create policy "avisos_programados: equipe muda" on public.avisos_programados
  for update to authenticated using (public.phoneitz_tem_acesso_loja(loja_id)) with check (public.phoneitz_tem_acesso_loja(loja_id));
create policy "avisos_programados: equipe apaga" on public.avisos_programados
  for delete to authenticated using (public.phoneitz_tem_acesso_loja(loja_id));

grant select, insert, update, delete on public.avisos_programados to authenticated;

-- ---------------------------------------------------------------------
-- Envio dos avisos programados para o celular (a cada 5 minutos)
-- ---------------------------------------------------------------------
-- Manda 1 notificação por ocorrência, para quem criou o aviso. Aviso que
-- venceu há mais de 6 horas (ex.: as notificações ainda não estavam ligadas)
-- não é mandado atrasado: só aparece na aba Avisos.
create or replace function public.phoneitz_enviar_avisos_programados()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_aviso record;
  v_project_url text := 'https://rurqtctrbzxppeickltz.supabase.co';
  v_service_key text;
  v_url text;
begin
  select decrypted_secret into v_service_key
  from vault.decrypted_secrets
  where name = 'service_role_key'
  limit 1;

  if v_service_key is null then
    return;
  end if;

  for v_aviso in
    select ap.id, ap.user_id, ap.loja_id, ap.titulo, ap.detalhe, ap.area, ap.quando
    from public.avisos_programados ap
    where ap.concluido_em is null
      and ap.quando <= now()
      and ap.quando > now() - interval '6 hours'
      and ap.notificado_para is distinct from ap.quando
  loop
    update public.avisos_programados set notificado_para = v_aviso.quando where id = v_aviso.id;

    begin
      insert into public.notificacoes_log (user_id, loja_id, tipo, chave_dedupe, titulo, corpo)
      values (v_aviso.user_id, v_aviso.loja_id, 'programado', 'programado:' || v_aviso.id || ':' || v_aviso.quando,
        v_aviso.titulo, coalesce(nullif(btrim(v_aviso.detalhe), ''), 'Aviso que você programou'));
    exception when unique_violation then
      continue;
    end;

    v_url := '/avisos';
    perform net.http_post(
      url := v_project_url || '/functions/v1/send-push',
      headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_service_key),
      body := jsonb_build_object('user_id', v_aviso.user_id, 'title', v_aviso.titulo,
        'body', coalesce(nullif(btrim(v_aviso.detalhe), ''), 'Aviso que você programou'), 'url', v_url)
    );
  end loop;
end;
$$;

revoke all on function public.phoneitz_enviar_avisos_programados() from public;
revoke all on function public.phoneitz_enviar_avisos_programados() from anon, authenticated;

select cron.schedule(
  'phoneitz-avisos-programados',
  '*/5 * * * *',
  $$select public.phoneitz_enviar_avisos_programados()$$
);

-- ---------------------------------------------------------------------
-- Cliente pediu "me avise quando chegar" na loja: avisa a equipe na hora
-- ---------------------------------------------------------------------
-- Nunca impede o pedido do cliente: qualquer erro aqui é engolido.
create or replace function public.phoneitz_notificar_pedido_aviso()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project_url text := 'https://rurqtctrbzxppeickltz.supabase.co';
  v_service_key text;
  v_user uuid;
  v_oque text;
  v_titulo text := 'Cliente esperando um modelo';
  v_corpo text;
begin
  begin
    select decrypted_secret into v_service_key
    from vault.decrypted_secrets
    where name = 'service_role_key'
    limit 1;

    if v_service_key is null then
      return new;
    end if;

    select coalesce(m.nome, new.linha) into v_oque
    from (select 1) x
    left join public.vitrine_modelos m on m.slug = new.modelo_slug;

    v_corpo := split_part(btrim(new.nome), ' ', 1) || ' quer saber quando chegar ' || coalesce(v_oque, 'um iPhone') ||
      case when new.capacidade_gb is null then ''
           when new.capacidade_gb >= 1024 then ' de ' || (new.capacidade_gb / 1024) || ' TB'
           else ' de ' || new.capacidade_gb || ' GB' end;

    for v_user in
      select distinct u from (
        select l.user_id as u from public.lojas l where l.id = new.loja_id
        union
        select lm.user_id from public.loja_membros lm
        where lm.loja_id = new.loja_id and lm.user_id is not null and lm.aceito_em is not null
      ) t where u is not null
    loop
      begin
        insert into public.notificacoes_log (user_id, loja_id, tipo, chave_dedupe, titulo, corpo)
        values (v_user, new.loja_id, 'cliente_aviso', 'cliente_aviso:' || new.id, v_titulo, v_corpo);
      exception when unique_violation then
        continue;
      end;

      perform net.http_post(
        url := v_project_url || '/functions/v1/send-push',
        headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_service_key),
        body := jsonb_build_object('user_id', v_user, 'title', v_titulo, 'body', v_corpo, 'url', '/avisos')
      );
    end loop;
  exception when others then
    return new;
  end;
  return new;
end;
$$;

revoke all on function public.phoneitz_notificar_pedido_aviso() from public;
revoke all on function public.phoneitz_notificar_pedido_aviso() from anon, authenticated;

drop trigger if exists vitrine_avisos_notificar on public.vitrine_avisos;
create trigger vitrine_avisos_notificar
  after insert on public.vitrine_avisos
  for each row execute function public.phoneitz_notificar_pedido_aviso();
