-- A receber no modelo novo (pedido do Pedro, 25/12/2026): Mensal, Avulsa ou Parcelada,
-- valor sempre igual ou que muda todo mês, e escolher quando avisar.
--
-- Só acrescenta: colunas novas com valor padrão, um gatilho novo e os dois envios de aviso
-- passam a respeitar o "Avisar" de cada entrada. Nenhum dado existente é apagado.
-- Entradas que já existem ficam com os 4 avisos ligados (não perdem o aviso de 1 dia antes).
-- Antes de rodar: conferir que as funções de aviso no banco são as dos arquivos 0042 e 0048
-- (md5 do corpo: verificar 60b0d2fb0c5cab90b22b7e903ff9501b, enviar 92e498c364c4e2849daf8c94044ff27e).

alter table public.contas_receber add column if not exists valor_variavel boolean not null default false;
alter table public.contas_receber add column if not exists parcela smallint;
alter table public.contas_receber add column if not exists parcelas smallint;
alter table public.contas_receber add column if not exists avisar text[] not null default array['7_dias','1_dia','no_dia','atrasado']::text[];
alter table public.contas_receber alter column avisar set default array['7_dias','no_dia','atrasado']::text[];

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'contas_receber_avisar_ok') then
    alter table public.contas_receber add constraint contas_receber_avisar_ok
      check (avisar <@ array['7_dias','1_dia','no_dia','atrasado']::text[]);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'contas_receber_parcela_ok') then
    alter table public.contas_receber add constraint contas_receber_parcela_ok
      check ((parcela is null and parcelas is null) or (parcela is not null and parcelas is not null and parcelas between 2 and 120 and parcela between 1 and parcelas));
  end if;
end $$;

-- A do mês seguinte de uma entrada mensal herda o "valor muda todo mês" e os avisos da série.
create or replace function public.phoneitz_receber_herda_serie()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v record;
begin
  if new.recorrente and new.serie_id is not null and new.serie_id <> new.id then
    select c.valor_variavel, c.avisar into v
    from public.contas_receber c
    where c.serie_id = new.serie_id and c.id <> new.id
    order by c.data_vencimento desc, c.created_at desc
    limit 1;
    if found then
      new.valor_variavel := v.valor_variavel;
      new.avisar := v.avisar;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists contas_receber_herda_serie on public.contas_receber;
create trigger contas_receber_herda_serie before insert on public.contas_receber
  for each row execute function public.phoneitz_receber_herda_serie();

-- Conta fixa do dia 29, 30 ou 31: em mês mais curto entra no último dia e depois volta para o dia certo
-- (antes ficava presa no 28 depois de fevereiro). Vale para A pagar e A receber.
create or replace function public.phoneitz_conta_fixa_dia_certo()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_primeira date;
  v_dia int;
  v_ultimo int;
begin
  if new.recorrente and new.serie_id is not null and new.serie_id <> new.id then
    execute format('select data_vencimento from public.%I where id = $1', tg_table_name) into v_primeira using new.serie_id;
    if v_primeira is not null then
      v_dia := extract(day from v_primeira)::int;
      v_ultimo := extract(day from (date_trunc('month', new.data_vencimento) + interval '1 month - 1 day'))::int;
      new.data_vencimento := make_date(extract(year from new.data_vencimento)::int, extract(month from new.data_vencimento)::int, least(v_dia, v_ultimo));
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists contas_pagar_dia_certo on public.contas_pagar;
create trigger contas_pagar_dia_certo before insert on public.contas_pagar
  for each row execute function public.phoneitz_conta_fixa_dia_certo();
drop trigger if exists contas_receber_dia_certo on public.contas_receber;
create trigger contas_receber_dia_certo before insert on public.contas_receber
  for each row execute function public.phoneitz_conta_fixa_dia_certo();

-- Avisos no celular respeitam o "Avisar" de cada entrada a receber.
create or replace function phoneitz_verificar_notificacoes()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_conta record;
  v_receber record;
  v_aparelho record;
  v_chave text;
  v_titulo text;
  v_corpo text;
  v_project_url text := 'https://rurqtctrbzxppeickltz.supabase.co';
  v_service_key text;
