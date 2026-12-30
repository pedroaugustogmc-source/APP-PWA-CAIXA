-- 0059: aprovados pelo Pedro em 25/12/2026 (noite). Só ACRESCENTA: nenhuma linha é apagada nem alterada.
--  1. configuracoes.taxa_capital_anual: quanto o dinheiro parado renderia (custo de segurar o aparelho parado).
--  2. Reserva com prazo (mínimo de 24 horas): vitrine_aparelhos.reserva_ate; vencida, volta sozinha para disponível.
--  3. Consignado: link só de leitura para acompanhar (consignacoes.token_publico + consignacao_publica), sem dado de cliente.
--  4. Consignado: fotos de entrada com data (consignacao_fotos + cofre privado), que não se trocam nem se apagam.

-- ---------------------------------------------------------------------
-- 1. Rendimento do capital (padrão no app: CDI ~13,65% a.a. com a Selic em 13,75%, Copom de 09/12/2026)
-- ---------------------------------------------------------------------
alter table public.configuracoes add column if not exists taxa_capital_anual numeric(5, 2)
  check (taxa_capital_anual is null or (taxa_capital_anual >= 0 and taxa_capital_anual <= 100));

-- ---------------------------------------------------------------------
-- 2. Reserva com prazo
-- ---------------------------------------------------------------------
alter table public.vitrine_aparelhos add column if not exists reserva_ate timestamptz;

create or replace function public.phoneitz_reserva_com_prazo()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'reservado' then
    if tg_op = 'UPDATE' and old.status = 'reservado' and new.reserva_ate is not distinct from old.reserva_ate then
      return new; -- outra mudança no anúncio reservado: o prazo fica como estava
    end if;
    if new.reserva_ate is null then
      new.reserva_ate := now() + interval '48 hours';
    elsif new.reserva_ate < now() + interval '23 hours 55 minutes' then
      raise exception 'RESERVA_PRAZO: a reserva precisa de pelo menos 24 horas.' using errcode = 'P0001';
    elsif new.reserva_ate > now() + interval '30 days' then
      raise exception 'RESERVA_PRAZO: a reserva pode ser de no máximo 30 dias.' using errcode = 'P0001';
    end if;
  else
    new.reserva_ate := null;
  end if;
  return new;
end;
$$;

drop trigger if exists vitrine_aparelhos_reserva_prazo on public.vitrine_aparelhos;
create trigger vitrine_aparelhos_reserva_prazo
  before insert or update of status, reserva_ate on public.vitrine_aparelhos
  for each row execute function public.phoneitz_reserva_com_prazo();

-- Reserva vencida volta para disponível (e o aparelho do estoque, se estava reservado, volta para em estoque).
create or replace function public.phoneitz_liberar_reservas_vencidas()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer := 0;
  r record;
begin
  for r in
    select id, aparelho_id from public.vitrine_aparelhos
    where status = 'reservado' and reserva_ate is not null and reserva_ate < now() and excluido_em is null
    for update skip locked
  loop
    update public.vitrine_aparelhos set status = 'disponivel' where id = r.id and status = 'reservado';
    if r.aparelho_id is not null then
      update public.aparelhos set status = 'em_estoque' where id = r.aparelho_id and status = 'reservado';
    end if;
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke all on function public.phoneitz_liberar_reservas_vencidas() from public;
revoke all on function public.phoneitz_liberar_reservas_vencidas() from anon, authenticated;

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.schedule('phoneitz-reservas-vencidas', '*/10 * * * *', 'select public.phoneitz_liberar_reservas_vencidas()');
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 3. Consignado: link só de leitura
-- ---------------------------------------------------------------------
alter table public.consignacoes add column if not exists token_publico uuid not null default gen_random_uuid();
create unique index if not exists consignacoes_token_publico_idx on public.consignacoes (token_publico);

