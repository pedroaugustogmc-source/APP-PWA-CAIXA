-- 0063: conta a pagar e a receber sem data (pedido do Pedro, 30/12/2026).
-- Só libera a data vazia. Nenhum dado é apagado ou alterado: as contas que já existem continuam com a data que têm.
-- Conta que se repete todo mês precisa de data (é dela que sai o mês seguinte).
-- Pode rodar mais de uma vez sem problema.

alter table public.contas_pagar alter column data_vencimento drop not null;
alter table public.contas_receber alter column data_vencimento drop not null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'contas_pagar_sem_data_nao_repete') then
    alter table public.contas_pagar add constraint contas_pagar_sem_data_nao_repete check (data_vencimento is not null or not recorrente);
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'contas_receber' and column_name = 'recorrente')
     and not exists (select 1 from pg_constraint where conname = 'contas_receber_sem_data_nao_repete') then
    alter table public.contas_receber add constraint contas_receber_sem_data_nao_repete check (data_vencimento is not null or not recorrente);
  end if;
end $$;
