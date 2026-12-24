-- Todos os avisos da aba Avisos também chegam no celular (pedido do Pedro, 24/12/2026).
--
-- Só acrescenta: nenhuma tabela, coluna ou dado muda. Os envios que já existiam
-- continuam como estão (contas a pagar, dia de receber, aparelho parado no
-- estoque, avisos programados e cliente pedindo aviso de um modelo).
--
-- Esta função cobre os que faltavam:
--   Loja: reserva esquecida (mais de 24 h), parado no site com sugestão de preço,
--         aparelho que não entrou na loja sozinho, aparelhos esperando fotos e
--         preço, falta o WhatsApp da loja, faltam as taxas do cartão.
--   Clientes: cliente esperando e você já tem o aparelho; avisar o cliente que o
--         aparelho que você mandou foi reservado ou vendido.
--   Financeiro: conta a receber que vence em 1 a 3 dias.
--
-- Roda a cada 30 minutos, mas só manda das 8h às 21h (horário de Imperatriz),
-- para não acordar ninguém. Cada aviso é mandado uma vez (o registro em
-- notificacoes_log impede repetição); os lembretes de configuração, no máximo
-- uma vez por semana, e o resumo de rascunhos, uma vez por dia.
-- Sem a chave no Vault, não manda nada (igual aos outros envios).

create or replace function public.phoneitz_push(
  p_user uuid, p_loja uuid, p_tipo text, p_chave text, p_titulo text, p_corpo text, p_url text, p_service_key text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    insert into public.notificacoes_log (user_id, loja_id, tipo, chave_dedupe, titulo, corpo)
    values (p_user, p_loja, p_tipo, p_chave, p_titulo, p_corpo);
  exception when unique_violation then
    return;
  end;
  perform net.http_post(
    url := 'https://rurqtctrbzxppeickltz.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || p_service_key),
    body := jsonb_build_object('user_id', p_user, 'title', p_titulo, 'body', p_corpo, 'url', p_url)
  );
end;
$$;

revoke all on function public.phoneitz_push(uuid, uuid, text, text, text, text, text, text) from public;
revoke all on function public.phoneitz_push(uuid, uuid, text, text, text, text, text, text) from anon, authenticated;

create or replace function public.phoneitz_cap_rotulo(p_gb int)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when p_gb is null then '' when p_gb >= 1024 then (p_gb / 1024) || ' TB' else p_gb || ' GB' end;
$$;

-- Valor em reais no jeito brasileiro (R$ 1.234,56), sem depender do idioma do servidor.
create or replace function public.phoneitz_reais(p_valor numeric, p_centavos boolean default true)
returns text
language sql
immutable
set search_path = ''
as $$
  select 'R$ ' || case when p_centavos
    then translate(to_char(p_valor, 'FM999,999,990.00'), ',.', '.,')
    else translate(to_char(round(p_valor), 'FM999,999,990'), ',', '.') end;
$$;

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

  -- Conta a receber que vence em 1 a 3 dias: 1 vez por dia (no dia e atrasada já são enviadas às 9h).
  for r in
    select cr.id, cr.user_id, cr.loja_id, cr.descricao, cr.cliente_nome, cr.valor, cr.data_vencimento
    from public.contas_receber cr
    where cr.status = 'pendente'
      and cr.data_vencimento > v_hoje and cr.data_vencimento <= v_hoje + 3
  loop
    v_dias := r.data_vencimento - v_hoje;
    perform public.phoneitz_push(r.user_id, r.loja_id, 'conta_receber',
      'receber_breve:' || r.id || ':' || v_hoje,
      'Recebe em ' || v_dias || case when v_dias = 1 then ' dia' else ' dias' end,
      coalesce(nullif(btrim(r.cliente_nome), '') || ': ', '') || r.descricao || ' · ' || public.phoneitz_reais(r.valor) ||
        ' (vencimento ' || to_char(r.data_vencimento, 'DD/MM') || ')',
      '/financeiro/receber', v_key);
  end loop;
end;
$$;

revoke all on function public.phoneitz_enviar_avisos_loja(timestamptz) from public;
revoke all on function public.phoneitz_enviar_avisos_loja(timestamptz) from anon, authenticated;

select cron.schedule(
  'phoneitz-avisos-loja',
  '*/30 * * * *',
  $$select public.phoneitz_enviar_avisos_loja()$$
);
