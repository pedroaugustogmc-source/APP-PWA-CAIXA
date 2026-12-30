-- 0060: lote "vendas" aprovado pelo Pedro com SIM (25/12/2026, noite). Só ACRESCENTA: nenhuma linha é apagada nem alterada.
--  1. venda_extras: checklist de entrega, preço anunciado de cada item (o desconto dado) e venda casada.
--  2. venda_fotos_entrega + cofre privado 'entregas': foto da entrega guardada na venda, com a autorização do cliente.
--  3. Devolução sem apagar: a venda fica no histórico (marcada como devolvida) e o aparelho volta ao estoque.
--  4. entregas_agendadas: fila de entregas com hora, local e lembrete (vira aviso no celular).
--  5. configuracoes.mei_aberto_em: faturamento do ano contra o limite do MEI.
--  6. Trava: a data da venda não pode ser no futuro.

-- ---------------------------------------------------------------------
-- 1. Extras da venda
-- ---------------------------------------------------------------------
create table if not exists public.venda_extras (
  venda_id uuid primary key references public.vendas (id) on delete cascade,
  loja_id uuid not null default public.phoneitz_current_loja_id() references public.lojas (id) on delete cascade,
  checklist jsonb not null default '{}'::jsonb,
  itens jsonb not null default '[]'::jsonb,
  venda_casada boolean not null default false,
  criado_por uuid default auth.uid(),
  criado_em timestamptz not null default now(),
  constraint venda_extras_formato check (
    jsonb_typeof(checklist) = 'object' and jsonb_typeof(itens) = 'array'
    and pg_column_size(checklist) + pg_column_size(itens) < 20000
  )
);
create index if not exists venda_extras_loja_idx on public.venda_extras (loja_id);

create or replace function public.phoneitz_venda_extras_ok()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_loja uuid;
begin
  select v.loja_id into v_loja from public.vendas v where v.id = new.venda_id;
  if v_loja is null then
    raise exception 'VENDA_EXTRAS: venda não encontrada.' using errcode = 'P0001';
  end if;
  new.loja_id := v_loja;
  if tg_op = 'INSERT' then
    new.criado_em := now();
    new.criado_por := auth.uid();
  else
    new.venda_id := old.venda_id;
    new.criado_em := old.criado_em;
    new.criado_por := old.criado_por;
  end if;
  return new;
end;
$$;
drop trigger if exists phoneitz_venda_extras_ok on public.venda_extras;
create trigger phoneitz_venda_extras_ok before insert or update on public.venda_extras
  for each row execute function public.phoneitz_venda_extras_ok();

alter table public.venda_extras enable row level security;
drop policy if exists "venda_extras: equipe lê" on public.venda_extras;
create policy "venda_extras: equipe lê" on public.venda_extras
  for select to authenticated using (public.phoneitz_tem_acesso_loja(loja_id));
drop policy if exists "venda_extras: equipe registra" on public.venda_extras;
create policy "venda_extras: equipe registra" on public.venda_extras
  for insert to authenticated with check (public.phoneitz_tem_acesso_loja(loja_id));
drop policy if exists "venda_extras: dono corrige" on public.venda_extras;
create policy "venda_extras: dono corrige" on public.venda_extras
  for update to authenticated using (public.phoneitz_e_dono_da_loja(loja_id)) with check (public.phoneitz_e_dono_da_loja(loja_id));
grant select, insert, update on public.venda_extras to authenticated;

-- ---------------------------------------------------------------------
-- 2. Foto da entrega (cofre privado; não se troca nem se apaga)
-- ---------------------------------------------------------------------
create table if not exists public.venda_fotos_entrega (
  id uuid primary key default gen_random_uuid(),
  venda_id uuid not null references public.vendas (id) on delete cascade,
  loja_id uuid not null default public.phoneitz_current_loja_id() references public.lojas (id) on delete cascade,
  caminho text not null unique check (char_length(caminho) between 10 and 300),
  autorizou_postar boolean not null default false,
  tirada_em timestamptz not null default now(),
  criado_por uuid default auth.uid()
);
create index if not exists venda_fotos_entrega_venda_idx on public.venda_fotos_entrega (venda_id);