-- ---------------------------------------------------------------------
-- 4. Consignado: fotos de entrada
-- ---------------------------------------------------------------------
create table if not exists public.consignacao_fotos (
  id uuid primary key default gen_random_uuid(),
  consignacao_id uuid not null references public.consignacoes (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  lado text not null check (lado in ('frente', 'verso', 'tela', 'sobre', 'outra')),
  caminho text not null unique check (char_length(caminho) <= 300),
  tirada_em timestamptz not null default now()
);
create index if not exists consignacao_fotos_consignacao_idx on public.consignacao_fotos (consignacao_id);

-- A foto é sempre da mesma loja da consignação, com a data de agora (ninguém escolhe a data).
create or replace function public.phoneitz_consignacao_foto_ok()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  select c.loja_id into new.loja_id from public.consignacoes c where c.id = new.consignacao_id;
  if new.loja_id is null then
    raise exception 'CONSIGNACAO_FOTO: consignação não encontrada.' using errcode = 'P0001';
  end if;
  if split_part(new.caminho, '/', 1) <> new.loja_id::text or split_part(new.caminho, '/', 2) <> new.consignacao_id::text then
    raise exception 'CONSIGNACAO_FOTO: caminho da foto fora da pasta da consignação.' using errcode = 'P0001';
  end if;
  new.tirada_em := now();
  return new;
end;
$$;
drop trigger if exists consignacao_fotos_ok on public.consignacao_fotos;
create trigger consignacao_fotos_ok before insert on public.consignacao_fotos
  for each row execute function public.phoneitz_consignacao_foto_ok();

alter table public.consignacao_fotos enable row level security;
drop policy if exists "consignacao_fotos: dono lê" on public.consignacao_fotos;
create policy "consignacao_fotos: dono lê" on public.consignacao_fotos
  for select to authenticated using (public.phoneitz_e_dono_da_loja(loja_id));
drop policy if exists "consignacao_fotos: dono acrescenta" on public.consignacao_fotos;
create policy "consignacao_fotos: dono acrescenta" on public.consignacao_fotos
  for insert to authenticated with check (public.phoneitz_e_dono_da_loja(loja_id));
-- Sem trocar e sem apagar: foto de entrada é prova do estado do aparelho.
revoke all on public.consignacao_fotos from anon;
revoke all on public.consignacao_fotos from authenticated;
grant select, insert on public.consignacao_fotos to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('consignacoes', 'consignacoes', false, 10485760, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

drop policy if exists "consignacoes storage: dono envia" on storage.objects;
create policy "consignacoes storage: dono envia" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'consignacoes'
    and array_length(storage.foldername(name), 1) = 2
    and public.phoneitz_e_dono_da_loja(((storage.foldername(name))[1])::uuid)
  );
drop policy if exists "consignacoes storage: dono vê" on storage.objects;
create policy "consignacoes storage: dono vê" on storage.objects
  for select to authenticated
  using (bucket_id = 'consignacoes' and public.phoneitz_e_dono_da_loja(((storage.foldername(name))[1])::uuid));

-- consignacao_publica usa consignacao_fotos: por isso vem depois dela.
-- Devolve só o que o dono do aparelho precisa para acompanhar. Nada de cliente, CPF, telefone nem IMEI (nem parte dele).
create or replace function public.consignacao_publica(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'codigo', 'CS-' || lpad(c.numero::text, 4, '0'),
    'loja', coalesce(vl.nome_publico, l.nome),
    'aparelho', a.nome,
    'cor', a.cor,
    'capacidade_gb', a.capacidade_gb,
    'status', c.status,
    'entrada_em', c.entrada_em,
    'vence_em', c.vence_em,
    'preco_anuncio', c.preco_anuncio,
    'preco_minimo', c.preco_minimo,
    'comissao_pct', c.comissao_pct,
    'comissao_minima', c.comissao_minima,
    'valor_venda', c.valor_venda,
    'repasse', c.repasse,
    'repasse_ate', c.repasse_ate,
    'repassado_em', c.repassado_em,
    'devolvido_em', c.devolvido_em,
    'fotos', (select count(*) from public.consignacao_fotos f where f.consignacao_id = c.id)
  )
  from public.consignacoes c
  join public.lojas l on l.id = c.loja_id
  left join public.vitrine_lojas vl on vl.loja_id = c.loja_id
  left join public.aparelhos a on a.id = c.aparelho_id
  where c.token_publico = p_token
$$;

revoke all on function public.consignacao_publica(uuid) from public;
grant execute on function public.consignacao_publica(uuid) to anon, authenticated;
