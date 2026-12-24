-- Financeiro completo (pedido do Pedro, 24/12/2026). Só acrescenta: nenhuma
-- tabela é apagada e nenhum dado existente é alterado (só colunas novas, que
-- começam vazias, e uma tabela nova).
--
-- 1) Contas fixas: conta a pagar e conta a receber podem ser "Mensal (fixa)"
--    ou "Avulsa (só uma vez)". A fixa gera sozinha a do mês seguinte: assim que
--    é paga/recebida, ou 10 dias antes do vencimento da próxima (o que vier
--    primeiro). Cancelar a do mês, ou desmarcar "mensal", encerra a série.
-- 2) Configurações novas do Financeiro: caixa inicial, divisão do lucro e
--    reserva de garantia por aparelho vendido.
-- 3) Retiradas pessoais: o que o Pedro tira da loja para ele.
-- 4) Venda cancelada: o aparelho volta para onde estava, inclusive à venda na
--    Loja (antes voltava como rascunho).

-- ---------------------------------------------------------------------
-- 1) Contas fixas
-- ---------------------------------------------------------------------
alter table public.contas_receber add column if not exists recorrente boolean not null default false;
alter table public.contas_pagar add column if not exists serie_id uuid;
alter table public.contas_receber add column if not exists serie_id uuid;

create index if not exists contas_pagar_serie_idx on public.contas_pagar (serie_id);
create index if not exists contas_receber_serie_idx on public.contas_receber (serie_id);

-- Toda conta fixa pertence a uma série (a primeira conta dá o nome da série).
create or replace function public.phoneitz_conta_serie()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.recorrente and new.serie_id is null then
    new.serie_id := new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists contas_pagar_serie on public.contas_pagar;
create trigger contas_pagar_serie before insert or update of recorrente on public.contas_pagar
  for each row execute function public.phoneitz_conta_serie();
drop trigger if exists contas_receber_serie on public.contas_receber;
create trigger contas_receber_serie before insert or update of recorrente on public.contas_receber
  for each row execute function public.phoneitz_conta_serie();

-- Contas fixas que já existiam ganham a série delas (só preenche a coluna nova).
update public.contas_pagar set serie_id = id where recorrente and serie_id is null;

-- Mesmo dia no mês seguinte (31/01 vira 28 ou 29/02).
create or replace function public.phoneitz_mes_seguinte(p_data date)
returns date
language sql
immutable
set search_path = ''
as $$
  select (p_data + interval '1 month')::date;
$$;

-- Gera a próxima conta de cada série fixa, sem nunca duplicar.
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
    -- Cria a próxima se a atual já foi paga, ou se a próxima vence em até 10 dias.
    while (r.status = 'quitada' and v_voltas = 0) or v_proxima <= p_hoje + 10 loop
      exit when v_voltas >= 12;
      if not exists (select 1 from public.contas_pagar x where x.serie_id = r.serie_id and x.data_vencimento = v_proxima) then
        insert into public.contas_pagar (user_id, loja_id, fornecedor_id, descricao, categoria, valor, data_vencimento, status, recorrente, observacoes, serie_id)
        values (r.user_id, r.loja_id, r.fornecedor_id, r.descricao, r.categoria, r.valor, v_proxima, 'pendente', true, r.observacoes, r.serie_id);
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

-- Pagou ou recebeu uma fixa: a do mês seguinte aparece na hora.
create or replace function public.phoneitz_conta_fixa_quitada()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    if new.recorrente and new.status = 'quitada' and old.status is distinct from 'quitada' then
      perform public.phoneitz_gerar_contas_fixas();
    end if;
  exception when others then
    null; -- nunca impede marcar a conta como paga
  end;
  return null;
end;
$$;

drop trigger if exists contas_pagar_fixa_quitada on public.contas_pagar;
create trigger contas_pagar_fixa_quitada after update of status on public.contas_pagar
  for each row execute function public.phoneitz_conta_fixa_quitada();
drop trigger if exists contas_receber_fixa_quitada on public.contas_receber;
create trigger contas_receber_fixa_quitada after update of status on public.contas_receber
  for each row execute function public.phoneitz_conta_fixa_quitada();

-- Todo dia às 6h (Imperatriz), antes dos avisos das 9h.
select cron.schedule(
  'phoneitz-contas-fixas',
  '0 9 * * *',
  $$select public.phoneitz_gerar_contas_fixas()$$
);

