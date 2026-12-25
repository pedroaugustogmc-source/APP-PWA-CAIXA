-- 0055: Histórico de preço de mercado (pedido do Pedro, 24/12/2026: "COM BASE NA TABELA SEMANAL DE PREÇOS").
-- Só ACRESCENTA. Cada vez que a Tabela Semanal (ou o Pedro, em Ajustes) grava um preço em
-- precos_mercado_modelos, o banco guarda uma cópia datada aqui, sozinho: a tarefa agendada não muda.
-- Uma linha por loja, modelo, capacidade e dia da leitura (a mesma leitura gravada de novo só atualiza).
-- Ninguém escreve direto nesta tabela: só o gatilho. A equipe lê; o público não vê.
-- A tabela antiga public.precos_mercado NÃO é tocada.

create table if not exists public.precos_mercado_historico (
  id uuid primary key default gen_random_uuid(),
  loja_id uuid not null references public.lojas (id) on delete cascade,
  modelo_slug text not null,
  capacidade_gb integer not null,
  mediana_centavos integer not null check (mediana_centavos between 10000 and 5000000),
  amostras integer,
  lido_em date not null,
  gravado_em timestamptz not null default now(),
  unique (loja_id, modelo_slug, capacidade_gb, lido_em)
);

create index if not exists precos_mercado_historico_modelo_idx
  on public.precos_mercado_historico (loja_id, modelo_slug, capacidade_gb, lido_em desc);

alter table public.precos_mercado_historico enable row level security;

drop policy if exists "precos_mercado_historico: equipe lê" on public.precos_mercado_historico;
create policy "precos_mercado_historico: equipe lê" on public.precos_mercado_historico
  for select to authenticated using (public.phoneitz_tem_acesso_loja(loja_id));
-- Sem política de escrever, alterar ou apagar: só o gatilho grava.

revoke all on public.precos_mercado_historico from anon;
revoke insert, update, delete on public.precos_mercado_historico from authenticated;
grant select on public.precos_mercado_historico to authenticated;

create or replace function public.phoneitz_precos_guardar_historico()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.precos_mercado_historico (loja_id, modelo_slug, capacidade_gb, mediana_centavos, amostras, lido_em, gravado_em)
  values (new.loja_id, new.modelo_slug, new.capacidade_gb, new.mediana_centavos, new.amostras, new.lido_em, now())
  on conflict (loja_id, modelo_slug, capacidade_gb, lido_em)
  do update set mediana_centavos = excluded.mediana_centavos, amostras = excluded.amostras, gravado_em = now();
  return new;
end;
$$;
revoke all on function public.phoneitz_precos_guardar_historico() from public, anon, authenticated;

drop trigger if exists phoneitz_precos_guardar_historico on public.precos_mercado_modelos;
create trigger phoneitz_precos_guardar_historico
  after insert or update of mediana_centavos, amostras, lido_em on public.precos_mercado_modelos
  for each row execute function public.phoneitz_precos_guardar_historico();

-- O que já existe hoje vira a primeira semana do histórico.
insert into public.precos_mercado_historico (loja_id, modelo_slug, capacidade_gb, mediana_centavos, amostras, lido_em)
select loja_id, modelo_slug, capacidade_gb, mediana_centavos, amostras, lido_em
from public.precos_mercado_modelos
on conflict (loja_id, modelo_slug, capacidade_gb, lido_em) do nothing;
