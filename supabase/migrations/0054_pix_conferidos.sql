-- 0054: Conferência de comprovante Pix contra golpe (pedido do Pedro, 24/12/2026). Só ACRESCENTA.
-- Guarda o código (ID E2E) de cada comprovante conferido no painel, para avisar quando o mesmo
-- comprovante aparece de novo (golpe do comprovante repetido). Registro de auditoria: não se altera
-- nem se apaga. Quem é da loja (dono e equipe) confere e lê; o público não vê nada.

create table if not exists public.pix_conferidos (
  id uuid primary key default gen_random_uuid(),
  loja_id uuid not null default public.phoneitz_current_loja_id() references public.lojas (id) on delete cascade,
  e2e text not null check (e2e ~ '^E[0-9]{8}[0-9]{12}[A-Za-z0-9]{11}$'),
  valor numeric(12, 2) check (valor is null or valor > 0),
  data_pix date,
  pagador text check (pagador is null or char_length(pagador) <= 120),
  resultado text not null check (resultado in ('ok', 'atencao', 'grave')),
  conferido_por uuid default auth.uid(),
  criado_em timestamptz not null default now()
);

create index if not exists pix_conferidos_loja_e2e_idx on public.pix_conferidos (loja_id, e2e);

alter table public.pix_conferidos enable row level security;

drop policy if exists "pix_conferidos: equipe lê" on public.pix_conferidos;
create policy "pix_conferidos: equipe lê" on public.pix_conferidos
  for select to authenticated using (public.phoneitz_tem_acesso_loja(loja_id));
drop policy if exists "pix_conferidos: equipe registra" on public.pix_conferidos;
create policy "pix_conferidos: equipe registra" on public.pix_conferidos
  for insert to authenticated with check (public.phoneitz_tem_acesso_loja(loja_id));
-- Sem política de alterar nem de apagar: é registro de auditoria.

revoke all on public.pix_conferidos from anon;
grant select, insert on public.pix_conferidos to authenticated;

-- Quem registra e quando: sempre o usuário e a hora do banco, nunca o que vem do aparelho.
create or replace function public.phoneitz_pix_conferido_carimbo()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.conferido_por := auth.uid();
  new.criado_em := now();
  return new;
end;
$$;

drop trigger if exists phoneitz_pix_conferido_carimbo on public.pix_conferidos;
create trigger phoneitz_pix_conferido_carimbo
  before insert on public.pix_conferidos
  for each row execute function public.phoneitz_pix_conferido_carimbo();