create or replace function public.phoneitz_foto_entrega_ok()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_loja uuid;
begin
  if tg_op = 'UPDATE' then
    -- só a autorização de postar muda (o cliente pode autorizar depois)
    new.id := old.id; new.venda_id := old.venda_id; new.loja_id := old.loja_id; new.caminho := old.caminho;
    new.tirada_em := old.tirada_em; new.criado_por := old.criado_por;
    return new;
  end if;
  select v.loja_id into v_loja from public.vendas v where v.id = new.venda_id;
  if v_loja is null then
    raise exception 'FOTO_ENTREGA: venda não encontrada.' using errcode = 'P0001';
  end if;
  if new.caminho not like v_loja::text || '/' || new.venda_id::text || '/%' then
    raise exception 'FOTO_ENTREGA: caminho fora da pasta da venda.' using errcode = 'P0001';
  end if;
  new.loja_id := v_loja;
  new.tirada_em := now();
  new.criado_por := auth.uid();
  return new;
end;
$$;
drop trigger if exists phoneitz_foto_entrega_ok on public.venda_fotos_entrega;
create trigger phoneitz_foto_entrega_ok before insert or update on public.venda_fotos_entrega
  for each row execute function public.phoneitz_foto_entrega_ok();

alter table public.venda_fotos_entrega enable row level security;
drop policy if exists "venda_fotos_entrega: equipe vê" on public.venda_fotos_entrega;
create policy "venda_fotos_entrega: equipe vê" on public.venda_fotos_entrega
  for select to authenticated using (public.phoneitz_tem_acesso_loja(loja_id));
drop policy if exists "venda_fotos_entrega: equipe envia" on public.venda_fotos_entrega;
create policy "venda_fotos_entrega: equipe envia" on public.venda_fotos_entrega
  for insert to authenticated with check (public.phoneitz_tem_acesso_loja(loja_id));
drop policy if exists "venda_fotos_entrega: dono muda a autorização" on public.venda_fotos_entrega;
create policy "venda_fotos_entrega: dono muda a autorização" on public.venda_fotos_entrega
  for update to authenticated using (public.phoneitz_e_dono_da_loja(loja_id)) with check (public.phoneitz_e_dono_da_loja(loja_id));
grant select, insert on public.venda_fotos_entrega to authenticated;
grant update (autorizou_postar) on public.venda_fotos_entrega to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('entregas', 'entregas', false, 10485760, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

drop policy if exists "entregas storage: equipe envia" on storage.objects;
create policy "entregas storage: equipe envia" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'entregas'
    and array_length(storage.foldername(name), 1) = 2
    and (storage.foldername(name))[1] = public.phoneitz_current_loja_id()::text
  );
drop policy if exists "entregas storage: equipe vê" on storage.objects;
create policy "entregas storage: equipe vê" on storage.objects
  for select to authenticated
  using (bucket_id = 'entregas' and (storage.foldername(name))[1] = public.phoneitz_current_loja_id()::text);

-- ---------------------------------------------------------------------
-- 3. Devolução sem apagar
-- ---------------------------------------------------------------------
alter table public.vendas add column if not exists devolvida_em timestamptz;
alter table public.vendas add column if not exists devolucao_motivo text;
alter table public.vendas add column if not exists devolucao_valor numeric(12, 2);
alter table public.vendas add column if not exists devolucao_destino text;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'vendas_devolucao_ok') then
    alter table public.vendas add constraint vendas_devolucao_ok check (
      (devolucao_motivo is null or char_length(devolucao_motivo) <= 300)
      and (devolucao_valor is null or devolucao_valor >= 0)
      and (devolucao_destino is null or devolucao_destino in ('estoque', 'separado'))
    );
  end if;
end;
$$;

