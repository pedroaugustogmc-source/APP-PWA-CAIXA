-- 0051: preço de mercado por modelo (tabela precos_mercado_modelos; já existe uma "precos_mercado" antiga no banco, de outro uso, que NÃO é tocada), para o preço inteligente (pedido do Pedro, 24/12/2026).
-- Fonte: a tarefa agendada "TABELA SEMANAL PREÇOS" (mediana dos anúncios de Imperatriz).
-- Só ACRESCENTA uma tabela nova. Só a equipe da loja lê; só o dono grava. O cliente nunca vê.

create table if not exists public.precos_mercado_modelos (
  id uuid primary key default gen_random_uuid(),
  loja_id uuid not null references public.lojas (id) on delete cascade,
  modelo_slug text not null check (modelo_slug ~ '^iphone-[a-z0-9-]{1,40}$'),
  capacidade_gb integer not null check (capacidade_gb in (32, 64, 128, 256, 512, 1024, 2048)),
  mediana_centavos integer not null check (mediana_centavos between 10000 and 5000000),
  amostras integer check (amostras is null or amostras between 0 and 1000),
  referencia_loja_centavos integer check (referencia_loja_centavos is null or referencia_loja_centavos between 10000 and 5000000),
  lido_em date not null,
  fonte text check (fonte is null or char_length(fonte) <= 200),
  atualizado_em timestamptz not null default now(),
  unique (loja_id, modelo_slug, capacidade_gb)
);

alter table public.precos_mercado_modelos enable row level security;

drop policy if exists "precos_mercado_modelos: equipe lê" on public.precos_mercado_modelos;
create policy "precos_mercado_modelos: equipe lê" on public.precos_mercado_modelos
  for select to authenticated using (public.phoneitz_tem_acesso_loja(loja_id));
drop policy if exists "precos_mercado_modelos: dono cria" on public.precos_mercado_modelos;
create policy "precos_mercado_modelos: dono cria" on public.precos_mercado_modelos
  for insert to authenticated with check (public.phoneitz_e_dono_da_loja(loja_id));
drop policy if exists "precos_mercado_modelos: dono altera" on public.precos_mercado_modelos;
create policy "precos_mercado_modelos: dono altera" on public.precos_mercado_modelos
  for update to authenticated using (public.phoneitz_e_dono_da_loja(loja_id))
  with check (public.phoneitz_e_dono_da_loja(loja_id));
drop policy if exists "precos_mercado_modelos: dono apaga" on public.precos_mercado_modelos;
create policy "precos_mercado_modelos: dono apaga" on public.precos_mercado_modelos
  for delete to authenticated using (public.phoneitz_e_dono_da_loja(loja_id));

revoke all on public.precos_mercado_modelos from anon;
grant select, insert, update, delete on public.precos_mercado_modelos to authenticated;

-- Ponto de partida: a última leitura REAL de Imperatriz (10/11/2026), da Tabela Semanal de 23/12/2026.
-- Referência de loja nacional (recondicionado, lido em 23/12) só onde a tabela trouxe.
-- Só grava na loja da PhoneItz e não mexe se a linha já existir.
insert into public.precos_mercado_modelos (loja_id, modelo_slug, capacidade_gb, mediana_centavos, amostras, referencia_loja_centavos, lido_em, fonte)
select l.id, v.modelo_slug, v.capacidade_gb, v.mediana_centavos, v.amostras, v.referencia_loja_centavos, v.lido_em, v.fonte
from public.lojas as l
cross join (
  values
    ('iphone-13', 128, 199000, 19, null::integer, date '2026-11-10', 'Tabela Semanal: anúncios de Imperatriz'),
    ('iphone-14', 128, 239900, 10, 262100, date '2026-11-10', 'Tabela Semanal: anúncios de Imperatriz'),
    ('iphone-15', 128, 280000, 6, 312700, date '2026-11-10', 'Tabela Semanal: anúncios de Imperatriz'),
    ('iphone-13-pro-max', 128, 252500, 16, null::integer, date '2026-11-10', 'Tabela Semanal: anúncios de Imperatriz'),
    ('iphone-15-pro', 128, 350000, 11, null::integer, date '2026-11-10', 'Tabela Semanal: anúncios de Imperatriz'),
    ('iphone-16', 128, 370000, 9, 456400, date '2026-11-10', 'Tabela Semanal: anúncios de Imperatriz'),
    ('iphone-15-pro-max', 256, 420000, 12, 555400, date '2026-11-10', 'Tabela Semanal: anúncios de Imperatriz'),
    ('iphone-17-pro-max', 256, 680000, 17, null::integer, date '2026-11-10', 'Tabela Semanal: anúncios de Imperatriz')
) as v (modelo_slug, capacidade_gb, mediana_centavos, amostras, referencia_loja_centavos, lido_em, fonte)
where l.id = '6967b712-e6b4-4ab7-937e-b6d1b0416c8c'
on conflict (loja_id, modelo_slug, capacidade_gb) do nothing;
