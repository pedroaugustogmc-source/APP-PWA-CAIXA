-- Gastos da loja (pedido do Pedro, 26/12/2026: "quero que tenha na parte do financeiro, uma parte de
-- gastos, em que eu registro os gastos que a loja teve"; aprovou todas as sugestões). Só acrescenta:
-- nenhuma tabela é apagada e nenhum dado existente muda (colunas novas começam vazias).
--
-- O gasto é uma conta a pagar já paga, na mesma tabela contas_pagar: conta paga em "A pagar" aparece em
-- Gastos, e o que se lança em Gastos aparece em "A pagar" como paga. Nada é contado duas vezes, e o
-- Resumo (despesas do mês) continua batendo com a tela de Gastos.
--
-- 1) contas_pagar ganha a forma de pagamento e a foto do comprovante (cofre privado 'gastos', só o dono).
-- 2) Orçamento por categoria (só o dono).
-- 3) Conserto de um aparelho do estoque soma no custo daquele aparelho (não é gasto da loja).
-- 4) Gasto fixo lançado já pago: a conta do mês seguinte aparece na hora.

-- ---------------------------------------------------------------------
-- 1) Forma de pagamento e comprovante
-- ---------------------------------------------------------------------
alter table public.contas_pagar add column if not exists forma_pagamento text;
alter table public.contas_pagar add column if not exists comprovante_path text;

do $$
begin
  alter table public.contas_pagar add constraint contas_pagar_forma_pagamento_valida
    check (forma_pagamento is null or forma_pagamento in ('pix', 'dinheiro', 'debito', 'credito', 'boleto', 'transferencia', 'outro'));
exception when duplicate_object then null;
end;
$$;

-- O comprovante fica sempre na pasta da própria loja: <loja>/<arquivo>.
do $$
begin
  alter table public.contas_pagar add constraint contas_pagar_comprovante_na_loja
    check (
      comprovante_path is null
      or (comprovante_path ~ '^[0-9a-f-]{36}/[A-Za-z0-9._-]{1,120}$' and split_part(comprovante_path, '/', 1) = loja_id::text)
    );
exception when duplicate_object then null;
end;
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('gastos', 'gastos', false, 10485760, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

-- Só o dono envia e vê (a aba Gastos é só dele), sempre na pasta da loja dele.
drop policy if exists "gastos storage: dono envia" on storage.objects;
create policy "gastos storage: dono envia" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'gastos'
    and array_length(storage.foldername(name), 1) = 1
    and (storage.foldername(name))[1] = public.phoneitz_current_loja_id()::text
    and public.phoneitz_e_dono_da_loja(public.phoneitz_current_loja_id())
  );
drop policy if exists "gastos storage: dono vê" on storage.objects;
create policy "gastos storage: dono vê" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'gastos'
    and (storage.foldername(name))[1] = public.phoneitz_current_loja_id()::text
    and public.phoneitz_e_dono_da_loja(public.phoneitz_current_loja_id())
  );

-- ---------------------------------------------------------------------
-- 2) Orçamento por categoria
-- ---------------------------------------------------------------------
create table if not exists public.orcamentos_gastos (
  loja_id uuid not null default public.phoneitz_current_loja_id() references public.lojas (id) on delete cascade,
  categoria text not null check (categoria in (
    'Anúncios', 'Transporte e entrega', 'Ferramentas e material de foto', 'Embalagem e brinde',
    'Internet e telefone', 'Banco e maquininha', 'Contador e impostos', 'Garantia', 'Outros'
  )),
  valor numeric(12, 2) not null check (valor > 0 and valor <= 1000000),
  atualizado_em timestamptz not null default now(),
  primary key (loja_id, categoria)
);

create or replace function public.phoneitz_orcamento_atualizado()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.atualizado_em := now();
  return new;
end;
$$;

drop trigger if exists orcamentos_gastos_atualizado on public.orcamentos_gastos;
create trigger orcamentos_gastos_atualizado before update on public.orcamentos_gastos
  for each row execute function public.phoneitz_orcamento_atualizado();