-- A venda devolvida vira 'cancelada' (fica no histórico e sai das contas, como toda venda não concluída).
-- O aparelho volta ao estoque para vender de novo ('estoque') ou fica separado como devolvido ('separado').
-- O aparelho que veio na troca e o cashback não mudam: o lojista combina com o cliente.
create or replace function public.phoneitz_devolver_venda(p_venda_id uuid, p_motivo text, p_valor numeric, p_destino text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_loja uuid;
  v_status text;
  v_total numeric;
  v_item record;
begin
  select v.loja_id, v.status::text into v_loja, v_status from public.vendas v where v.id = p_venda_id;
  if v_loja is null or not public.phoneitz_e_dono_da_loja(v_loja) then
    raise exception 'DEVOLUCAO: venda não encontrada ou só o dono da loja registra devolução.' using errcode = 'P0001';
  end if;
  if v_status <> 'concluida' then
    raise exception 'DEVOLUCAO: essa venda já foi devolvida.' using errcode = 'P0001';
  end if;
  if p_destino is null or p_destino not in ('estoque', 'separado') then
    raise exception 'DEVOLUCAO: escolha se o aparelho volta para o estoque ou fica separado.' using errcode = 'P0001';
  end if;
  if char_length(btrim(coalesce(p_motivo, ''))) < 3 or char_length(p_motivo) > 300 then
    raise exception 'DEVOLUCAO: escreva o motivo (até 300 letras).' using errcode = 'P0001';
  end if;
  select coalesce(sum(i.preco_unitario * i.quantidade), 0) into v_total from public.venda_itens i where i.venda_id = p_venda_id;
  if p_valor is null or p_valor < 0 or p_valor > v_total then
    raise exception 'DEVOLUCAO: o valor devolvido vai de R$ 0 até o total da venda.' using errcode = 'P0001';
  end if;

  for v_item in select i.aparelho_id, i.acessorio_id, i.quantidade from public.venda_itens i where i.venda_id = p_venda_id loop
    if v_item.aparelho_id is not null then
      update public.aparelhos
        set status = (case when p_destino = 'estoque' then 'em_estoque' else 'devolvido' end)::public.status_aparelho
        where id = v_item.aparelho_id and loja_id = v_loja and status = 'vendido';
    elsif v_item.acessorio_id is not null and p_destino = 'estoque' then
      update public.acessorios set quantidade_estoque = quantidade_estoque + v_item.quantidade
        where id = v_item.acessorio_id and loja_id = v_loja;
    end if;
  end loop;

  update public.vendas
    set status = 'cancelada', devolvida_em = now(), devolucao_motivo = btrim(p_motivo),
        devolucao_valor = round(p_valor, 2), devolucao_destino = p_destino
    where id = p_venda_id;
end;
$$;
revoke all on function public.phoneitz_devolver_venda(uuid, text, numeric, text) from public, anon;
grant execute on function public.phoneitz_devolver_venda(uuid, text, numeric, text) to authenticated;

-- ---------------------------------------------------------------------
-- 4. Fila de entregas (com lembrete no celular, pelos avisos programados)
-- ---------------------------------------------------------------------
create table if not exists public.entregas_agendadas (
  id uuid primary key default gen_random_uuid(),
  loja_id uuid not null default public.phoneitz_current_loja_id() references public.lojas (id) on delete cascade,
  aparelho_id uuid references public.aparelhos (id) on delete set null,
  descricao text not null check (char_length(btrim(descricao)) between 2 and 120),
  cliente_nome text not null check (char_length(btrim(cliente_nome)) between 2 and 80),
  cliente_contato text check (cliente_contato is null or char_length(cliente_contato) <= 30),
  quando timestamptz not null,
  local text not null check (char_length(btrim(local)) between 2 and 160),
  observacao text check (observacao is null or char_length(observacao) <= 300),
  lembrete_min integer not null default 60 check (lembrete_min in (0, 15, 30, 60, 120, 1440)),
  aviso_id uuid references public.avisos_programados (id) on delete set null,
  status text not null default 'agendada' check (status in ('agendada', 'feita', 'cancelada')),
  venda_id uuid references public.vendas (id) on delete set null,
  criado_por uuid default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists entregas_agendadas_loja_idx on public.entregas_agendadas (loja_id, quando);

create or replace function public.phoneitz_entrega_lembrete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_titulo text;
  v_detalhe text;
  v_aviso uuid;
begin
  if tg_op = 'INSERT' then
    if new.quando < now() - interval '1 day' then
      raise exception 'ENTREGA: a data da entrega já passou.' using errcode = 'P0001';
    end if;
    new.criado_em := now();
    new.criado_por := auth.uid();
    new.status := 'agendada';
  else
    new.id := old.id; new.loja_id := old.loja_id; new.criado_em := old.criado_em; new.criado_por := old.criado_por;
    if old.status <> 'agendada' and new.status <> old.status then
      raise exception 'ENTREGA: essa entrega já foi encerrada.' using errcode = 'P0001';
    end if;
  end if;
  new.atualizado_em := now();

  v_titulo := left('Entrega: ' || btrim(new.descricao), 80);
  v_detalhe := left(btrim(new.cliente_nome) || ' · ' || to_char(new.quando at time zone 'America/Fortaleza', 'DD/MM "às" HH24:MI') || ' · ' || btrim(new.local), 300);

  if new.status = 'agendada' then
    if new.aviso_id is null then
      insert into public.avisos_programados (loja_id, user_id, titulo, detalhe, area, quando)
      values (new.loja_id, coalesce(auth.uid(), (select l.user_id from public.lojas l where l.id = new.loja_id)), v_titulo, v_detalhe, 'clientes', new.quando - make_interval(mins => new.lembrete_min))
      returning id into v_aviso;
      new.aviso_id := v_aviso;
    elsif tg_op = 'UPDATE' and (new.quando is distinct from old.quando or new.lembrete_min is distinct from old.lembrete_min
           or new.descricao is distinct from old.descricao or new.local is distinct from old.local or new.cliente_nome is distinct from old.cliente_nome) then
      update public.avisos_programados
        set titulo = v_titulo, detalhe = v_detalhe, quando = new.quando - make_interval(mins => new.lembrete_min), notificado_para = null, concluido_em = null
        where id = new.aviso_id and loja_id = new.loja_id;
    end if;
  elsif new.aviso_id is not null then
    update public.avisos_programados set concluido_em = coalesce(concluido_em, now()) where id = new.aviso_id and loja_id = new.loja_id;
  end if;
  return new;
end;
$$;
drop trigger if exists phoneitz_entrega_lembrete on public.entregas_agendadas;
create trigger phoneitz_entrega_lembrete before insert or update on public.entregas_agendadas
  for each row execute function public.phoneitz_entrega_lembrete();

alter table public.entregas_agendadas enable row level security;
drop policy if exists "entregas_agendadas: equipe vê" on public.entregas_agendadas;
create policy "entregas_agendadas: equipe vê" on public.entregas_agendadas
  for select to authenticated using (public.phoneitz_tem_acesso_loja(loja_id));
drop policy if exists "entregas_agendadas: equipe agenda" on public.entregas_agendadas;
create policy "entregas_agendadas: equipe agenda" on public.entregas_agendadas
  for insert to authenticated with check (public.phoneitz_tem_acesso_loja(loja_id));
drop policy if exists "entregas_agendadas: equipe atualiza" on public.entregas_agendadas;
create policy "entregas_agendadas: equipe atualiza" on public.entregas_agendadas
  for update to authenticated using (public.phoneitz_tem_acesso_loja(loja_id)) with check (public.phoneitz_tem_acesso_loja(loja_id));
grant select, insert, update on public.entregas_agendadas to authenticated;

-- ---------------------------------------------------------------------
-- 5. MEI
-- ---------------------------------------------------------------------
alter table public.configuracoes add column if not exists mei_aberto_em date;

-- ---------------------------------------------------------------------
-- 6. Data da venda no futuro (erro de digitação)
-- ---------------------------------------------------------------------
create or replace function public.phoneitz_venda_data_valida()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.data_venda > (now() at time zone 'America/Fortaleza')::date then
    raise exception 'VENDA_DATA: a data da venda não pode ser no futuro.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
drop trigger if exists phoneitz_venda_data_valida on public.vendas;
create trigger phoneitz_venda_data_valida before insert or update of data_venda on public.vendas
  for each row execute function public.phoneitz_venda_data_valida();
