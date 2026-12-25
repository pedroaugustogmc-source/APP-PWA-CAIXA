-- 0050: identidade visual da loja (pedido do Pedro, 24/12/2026).
-- O dono envia a logo; o app tira as cores dela e aplica no painel e na loja dos clientes.
-- Só ACRESCENTA uma tabela nova: nenhum dado ou tabela existente é alterado.
--
-- Segurança:
-- - só o dono da loja cria, troca ou apaga;
-- - a equipe da loja lê (para o painel ficar com as cores);
-- - o público lê só quando a loja está no ar (vitrine ligada), igual aos aparelhos;
-- - a logo é guardada como imagem PNG/WebP/JPEG (nunca SVG, que pode carregar código);
-- - as cores só podem ser códigos #RRGGBB, com nomes curtos: nada de texto livre indo para a tela.

create or replace function public.phoneitz_tema_valido(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p is null or (
    jsonb_typeof(p) = 'object'
    and (select count(*) from jsonb_each(p)) <= 40
    and not exists (
      select 1
      from jsonb_each(p) as e
      where e.key !~ '^[a-z0-9-]{1,40}$'
         or jsonb_typeof(e.value) <> 'string'
         or (e.value #>> '{}') !~ '^#[0-9a-fA-F]{6}$'
    )
  );
$$;

create table if not exists public.identidade_visual (
  loja_id uuid primary key references public.lojas (id) on delete cascade,
  logo_dados text check (
    logo_dados is null
    or (char_length(logo_dados) <= 400000 and logo_dados ~ '^data:image/(png|webp|jpeg);base64,[A-Za-z0-9+/]+={0,2}$')
  ),
  tema jsonb check (public.phoneitz_tema_valido(tema)),
  atualizado_em timestamptz not null default now()
);

alter table public.identidade_visual enable row level security;

drop policy if exists "identidade_visual: público lê de loja no ar" on public.identidade_visual;
create policy "identidade_visual: público lê de loja no ar" on public.identidade_visual
  for select to anon, authenticated using (public.vitrine_loja_ativa(loja_id));
drop policy if exists "identidade_visual: equipe lê" on public.identidade_visual;
create policy "identidade_visual: equipe lê" on public.identidade_visual
  for select to authenticated using (public.phoneitz_tem_acesso_loja(loja_id));
drop policy if exists "identidade_visual: dono cria" on public.identidade_visual;
create policy "identidade_visual: dono cria" on public.identidade_visual
  for insert to authenticated with check (public.phoneitz_e_dono_da_loja(loja_id));
drop policy if exists "identidade_visual: dono altera" on public.identidade_visual;
create policy "identidade_visual: dono altera" on public.identidade_visual
  for update to authenticated using (public.phoneitz_e_dono_da_loja(loja_id))
  with check (public.phoneitz_e_dono_da_loja(loja_id));
drop policy if exists "identidade_visual: dono apaga" on public.identidade_visual;
create policy "identidade_visual: dono apaga" on public.identidade_visual
  for delete to authenticated using (public.phoneitz_e_dono_da_loja(loja_id));

revoke all on public.identidade_visual from anon;
grant select on public.identidade_visual to anon;
grant select, insert, update, delete on public.identidade_visual to authenticated;
grant execute on function public.phoneitz_tema_valido(jsonb) to anon, authenticated;