begin
  select decrypted_secret into v_service_key
  from vault.decrypted_secrets
  where name = 'service_role_key'
  limit 1;

  if v_service_key is null then
    return;
  end if;

  -- Contas a pagar vencendo em até 3 dias (ou já vencidas), ainda pendentes.
  for v_conta in
    select cp.id, cp.user_id, cp.loja_id, cp.descricao, cp.valor, cp.data_vencimento
    from public.contas_pagar cp
    where cp.status = 'pendente'
      and cp.data_vencimento <= current_date + interval '3 days'
  loop
    v_chave := 'conta_pagar:' || v_conta.id || ':' || current_date;
    v_titulo := case
      when v_conta.data_vencimento < current_date then 'Conta atrasada'
      when v_conta.data_vencimento = current_date then 'Conta vence hoje'
      else 'Conta vence em breve'
    end;
    v_corpo := v_conta.descricao || ' — R$ ' || to_char(v_conta.valor, 'FM999G999G990D00') ||
      ' (vencimento ' || to_char(v_conta.data_vencimento, 'DD/MM') || ')';

    begin
      insert into public.notificacoes_log (user_id, loja_id, tipo, chave_dedupe, titulo, corpo)
      values (v_conta.user_id, v_conta.loja_id, 'conta_pagar', v_chave, v_titulo, v_corpo);
    exception when unique_violation then
      continue;
    end;

    perform net.http_post(
      url := v_project_url || '/functions/v1/send-push',
      headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_service_key),
      body := jsonb_build_object('user_id', v_conta.user_id, 'title', v_titulo, 'body', v_corpo, 'url', '/financeiro/pagar')
    );
  end loop;

  -- Contas a receber: no dia do vencimento e enquanto estiver atrasada.
  for v_receber in
    select cr.id, cr.user_id, cr.loja_id, cr.descricao, cr.cliente_nome, cr.valor, cr.data_vencimento, cr.valor_variavel
    from public.contas_receber cr
    where cr.status = 'pendente'
      and ((cr.data_vencimento = current_date and 'no_dia' = any(cr.avisar))
        or (cr.data_vencimento < current_date and 'atrasado' = any(cr.avisar)))
  loop
    v_chave := 'conta_receber:' || v_receber.id || ':' || current_date;
    v_titulo := case
      when v_receber.data_vencimento < current_date then 'Recebimento atrasado'
      else 'Dia de receber'
    end;
    v_corpo := coalesce(nullif(trim(v_receber.cliente_nome), '') || ': ', '') || v_receber.descricao ||
      ' — R$ ' || to_char(v_receber.valor, 'FM999G999G990D00') ||
      ' (vencimento ' || to_char(v_receber.data_vencimento, 'DD/MM') || ')' ||
      case when v_receber.valor_variavel then ' · confira o valor deste mês' else '' end;

    begin
      insert into public.notificacoes_log (user_id, loja_id, tipo, chave_dedupe, titulo, corpo)
      values (v_receber.user_id, v_receber.loja_id, 'conta_receber', v_chave, v_titulo, v_corpo);
    exception when unique_violation then
      continue;
    end;

    perform net.http_post(
      url := v_project_url || '/functions/v1/send-push',
      headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_service_key),
      body := jsonb_build_object('user_id', v_receber.user_id, 'title', v_titulo, 'body', v_corpo, 'url', '/financeiro/receber')
    );
  end loop;

  -- Aparelhos em estoque parados além do prazo configurado na loja.
  for v_aparelho in
    select a.id, a.user_id, a.loja_id, a.nome, a.modelo, a.data_compra, c.dias_estoque_parado_alerta
    from public.aparelhos a
    join public.configuracoes c on c.loja_id = a.loja_id
    where a.status = 'em_estoque'
      and a.data_compra <= current_date - (c.dias_estoque_parado_alerta || ' days')::interval
  loop
    v_chave := 'item_parado:' || v_aparelho.id || ':' || to_char(current_date, 'IYYY-IW');
    v_titulo := 'Item parado em estoque';
    v_corpo := coalesce(v_aparelho.nome, v_aparelho.modelo) || ' está parado há mais de ' ||
      v_aparelho.dias_estoque_parado_alerta || ' dias';

    begin
      insert into public.notificacoes_log (user_id, loja_id, tipo, chave_dedupe, titulo, corpo)
      values (v_aparelho.user_id, v_aparelho.loja_id, 'item_parado', v_chave, v_titulo, v_corpo);
    exception when unique_violation then
      continue;
    end;

    perform net.http_post(
      url := v_project_url || '/functions/v1/send-push',
      headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_service_key),
      body := jsonb_build_object('user_id', v_aparelho.user_id, 'title', v_titulo, 'body', v_corpo, 'url', '/estoque')
    );
  end loop;
