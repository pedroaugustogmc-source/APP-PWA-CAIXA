-- 0062: Gastos, segunda leva (pedidos do Pedro, 30/12/2026: "registrar se um gasto é único ou parcelado,
-- conseguindo colocar qual é o dia que é cobrado", "pode colocar tudo isso" das sugestões).
-- Só ACRESCENTA: colunas novas começam vazias, nenhum registro é apagado nem muda de valor.
--
-- 1) Parcelado: cada parcela é uma conta (mesmo grupo, "2/3"), no dia em que é cobrada.
-- 2) Cobrança automática (cartão, débito automático): no dia, a conta vira paga sozinha.
-- 3) Para quem foi o dinheiro (posto, gráfica, contador), para o ranking "onde mais gasta".
-- 4) Gasto de Garantia ligado à venda (e ao cliente dela).
-- 5) Fatura do cartão da loja: o gasto no crédito sai do caixa no dia de pagar a fatura (caixa_em).
-- 6) Revisão dos fixos: quando foi a última vez que o Pedro disse "ainda uso".
-- 7) A conta fixa do mês seguinte leva junto forma de pagamento, cobrança automática e para quem.

alter table public.contas_pagar add column if not exists parcela_grupo uuid;
alter table public.contas_pagar add column if not exists parcela_numero smallint;
alter table public.contas_pagar add column if not exists parcela_total smallint;
alter table public.contas_pagar add column if not exists cobranca_automatica boolean not null default false;
alter table public.contas_pagar add column if not exists pago_a text;
alter table public.contas_pagar add column if not exists venda_id uuid references public.vendas (id) on delete set null;
alter table public.contas_pagar add column if not exists caixa_em date;
alter table public.contas_pagar add column if not exists revisado_em date;

create index if not exists contas_pagar_parcela_grupo_idx on public.contas_pagar (parcela_grupo);
create index if not exists contas_pagar_venda_idx on public.contas_pagar (venda_id);

do $$
begin
  alter table public.contas_pagar add constraint contas_pagar_parcela_valida check (
    (parcela_grupo is null and parcela_numero is null and parcela_total is null)
    or (parcela_grupo is not null and parcela_total between 2 and 48 and parcela_numero between 1 and parcela_total)
  );
exception when duplicate_object then null;
end;
$$;

do $$
begin
  alter table public.contas_pagar add constraint contas_pagar_pago_a_curto check (pago_a is null or char_length(pago_a) <= 80);
exception when duplicate_object then null;
end;
$$;

-- Garantia ligada a uma venda da mesma loja.
create or replace function public.phoneitz_gasto_venda_da_loja()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.venda_id is not null and not exists (select 1 from public.vendas v where v.id = new.venda_id and v.loja_id = new.loja_id) then
    raise exception 'GASTO_VENDA: essa venda não é desta loja.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists contas_pagar_venda_da_loja on public.contas_pagar;
create trigger contas_pagar_venda_da_loja before insert or update of venda_id on public.contas_pagar
  for each row execute function public.phoneitz_gasto_venda_da_loja();

-- Reserva de garantia em % do lucro de cada aparelho (pedido do Pedro, 30/12/2026), no lugar do valor fixo.
alter table public.configuracoes add column if not exists reserva_garantia_pct numeric(5,2) check (reserva_garantia_pct is null or (reserva_garantia_pct > 0 and reserva_garantia_pct <= 50));

-- Cartão de crédito da loja: dia que a fatura fecha e dia que vence.
alter table public.configuracoes add column if not exists cartao_fecha_dia smallint check (cartao_fecha_dia is null or cartao_fecha_dia between 1 and 31);
alter table public.configuracoes add column if not exists cartao_vence_dia smallint check (cartao_vence_dia is null or cartao_vence_dia between 1 and 31);