alter table public.orcamentos_gastos enable row level security;
drop policy if exists "orcamentos_gastos: dono vê" on public.orcamentos_gastos;
create policy "orcamentos_gastos: dono vê" on public.orcamentos_gastos
  for select to authenticated using (public.phoneitz_e_dono_da_loja(loja_id));
drop policy if exists "orcamentos_gastos: dono cria" on public.orcamentos_gastos;
create policy "orcamentos_gastos: dono cria" on public.orcamentos_gastos
  for insert to authenticated with check (public.phoneitz_e_dono_da_loja(loja_id));
drop policy if exists "orcamentos_gastos: dono muda" on public.orcamentos_gastos;
create policy "orcamentos_gastos: dono muda" on public.orcamentos_gastos
  for update to authenticated using (public.phoneitz_e_dono_da_loja(loja_id)) with check (public.phoneitz_e_dono_da_loja(loja_id));
drop policy if exists "orcamentos_gastos: dono tira" on public.orcamentos_gastos;
create policy "orcamentos_gastos: dono tira" on public.orcamentos_gastos
  for delete to authenticated using (public.phoneitz_e_dono_da_loja(loja_id));
grant select, insert, update, delete on public.orcamentos_gastos to authenticated;

-- ---------------------------------------------------------------------
-- 3) Conserto de aparelho do estoque: soma no custo daquele aparelho
-- ---------------------------------------------------------------------
create or replace function public.phoneitz_somar_custo_aparelho(p_aparelho_id uuid, p_descricao text, p_valor numeric)
returns numeric
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_loja uuid;
  v_status text;
  v_desc text := btrim(coalesce(p_descricao, ''));
  v_total numeric;
begin
  if p_valor is null or p_valor <= 0 or p_valor > 100000 then
    raise exception 'CUSTO_APARELHO: informe um valor entre R$ 0,01 e R$ 100.000';
  end if;
  if char_length(v_desc) < 2 or char_length(v_desc) > 80 then
    raise exception 'CUSTO_APARELHO: descreva o conserto (de 2 a 80 letras)';
  end if;
  select a.loja_id, a.status::text into v_loja, v_status from public.aparelhos a where a.id = p_aparelho_id for update;
  if v_loja is null or not public.phoneitz_e_dono_da_loja(v_loja) then
    raise exception 'CUSTO_APARELHO: aparelho não encontrado';
  end if;
  if v_status not in ('em_estoque', 'reservado', 'devolvido') then
    raise exception 'CUSTO_APARELHO: esse aparelho já saiu do estoque. Conserto depois da venda é gasto de Garantia';
  end if;
  update public.aparelhos
    set custos_extras = coalesce(custos_extras, '[]'::jsonb) || jsonb_build_array(jsonb_build_object('label', v_desc, 'valor', round(p_valor, 2)))
    where id = p_aparelho_id;
  select coalesce(sum((e ->> 'valor')::numeric), 0) into v_total
    from public.aparelhos a, jsonb_array_elements(a.custos_extras) e
    where a.id = p_aparelho_id;
  return v_total;
end;
$$;

revoke all on function public.phoneitz_somar_custo_aparelho(uuid, text, numeric) from public;
revoke all on function public.phoneitz_somar_custo_aparelho(uuid, text, numeric) from anon;
grant execute on function public.phoneitz_somar_custo_aparelho(uuid, text, numeric) to authenticated;

-- ---------------------------------------------------------------------
-- 4) Gasto fixo lançado já pago: a do mês seguinte aparece na hora
-- ---------------------------------------------------------------------
create or replace function public.phoneitz_gasto_fixo_lancado()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    perform public.phoneitz_gerar_contas_fixas();
  exception when others then
    null; -- nunca impede lançar o gasto
  end;
  return null;
end;
$$;

revoke all on function public.phoneitz_gasto_fixo_lancado() from public;
revoke all on function public.phoneitz_gasto_fixo_lancado() from anon, authenticated;

drop trigger if exists contas_pagar_gasto_fixo on public.contas_pagar;
create trigger contas_pagar_gasto_fixo after insert on public.contas_pagar
  for each row when (new.recorrente and new.status = 'quitada')
  execute function public.phoneitz_gasto_fixo_lancado();