-- ---------------------------------------------------------------------
-- 2) Configurações do Financeiro (começam vazias: o Pedro preenche)
-- ---------------------------------------------------------------------
alter table public.configuracoes add column if not exists caixa_inicial numeric(12, 2);
alter table public.configuracoes add column if not exists caixa_inicial_data date;
alter table public.configuracoes add column if not exists divisao_reinvestir_pct numeric(5, 2)
  check (divisao_reinvestir_pct is null or (divisao_reinvestir_pct >= 0 and divisao_reinvestir_pct <= 100));
alter table public.configuracoes add column if not exists divisao_bezerros_pct numeric(5, 2)
  check (divisao_bezerros_pct is null or (divisao_bezerros_pct >= 0 and divisao_bezerros_pct <= 100));
alter table public.configuracoes add column if not exists divisao_pessoal_pct numeric(5, 2)
  check (divisao_pessoal_pct is null or (divisao_pessoal_pct >= 0 and divisao_pessoal_pct <= 100));
alter table public.configuracoes add column if not exists reserva_garantia_por_aparelho numeric(12, 2)
  check (reserva_garantia_por_aparelho is null or reserva_garantia_por_aparelho >= 0);
alter table public.configuracoes add column if not exists reserva_garantia_desde date;

-- ---------------------------------------------------------------------
-- 3) Retiradas pessoais (só o dono vê e mexe, igual às contas)
-- ---------------------------------------------------------------------
create table if not exists public.retiradas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  loja_id uuid not null default public.phoneitz_current_loja_id() references public.lojas (id),
  valor numeric(12, 2) not null check (valor > 0),
  data date not null default ((now() at time zone 'America/Araguaina')::date),
  descricao text,
  created_at timestamptz not null default now()
);

create index if not exists retiradas_loja_data_idx on public.retiradas (loja_id, data);

alter table public.retiradas enable row level security;

drop policy if exists "retiradas_select_dono" on public.retiradas;
create policy "retiradas_select_dono" on public.retiradas
  for select using (loja_id in (select id from public.lojas where user_id = auth.uid()));
drop policy if exists "retiradas_insert_dono" on public.retiradas;
create policy "retiradas_insert_dono" on public.retiradas
  for insert with check (loja_id in (select id from public.lojas where user_id = auth.uid()));
drop policy if exists "retiradas_update_dono" on public.retiradas;
create policy "retiradas_update_dono" on public.retiradas
  for update using (loja_id in (select id from public.lojas where user_id = auth.uid()))
  with check (loja_id in (select id from public.lojas where user_id = auth.uid()));
drop policy if exists "retiradas_delete_dono" on public.retiradas;
create policy "retiradas_delete_dono" on public.retiradas
  for delete using (loja_id in (select id from public.lojas where user_id = auth.uid()));

grant select, insert, update, delete on public.retiradas to authenticated;