-- Cobrança automática: no dia (ou depois, se o dia já passou), a conta vira paga, com a data do dia da cobrança.
create or replace function public.phoneitz_cobrancas_automaticas(p_hoje date default (now() at time zone 'America/Araguaina')::date)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  update public.contas_pagar
     set status = 'quitada', data_pagamento = data_vencimento
   where status = 'pendente' and cobranca_automatica and data_vencimento <= p_hoje;
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function public.phoneitz_cobrancas_automaticas(date) from public;
revoke all on function public.phoneitz_cobrancas_automaticas(date) from anon, authenticated;

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.schedule('phoneitz-cobrancas-automaticas', '15 9 * * *', 'select public.phoneitz_cobrancas_automaticas()');
  end if;
end;
$$;

-- A próxima conta fixa leva junto como é paga, se é automática e para quem (o resto igual à 0049).
create or replace function public.phoneitz_gerar_contas_fixas(p_hoje date default (now() at time zone 'America/Araguaina')::date)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_proxima date;
  v_criadas int := 0;
  v_voltas int;
begin
  -- A pagar
  for r in
    select distinct on (c.serie_id) c.*
    from public.contas_pagar c
    where c.serie_id is not null
    order by c.serie_id, c.data_vencimento desc, c.created_at desc
  loop
    continue when not r.recorrente or r.status = 'cancelada';
    v_voltas := 0;
    v_proxima := public.phoneitz_mes_seguinte(r.data_vencimento);
    while (r.status = 'quitada' and v_voltas = 0) or v_proxima <= p_hoje + 10 loop
      exit when v_voltas >= 12;
      if not exists (select 1 from public.contas_pagar x where x.serie_id = r.serie_id and x.data_vencimento = v_proxima) then
        insert into public.contas_pagar (user_id, loja_id, fornecedor_id, descricao, categoria, valor, data_vencimento, status, recorrente, observacoes, serie_id, forma_pagamento, cobranca_automatica, pago_a, revisado_em)
        values (r.user_id, r.loja_id, r.fornecedor_id, r.descricao, r.categoria, r.valor, v_proxima, 'pendente', true, r.observacoes, r.serie_id, r.forma_pagamento, r.cobranca_automatica, r.pago_a, r.revisado_em);
        v_criadas := v_criadas + 1;
      end if;
      v_voltas := v_voltas + 1;
      v_proxima := public.phoneitz_mes_seguinte(v_proxima);
      exit when v_proxima > p_hoje + 10;
    end loop;
  end loop;

  -- A receber
  for r in
    select distinct on (c.serie_id) c.*
    from public.contas_receber c
    where c.serie_id is not null
    order by c.serie_id, c.data_vencimento desc, c.created_at desc
  loop
    continue when not r.recorrente or r.status = 'cancelada';
    v_voltas := 0;
    v_proxima := public.phoneitz_mes_seguinte(r.data_vencimento);
    while (r.status = 'quitada' and v_voltas = 0) or v_proxima <= p_hoje + 10 loop
      exit when v_voltas >= 12;
      if not exists (select 1 from public.contas_receber x where x.serie_id = r.serie_id and x.data_vencimento = v_proxima) then
        insert into public.contas_receber (user_id, loja_id, venda_id, cliente_nome, cliente_contato, descricao, valor, data_vencimento, status, recorrente, observacoes, serie_id)
        values (r.user_id, r.loja_id, null, r.cliente_nome, r.cliente_contato, r.descricao, r.valor, v_proxima, 'pendente', true, r.observacoes, r.serie_id);
        v_criadas := v_criadas + 1;
      end if;
      v_voltas := v_voltas + 1;
      v_proxima := public.phoneitz_mes_seguinte(v_proxima);
      exit when v_proxima > p_hoje + 10;
    end loop;
  end loop;

  return v_criadas;
end;
$$;

revoke all on function public.phoneitz_gerar_contas_fixas(date) from public;
revoke all on function public.phoneitz_gerar_contas_fixas(date) from anon, authenticated;
