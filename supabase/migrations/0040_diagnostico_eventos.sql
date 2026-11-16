-- Tabela de telemetria mínima, só pra diagnosticar um bug que resiste a
-- várias correções remotas sem conseguir reproduzir no dispositivo real: em
-- vez de continuar adivinhando a partir de print de tela, grava aqui o
-- estado exato da tela (pagamentos, totais, build, user agent) no instante
-- em que a validação falha. Insert-only do lado do dono (RLS), select só
-- pelo próprio dono — nenhum dado sensível além do que já é visível na
-- própria tela de venda.
create table diagnostico_eventos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  loja_id uuid not null default phoneitz_current_loja_id() references lojas (id),
  tipo text not null,
  detalhe jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index diagnostico_eventos_loja_idx on diagnostico_eventos (loja_id, created_at desc);

alter table diagnostico_eventos enable row level security;

create policy "diagnostico_eventos_select_own" on diagnostico_eventos
  for select using (auth.uid() = user_id);

create policy "diagnostico_eventos_insert_own" on diagnostico_eventos
  for insert with check (auth.uid() = user_id);