end;
$$;

revoke all on function phoneitz_verificar_notificacoes() from public;
revoke all on function phoneitz_verificar_notificacoes() from anon, authenticated;

create or replace function public.phoneitz_enviar_avisos_loja(p_agora timestamptz default now())
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key text;
  v_hora int := extract(hour from (p_agora at time zone 'America/Araguaina'))::int;
  v_hoje date := (p_agora at time zone 'America/Araguaina')::date;
  v_semana text := to_char((p_agora at time zone 'America/Araguaina'), 'IYYY-IW');
  r record;
  u uuid;
  v_dias int;
  v_qtd int;
begin
  select decrypted_secret into v_key from vault.decrypted_secrets where name = 'service_role_key' limit 1;
  if v_key is null then
    return;
  end if;
  if v_hora < 8 or v_hora > 21 then
    return;
  end if;

  -- Reserva esquecida: 1 vez por reserva (se o Pedro "mantém reservado", conta de novo depois de 24 h).
  for r in
    select va.id, va.loja_id, va.codigo, va.reservado_em, l.user_id,
           coalesce(m.nome, va.modelo_slug) || ' ' || public.phoneitz_cap_rotulo(va.capacidade_gb) || ' ' || va.cor as nome
    from public.vitrine_aparelhos va
    join public.lojas l on l.id = va.loja_id
    left join public.vitrine_modelos m on m.slug = va.modelo_slug
    where va.status = 'reservado' and va.excluido_em is null
      and va.reservado_em is not null and va.reservado_em < p_agora - interval '24 hours'
  loop
    perform public.phoneitz_push(r.user_id, r.loja_id, 'reserva_esquecida',
      'reserva:' || r.id || ':' || r.reservado_em,
      'Reserva esquecida (mais de 24 horas)',
      r.codigo || ' ' || r.nome || ': volte para disponível, marque como vendido ou mantenha a reserva.',
      '/avisos', v_key);
  end loop;

  -- Parado no site: 7 dias (5% a menos) e 14 dias (10% a menos) desde a publicação,
  -- e só 7 dias depois da última mudança de preço (a mesma regra da tela).
  for r in
    select va.id, va.loja_id, va.codigo, va.preco_centavos, va.publicado_em, va.preco_mudou_em, l.user_id,
           coalesce(m.nome, va.modelo_slug) || ' ' || public.phoneitz_cap_rotulo(va.capacidade_gb) || ' ' || va.cor as nome
    from public.vitrine_aparelhos va
    join public.lojas l on l.id = va.loja_id
    left join public.vitrine_modelos m on m.slug = va.modelo_slug
    where va.status = 'disponivel' and va.excluido_em is null
      and va.preco_centavos is not null and va.publicado_em is not null
      and va.publicado_em <= p_agora - interval '7 days'
      and (va.preco_mudou_em is null or va.preco_mudou_em <= p_agora - interval '7 days')
  loop
    v_dias := floor(extract(epoch from (p_agora - r.publicado_em)) / 86400)::int;
    perform public.phoneitz_push(r.user_id, r.loja_id, 'parado_site',
      'parado_site:' || r.id || ':' || (case when v_dias >= 14 then '14' else '7' end) || ':' || coalesce(r.preco_mudou_em::text, '-'),
      'Parado no site há ' || v_dias || ' dias: sugestão de preço',
      r.codigo || ' ' || r.nome || ' está ' || public.phoneitz_reais(r.preco_centavos / 100.0, false) || '. Abra Avisos para ver o preço sugerido e o lucro.',
      '/avisos', v_key);
  end loop;

  -- Aparelho que não entrou na loja sozinho: 1 vez por aparelho e motivo.
  for r in
    select p.aparelho_id, p.loja_id, p.nome, p.motivo, l.user_id
    from public.vitrine_pendencias p
    join public.lojas l on l.id = p.loja_id
  loop
    perform public.phoneitz_push(r.user_id, r.loja_id, 'pendencia_loja',
      'pendencia:' || r.aparelho_id || ':' || md5(coalesce(r.motivo, '')),
      'Não entrou na loja sozinho',
      coalesce(r.nome, 'Aparelho') || ': ' || coalesce(r.motivo, 'confira o cadastro no estoque'),
      '/avisos', v_key);
  end loop;

  -- Esperando fotos e preço: resumo 1 vez por dia.
  for r in
    select va.loja_id, l.user_id, count(*)::int as qtd
    from public.vitrine_aparelhos va
    join public.lojas l on l.id = va.loja_id
    where va.status = 'rascunho' and va.excluido_em is null
    group by va.loja_id, l.user_id
  loop
    perform public.phoneitz_push(r.user_id, r.loja_id, 'rascunhos',
      'rascunhos:' || r.loja_id || ':' || v_hoje,
      case when r.qtd = 1 then '1 aparelho esperando fotos e preço' else r.qtd || ' aparelhos esperando fotos e preço' end,
      'Só aparecem para o cliente depois das fotos e do preço.',
      '/estoque/vitrine?filtro=rascunho', v_key);
  end loop;

  -- Configurações que faltam: no máximo 1 vez por semana cada.
  for r in
    select vl.loja_id, l.user_id, vl.whatsapp, vl.taxas_bp
    from public.vitrine_lojas vl
    join public.lojas l on l.id = vl.loja_id
  loop
    if r.whatsapp is null or btrim(r.whatsapp) = '' then
      perform public.phoneitz_push(r.user_id, r.loja_id, 'config_loja',
        'whatsapp_loja:' || r.loja_id || ':' || v_semana,
        'Falta o WhatsApp da loja',
        'Enquanto não tiver, o botão de contato da loja leva para o Instagram.',
        '/estoque/vitrine/ajustes', v_key);
    end if;
    select count(*) into v_qtd from unnest(r.taxas_bp) t where t is null;
    if v_qtd > 0 then
      perform public.phoneitz_push(r.user_id, r.loja_id, 'config_loja',
        'taxas_cartao:' || r.loja_id || ':' || v_semana,
        'Faltam as taxas do cartão',
        'Preencha as taxas de 1x a 12x para a loja mostrar o parcelamento certo.',
        '/estoque/vitrine/ajustes', v_key);
    end if;
  end loop;

  -- Cliente esperando e você já tem o aparelho à venda: dono e vendedores, 1 vez por pedido e aparelho.
  for r in
    select distinct on (av.id) av.id as pedido, av.loja_id, av.nome, va.id as aparelho, va.codigo,
           coalesce(m.nome, va.modelo_slug) || ' de ' || public.phoneitz_cap_rotulo(va.capacidade_gb) as oque
    from public.vitrine_avisos av
    join public.vitrine_aparelhos va on va.loja_id = av.loja_id and va.status = 'disponivel' and va.excluido_em is null
    left join public.vitrine_modelos m on m.slug = va.modelo_slug
    where av.avisado_em is null
      and (case when av.modelo_slug is not null then av.modelo_slug = va.modelo_slug else av.linha = m.linha end)
      and (av.capacidade_gb is null or av.capacidade_gb = va.capacidade_gb)
    order by av.id, va.publicado_em nulls last
  loop
    for u in
      select distinct x from (
        select l.user_id as x from public.lojas l where l.id = r.loja_id
        union
        select lm.user_id from public.loja_membros lm
        where lm.loja_id = r.loja_id and lm.user_id is not null and lm.aceito_em is not null
      ) t where x is not null
    loop
      perform public.phoneitz_push(u, r.loja_id, 'cliente_chegou',
        'cliente_chegou:' || r.pedido || ':' || r.aparelho,
        split_part(btrim(r.nome), ' ', 1) || ' está esperando e você tem o aparelho',
        'Chegou o ' || r.oque || ' (' || r.codigo || '). A mensagem com o link já está pronta em Avisos.',
        '/avisos', v_key);
    end loop;
  end loop;

  -- Cliente que você avisou e o aparelho foi reservado ou vendido para outra pessoa.
  for r in
    select av.id as pedido, av.loja_id, av.nome, va.id as aparelho, va.status
    from public.vitrine_avisos av
    join public.vitrine_aparelhos va on va.loja_id = av.loja_id and va.status in ('reservado', 'vendido') and va.excluido_em is null
    left join public.vitrine_modelos m on m.slug = va.modelo_slug
    where av.avisado_em is not null
      and av.avisado_em >= coalesce(va.publicado_em, '-infinity'::timestamptz)
      and av.avisado_em <= coalesce(case when va.status = 'vendido' then va.vendido_em else va.reservado_em end, p_agora)
      and (case when av.modelo_slug is not null then av.modelo_slug = va.modelo_slug else av.linha = m.linha end)
      and (av.capacidade_gb is null or av.capacidade_gb = va.capacidade_gb)
  loop
    for u in
      select distinct x from (
        select l.user_id as x from public.lojas l where l.id = r.loja_id
        union
        select lm.user_id from public.loja_membros lm
        where lm.loja_id = r.loja_id and lm.user_id is not null and lm.aceito_em is not null
      ) t where x is not null
    loop
      perform public.phoneitz_push(u, r.loja_id, 'cliente_desfecho',
        'cliente_desfecho:' || r.pedido || ':' || r.aparelho || ':' || r.status,
        'Avise ' || split_part(btrim(r.nome), ' ', 1) || ': o aparelho foi ' || r.status,
        'Você tinha mandado esse aparelho para ele. A mensagem já está pronta em Avisos.',
        '/avisos', v_key);
    end loop;
  end loop;

  -- Conta a receber 7 dias antes e 1 dia antes, conforme o "Avisar" de cada entrada (no dia e atrasada às 9h).
  for r in
    select cr.id, cr.user_id, cr.loja_id, cr.descricao, cr.cliente_nome, cr.valor, cr.data_vencimento, cr.valor_variavel
    from public.contas_receber cr
    where cr.status = 'pendente'
      and ((cr.data_vencimento = v_hoje + 7 and '7_dias' = any(cr.avisar))
        or (cr.data_vencimento = v_hoje + 1 and '1_dia' = any(cr.avisar)))
  loop
    v_dias := r.data_vencimento - v_hoje;
    perform public.phoneitz_push(r.user_id, r.loja_id, 'conta_receber',
      'receber_breve:' || r.id || ':' || v_hoje,
      case when v_dias = 1 then 'Recebe amanhã' else 'Recebe em ' || v_dias || ' dias' end,
      coalesce(nullif(btrim(r.cliente_nome), '') || ': ', '') || r.descricao || ' · ' || public.phoneitz_reais(r.valor) ||
        ' (vencimento ' || to_char(r.data_vencimento, 'DD/MM') || ')' ||
        case when r.valor_variavel then ' · confira o valor deste mês' else '' end,
      '/financeiro/receber', v_key);
  end loop;
end;
$$;

revoke all on function public.phoneitz_enviar_avisos_loja(timestamptz) from public;
revoke all on function public.phoneitz_enviar_avisos_loja(timestamptz) from anon, authenticated;
