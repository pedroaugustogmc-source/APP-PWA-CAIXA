-- 0053: Conferência de compra com prova + leitura por print (pedido do Pedro, 24/12/2026).
-- "O QUINTO (5) E O SEGUNDO (2) QUERO QUE APAREÇA SÓ PRA MIM. APENAS EU QUERO PODER VER."
-- Só ACRESCENTA: duas tabelas novas, um cofre de fotos privado e regras de acesso. Nada existente muda.
--
-- Regras:
-- - Só o DONO da loja lê e mexe (a equipe e o público não veem nada; nem existe leitura pública).
-- - As fotos ficam no cofre "conferencias", que NÃO é público: só abrem por link assinado e temporário.
-- - Concluir exige os 3 itens obrigatórios conferidos e com foto: Face ID, IMEI na Anatel e tela.
-- - Depois de concluída, a conferência fica travada: não muda o checklist, não troca de aparelho,
--   não apaga foto (pode só acrescentar foto e observação). É a prova de procedência.

-- =====================================================================
-- Conferência (uma por aparelho)
-- =====================================================================
create table if not exists public.conferencias_compra (
  id uuid primary key default gen_random_uuid(),
  loja_id uuid not null default public.phoneitz_current_loja_id() references public.lojas (id) on delete cascade,
  aparelho_id uuid unique references public.aparelhos (id) on delete set null,
  itens jsonb not null default '{}'::jsonb,
  lido jsonb not null default '{}'::jsonb,
  vendedor text,
  origem_link text,
  observacoes text,
  concluida_em timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint conferencias_compra_textos_ok check (
    coalesce(length(vendedor), 0) <= 200
    and coalesce(length(origem_link), 0) <= 500
    and coalesce(length(observacoes), 0) <= 2000
  ),
  constraint conferencias_compra_itens_objeto check (jsonb_typeof(itens) = 'object' and jsonb_typeof(lido) = 'object')
);

create index if not exists conferencias_compra_loja_idx on public.conferencias_compra (loja_id);