-- ---------------------------------------------------------------------
-- 4) Venda cancelada: o aparelho volta para onde estava
-- ---------------------------------------------------------------------
-- O cancelamento marca a transação; o gatilho da loja, vendo a marca, devolve
-- o aparelho "à venda" (em vez de rascunho). Devolução de cliente continua
-- voltando como rascunho, para conferir antes de publicar de novo.
create or replace function public.phoneitz_cancelar_venda(p_venda_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_loja_id uuid;
  v_item record;
  v_trade_in_aparelho_id uuid;
  v_trade_in_status public.status_aparelho;
begin
  select v.loja_id into v_loja_id
  from public.vendas v
  join public.lojas l on l.id = v.loja_id
  where v.id = p_venda_id and l.user_id = auth.uid();

  if v_loja_id is null then
    raise exception 'Venda não encontrada ou você não tem permissão pra cancelá-la (só o dono da loja cancela vendas).';
  end if;

  select vt.aparelho_recebido_id, a.status into v_trade_in_aparelho_id, v_trade_in_status
  from public.venda_trade_ins vt
  join public.aparelhos a on a.id = vt.aparelho_recebido_id
  where vt.venda_id = p_venda_id;

  if v_trade_in_aparelho_id is not null and v_trade_in_status <> 'em_estoque' then
    raise exception 'Não dá pra cancelar: o aparelho recebido como troca nessa venda já foi movimentado depois (status atual: %). Reverta essa movimentação primeiro.', v_trade_in_status;
  end if;

  perform set_config('phoneitz.cancelando_venda', '1', true);

  for v_item in
    select aparelho_id, acessorio_id, quantidade from public.venda_itens where venda_id = p_venda_id
  loop
    if v_item.aparelho_id is not null then
      update public.aparelhos set status = 'em_estoque'
      where id = v_item.aparelho_id and loja_id = v_loja_id and status = 'vendido';
    elsif v_item.acessorio_id is not null then
      update public.acessorios set quantidade_estoque = quantidade_estoque + v_item.quantidade
      where id = v_item.acessorio_id and loja_id = v_loja_id;
    end if;
  end loop;

  perform set_config('phoneitz.cancelando_venda', '', true);

  delete from public.cashback_lancamentos where venda_id = p_venda_id and tipo = 'credito';
  delete from public.venda_pagamentos where venda_id = p_venda_id;
  delete from public.venda_trade_ins where venda_id = p_venda_id;
  delete from public.venda_itens where venda_id = p_venda_id;

  if v_trade_in_aparelho_id is not null then
    delete from public.aparelhos where id = v_trade_in_aparelho_id and status = 'em_estoque';
  end if;

  delete from public.vendas where id = p_venda_id;
end;
$$;
grant execute on function public.phoneitz_cancelar_venda(uuid) to authenticated;

create or replace function public.vitrine_acompanhar_estoque()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  motivo text;
  va record;
begin
  begin
    if not exists (select 1 from public.vitrine_lojas vl where vl.loja_id = new.loja_id) then
      return null;
    end if;
    select v.id, v.status, v.excluido_em, v.publicado_em into va from public.vitrine_aparelhos v where v.aparelho_id = new.id;

    if va.id is null then
      if new.status::text = 'em_estoque' then
        motivo := public.vitrine_criar_rascunho(new.id);
        if motivo is not null then
          insert into public.vitrine_pendencias (aparelho_id, loja_id, nome, motivo)
          values (new.id, new.loja_id, left(coalesce(new.nome, new.modelo), 60), motivo)
          on conflict (aparelho_id) do update set motivo = excluded.motivo, nome = excluded.nome, criado_em = now();
        end if;
      else
        delete from public.vitrine_pendencias p where p.aparelho_id = new.id;
      end if;
      return null;
    end if;

    if tg_op = 'UPDATE' and new.status is not distinct from old.status then
      return null;
    end if;

    if va.excluido_em is null then
      if new.status::text = 'vendido' then
        if va.status in ('disponivel', 'reservado') then
          update public.vitrine_aparelhos set status = 'vendido' where id = va.id;
        elsif va.status = 'rascunho' then
          update public.vitrine_aparelhos set excluido_em = now() where id = va.id;
        end if;
      elsif new.status::text = 'reservado' then
        if va.status = 'disponivel' then
          update public.vitrine_aparelhos set status = 'reservado' where id = va.id;
        end if;
      elsif new.status::text = 'em_estoque' then
        if va.status = 'reservado' then
          update public.vitrine_aparelhos set status = 'disponivel' where id = va.id;
        elsif va.status = 'vendido' then
          if coalesce(current_setting('phoneitz.cancelando_venda', true), '') = '1' then
            -- venda cancelada: volta à venda na loja, como estava antes
            update public.vitrine_aparelhos set status = 'disponivel' where id = va.id;
          else
            -- aparelho devolvido: volta para rascunho para conferir antes de publicar
            update public.vitrine_aparelhos set status = 'rascunho' where id = va.id;
          end if;
        end if;
      else
        if va.status in ('disponivel', 'reservado') then
          update public.vitrine_aparelhos set status = 'rascunho' where id = va.id;
        end if;
      end if;
    elsif new.status::text = 'em_estoque' and va.status = 'rascunho' then
      -- rascunho que tinha ido para a lixeira porque vendeu, e voltou para o estoque
      update public.vitrine_aparelhos set excluido_em = null where id = va.id;
    end if;
  exception when others then
    begin
      insert into public.vitrine_pendencias (aparelho_id, loja_id, nome, motivo)
      values (new.id, new.loja_id, left(coalesce(new.nome, new.modelo), 60), 'não consegui atualizar a vitrine: ' || left(sqlerrm, 160))
      on conflict (aparelho_id) do update set motivo = excluded.motivo, criado_em = now();
    exception when others then
      null;
    end;
  end;
  return null;
end;
$$;