-- =====================================================================
-- Fotos da conferência (o arquivo fica no cofre; aqui fica o registro)
-- =====================================================================
create table if not exists public.conferencia_fotos (
  id uuid primary key default gen_random_uuid(),
  conferencia_id uuid not null references public.conferencias_compra (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  item text not null check (item in ('face_id', 'anatel', 'tela', 'sobre', 'bateria', 'icloud', 'recibo', 'outra')),
  caminho text not null unique,
  criado_em timestamptz not null default now()
);

create index if not exists conferencia_fotos_conferencia_idx on public.conferencia_fotos (conferencia_id);

-- =====================================================================
-- Travas
-- =====================================================================
create or replace function public.phoneitz_conferencia_protege()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_loja uuid;
  v_falta text[] := array[]::text[];
  k text;
begin
  if tg_op = 'INSERT' then
    new.concluida_em := null;
    new.criado_em := now();
    new.atualizado_em := now();
    if new.aparelho_id is not null then
      select loja_id into v_loja from public.aparelhos where id = new.aparelho_id;
      if v_loja is distinct from new.loja_id then
        raise exception 'CONFERENCIA_APARELHO: esse aparelho não é desta loja.' using errcode = 'P0001';
      end if;
    end if;
    return new;
  end if;

  -- UPDATE
  if new.loja_id is distinct from old.loja_id or new.criado_em is distinct from old.criado_em then
    raise exception 'CONFERENCIA_TRAVADA: a loja e a data de criação não mudam.' using errcode = 'P0001';
  end if;

  if old.concluida_em is not null then
    if new.concluida_em is distinct from old.concluida_em
       or new.itens is distinct from old.itens
       or new.lido is distinct from old.lido
       or new.vendedor is distinct from old.vendedor
       or new.origem_link is distinct from old.origem_link
       or (new.aparelho_id is distinct from old.aparelho_id and new.aparelho_id is not null) then
      raise exception 'CONFERENCIA_CONCLUIDA: a conferência já foi concluída e serve de prova; só dá para acrescentar foto e observação.' using errcode = 'P0001';
    end if;
  end if;

  if new.aparelho_id is distinct from old.aparelho_id and new.aparelho_id is not null then
    select loja_id into v_loja from public.aparelhos where id = new.aparelho_id;
    if v_loja is distinct from new.loja_id then
      raise exception 'CONFERENCIA_APARELHO: esse aparelho não é desta loja.' using errcode = 'P0001';
    end if;
  end if;

  if old.concluida_em is null and new.concluida_em is not null then
    foreach k in array array['face_id', 'anatel', 'tela'] loop
      if coalesce((new.itens ->> k)::boolean, false) is not true
         or not exists (select 1 from public.conferencia_fotos f where f.conferencia_id = new.id and f.item = k) then
        v_falta := v_falta || k;
      end if;
    end loop;
    if array_length(v_falta, 1) > 0 then
      raise exception 'CONFERENCIA_FALTANDO: %', array_to_string(v_falta, ', ') using errcode = 'P0001';
    end if;
    new.concluida_em := now();
  end if;

  new.atualizado_em := now();
  return new;
end;
$$;

drop trigger if exists phoneitz_conferencia_protege on public.conferencias_compra;
create trigger phoneitz_conferencia_protege
  before insert or update on public.conferencias_compra
  for each row execute function public.phoneitz_conferencia_protege();

create or replace function public.phoneitz_conferencia_foto_protege()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  c record;
begin
  if tg_op = 'INSERT' then
    select id, loja_id, concluida_em into c from public.conferencias_compra where id = new.conferencia_id;
    if c.id is null or c.loja_id is distinct from new.loja_id then
      raise exception 'CONFERENCIA_FOTO: conferência de outra loja.' using errcode = 'P0001';
    end if;
    -- O arquivo tem que estar na pasta desta loja e desta conferência: <loja>/<conferência>/<arquivo>.
    if new.caminho not like (new.loja_id::text || '/' || new.conferencia_id::text || '/%')
       or new.caminho like '%..%' then
      raise exception 'CONFERENCIA_FOTO: caminho do arquivo fora da pasta da conferência.' using errcode = 'P0001';
    end if;
    new.criado_em := now();
    return new;
  end if;

  if tg_op = 'UPDATE' then
    raise exception 'CONFERENCIA_FOTO: foto de prova não se altera.' using errcode = 'P0001';
  end if;

  -- DELETE
  select concluida_em into c from public.conferencias_compra where id = old.conferencia_id;
  if c.concluida_em is not null then
    raise exception 'CONFERENCIA_CONCLUIDA: a conferência já foi concluída; as fotos de prova não podem ser apagadas.' using errcode = 'P0001';
  end if;
  return old;
end;
$$;

drop trigger if exists phoneitz_conferencia_foto_protege on public.conferencia_fotos;
create trigger phoneitz_conferencia_foto_protege
  before insert or update or delete on public.conferencia_fotos
  for each row execute function public.phoneitz_conferencia_foto_protege();

-- =====================================================================
-- Acesso: só o dono da loja
-- =====================================================================
alter table public.conferencias_compra enable row level security;
alter table public.conferencia_fotos enable row level security;

drop policy if exists "conferencias_compra: dono lê" on public.conferencias_compra;
create policy "conferencias_compra: dono lê" on public.conferencias_compra
  for select to authenticated using (public.phoneitz_e_dono_da_loja(loja_id));
drop policy if exists "conferencias_compra: dono cria" on public.conferencias_compra;
create policy "conferencias_compra: dono cria" on public.conferencias_compra
  for insert to authenticated with check (public.phoneitz_e_dono_da_loja(loja_id));
drop policy if exists "conferencias_compra: dono altera" on public.conferencias_compra;
create policy "conferencias_compra: dono altera" on public.conferencias_compra
  for update to authenticated using (public.phoneitz_e_dono_da_loja(loja_id))
  with check (public.phoneitz_e_dono_da_loja(loja_id));
-- Sem política de apagar: conferência não se apaga.

drop policy if exists "conferencia_fotos: dono lê" on public.conferencia_fotos;
create policy "conferencia_fotos: dono lê" on public.conferencia_fotos
  for select to authenticated using (public.phoneitz_e_dono_da_loja(loja_id));
drop policy if exists "conferencia_fotos: dono acrescenta" on public.conferencia_fotos;
create policy "conferencia_fotos: dono acrescenta" on public.conferencia_fotos
  for insert to authenticated with check (public.phoneitz_e_dono_da_loja(loja_id));
drop policy if exists "conferencia_fotos: dono apaga antes de concluir" on public.conferencia_fotos;
create policy "conferencia_fotos: dono apaga antes de concluir" on public.conferencia_fotos
  for delete to authenticated using (public.phoneitz_e_dono_da_loja(loja_id));

revoke all on public.conferencias_compra from anon;
revoke all on public.conferencia_fotos from anon;
grant select, insert, update on public.conferencias_compra to authenticated;
grant select, insert, delete on public.conferencia_fotos to authenticated;

-- =====================================================================
-- Cofre de fotos (privado): <loja_id>/<conferencia_id>/<arquivo>
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('conferencias', 'conferencias', false, 10485760, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

create or replace function public.phoneitz_conferencia_aberta(p_pasta text)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select not exists (
    select 1 from public.conferencias_compra c
    where c.id::text = p_pasta and c.concluida_em is not null
  );
$$;
grant execute on function public.phoneitz_conferencia_aberta(text) to authenticated;

drop policy if exists "conferencias storage: dono envia" on storage.objects;
create policy "conferencias storage: dono envia" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'conferencias'
    and array_length(storage.foldername(name), 1) = 2
    and public.phoneitz_e_dono_da_loja(((storage.foldername(name))[1])::uuid)
  );
drop policy if exists "conferencias storage: dono vê" on storage.objects;
create policy "conferencias storage: dono vê" on storage.objects
  for select to authenticated
  using (bucket_id = 'conferencias' and public.phoneitz_e_dono_da_loja(((storage.foldername(name))[1])::uuid));
drop policy if exists "conferencias storage: dono apaga antes de concluir" on storage.objects;
create policy "conferencias storage: dono apaga antes de concluir" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'conferencias'
    and public.phoneitz_e_dono_da_loja(((storage.foldername(name))[1])::uuid)
    and public.phoneitz_conferencia_aberta((storage.foldername(name))[2])
  );
-- Sem política de troca (update): foto de prova não é sobrescrita.
