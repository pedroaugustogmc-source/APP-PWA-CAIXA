-- =====================================================================
-- 0057 · Nota fiscal da Loja: Comprovante de Venda emitido pela plataforma (pedido do Pedro, 25/12/2026)
-- =====================================================================
-- Só ACRESCENTA: tabela nova, funções novas, cofre novo. Nada existente é alterado ou apagado.
--
-- - O número (PZ-0001, PZ-0002...) sai do banco, em sequência, sem repetir e sem pular.
-- - O código de conferência (XXXX-XXXX-XXXX) é calculado AQUI, com um segredo guardado no cofre do banco
--   (Vault). O segredo nunca vai para o celular nem para o código do site.
-- - Os dados do comprovante não mudam depois de emitido. Comprovante não se apaga: para corrigir,
--   cancela com o motivo e emite outro (regra do modelo do projeto).
-- - O PDF fica num cofre privado (<loja_id>/<numero>.pdf), só o dono vê, sem sobrescrever.
-- - A impressão digital (SHA-256) do arquivo fica registrada para conferir depois.
-- - Validações iguais às do gerador do projeto (versão 2.1): CPF opcional (se vier, dígito certo),
--   IMEI com dígito certo, uma data só, seminovo com bateria, sem o CPF do vendedor.

-- Segredo do código de conferência: criado no próprio banco, aleatório, uma vez só.
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'phoneitz_comprovante_segredo') then
    perform vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'phoneitz_comprovante_segredo',
      'Segredo do código de conferência dos comprovantes de venda da PhoneItz'
    );
  end if;
end $$;

create table if not exists public.comprovantes_venda (
  id uuid primary key default gen_random_uuid(),
  loja_id uuid not null references public.lojas (id) on delete restrict,
  numero text not null,
  venda_id uuid references public.vendas (id) on delete set null,
  dados jsonb not null,
  codigo text not null,
  sha256 text,
  arquivo_path text,
  situacao text not null default 'emitido',
  cancelado_motivo text,
  cancelado_em timestamptz,
  emitido_por uuid default auth.uid(),
  criado_em timestamptz not null default now(),
  constraint comprovantes_venda_numero_ok check (numero ~ '^PZ-[0-9]{4,}$'),
  constraint comprovantes_venda_codigo_ok check (codigo ~ '^[A-Z2-7]{4}-[A-Z2-7]{4}-[A-Z2-7]{4}$'),
  constraint comprovantes_venda_sha_ok check (sha256 is null or sha256 ~ '^[0-9A-F]{64}$'),
  constraint comprovantes_venda_situacao_ok check (situacao in ('emitido', 'cancelado')),
  constraint comprovantes_venda_motivo_ok check (coalesce(length(cancelado_motivo), 0) <= 300),
  constraint comprovantes_venda_dados_objeto check (jsonb_typeof(dados) = 'object'),
  constraint comprovantes_venda_numero_unico unique (loja_id, numero)
);

create index if not exists comprovantes_venda_loja_idx on public.comprovantes_venda (loja_id, criado_em desc);
create index if not exists comprovantes_venda_sha_idx on public.comprovantes_venda (sha256);

-- Dados do comprovante não mudam; arquivo e impressão digital só são gravados uma vez; não se apaga.
create or replace function public.phoneitz_comprovante_protege()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Comprovante não se apaga. Para corrigir, cancele e emita outro.';
  end if;
  if new.id <> old.id or new.loja_id <> old.loja_id or new.numero <> old.numero or new.dados <> old.dados
     or new.codigo <> old.codigo or new.criado_em <> old.criado_em
     or new.emitido_por is distinct from old.emitido_por
     -- a venda só pode "sumir" (venda cancelada apaga a venda; o comprovante fica no histórico)
     or (new.venda_id is distinct from old.venda_id and new.venda_id is not null) then
    raise exception 'Os dados do comprovante não mudam depois de emitido.';
  end if;
  if old.sha256 is not null and new.sha256 is distinct from old.sha256 then
    raise exception 'A impressão digital do arquivo não muda.';
  end if;
  if old.arquivo_path is not null and new.arquivo_path is distinct from old.arquivo_path then
    raise exception 'O arquivo do comprovante não é trocado.';
  end if;
  if old.situacao = 'cancelado' and new.situacao <> 'cancelado' then
    raise exception 'Comprovante cancelado não volta.';
  end if;
  return new;
end;
$$;

drop trigger if exists comprovantes_venda_protege on public.comprovantes_venda;
create trigger comprovantes_venda_protege
  before update or delete on public.comprovantes_venda
  for each row execute function public.phoneitz_comprovante_protege();

-- Acesso: só o dono da loja lê. Gravar, só pelas funções abaixo.
alter table public.comprovantes_venda enable row level security;
drop policy if exists "comprovantes_venda: dono lê" on public.comprovantes_venda;
create policy "comprovantes_venda: dono lê" on public.comprovantes_venda
  for select to authenticated using (public.phoneitz_e_dono_da_loja(loja_id));
revoke all on public.comprovantes_venda from anon;
revoke all on public.comprovantes_venda from authenticated;
grant select on public.comprovantes_venda to authenticated;

-- ---------------------------------------------------------------------
-- Funções de apoio (iguais às do gerador do projeto)
-- ---------------------------------------------------------------------
create or replace function public.phoneitz_normal(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select trim(regexp_replace(upper(translate(coalesce(p, ''),
    'ÁÀÂÃÄÅÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑÝáàâãäåéèêëíìîïóòôõöúùûüçñý',
    'AAAAAAEEEEIIIIOOOOOUUUUCNYaaaaaaeeeeiiiiooooouuuucny')), '\s+', ' ', 'g'));
$$;

create or replace function public.phoneitz_digitos(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(coalesce(p, ''), '\D', '', 'g');
$$;

create or replace function public.phoneitz_imei_ok(p text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  d text := public.phoneitz_digitos(p);
  soma int := 0;
  n int;
begin
  if length(d) <> 15 then return false; end if;
  for i in 1..15 loop
    n := substr(d, i, 1)::int;
    if i % 2 = 0 then
      n := n * 2;
      if n > 9 then n := n - 9; end if;
    end if;
    soma := soma + n;
  end loop;
  return soma % 10 = 0;
end;
$$;

create or replace function public.phoneitz_cpf_ok(p text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  c text := public.phoneitz_digitos(p);
  s int;
  dv int;
begin
  if length(c) <> 11 or c = repeat(substr(c, 1, 1), 11) then return false; end if;
  for n in 9..10 loop
    s := 0;
    for i in 1..n loop
      s := s + substr(c, i, 1)::int * (n + 2 - i);
    end loop;
    dv := (s * 10) % 11 % 10;
    if dv <> substr(c, n + 1, 1)::int then return false; end if;
  end loop;
  return true;
end;
$$;

-- Código de conferência: HMAC-SHA256 dos dados principais, em base32, 12 letras (XXXX-XXXX-XXXX).
create or replace function public.phoneitz_codigo_comprovante(d jsonb)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  segredo text;
  base text;
  h bytea;
  bits bit(64);
  alfabeto constant text := 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  saida text := '';
begin
  select decrypted_secret into segredo from vault.decrypted_secrets where name = 'phoneitz_comprovante_segredo';
  if segredo is null then raise exception 'Segredo do comprovante não encontrado no cofre do banco.'; end if;
  base := concat_ws('|',
    d->>'numero', d->>'data_venda', public.phoneitz_normal(d->>'cliente_nome'),
    public.phoneitz_digitos(d->>'cliente_cpf'), public.phoneitz_normal(d->>'modelo'), public.phoneitz_normal(d->>'capacidade'),
    public.phoneitz_normal(d->>'cor'), public.phoneitz_digitos(d->>'imei1'), public.phoneitz_digitos(d->>'imei2'),
    ((d->>'valor_centavos')::bigint)::text, public.phoneitz_normal(d->>'forma_pagamento'));
  h := extensions.hmac(convert_to(base, 'UTF8'), convert_to(segredo, 'UTF8'), 'sha256');
  bits := ('x' || encode(substring(h from 1 for 8), 'hex'))::bit(64);
  for i in 0..11 loop
    saida := saida || substr(alfabeto, substring(bits from i * 5 + 1 for 5)::int + 1, 1);
  end loop;
  return substr(saida, 1, 4) || '-' || substr(saida, 5, 4) || '-' || substr(saida, 9, 4);
end;
$$;
revoke all on function public.phoneitz_codigo_comprovante(jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Emitir: valida, dá o próximo número, calcula o código e registra. Só o dono.
-- ---------------------------------------------------------------------
create or replace function public.phoneitz_emitir_comprovante(p_venda_id uuid, p_dados jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_loja uuid := public.phoneitz_current_loja_id();
  v_dados jsonb := coalesce(p_dados, '{}'::jsonb);
  v_erros text[] := '{}';
  v_campo text;
  v_bateria text;
  v_data date;
  v_proximo int;
  v_numero text;
  v_codigo text;
  v_id uuid;
begin
  if v_loja is null or not public.phoneitz_e_dono_da_loja(v_loja) then
    raise exception 'Só o dono da loja emite comprovante.';
  end if;
  if jsonb_typeof(v_dados) <> 'object' then raise exception 'Dados do comprovante inválidos.'; end if;
  if v_dados ? 'vendedor_cpf' then
    raise exception 'O CPF do vendedor não vai no comprovante (decisão do Pedro em 07/12).';
  end if;
  if v_dados ? 'data_consulta_imei' then
    raise exception 'O documento usa uma data só (decisão do Pedro em 07/12).';
  end if;
  foreach v_campo in array array['data_venda', 'vendedor_nome', 'vendedor_whatsapp', 'cliente_nome', 'modelo', 'capacidade', 'cor', 'estado', 'imei1', 'valor_centavos', 'forma_pagamento']
  loop
    if coalesce(trim(v_dados->>v_campo), '') = '' then v_erros := v_erros || ('falta ' || v_campo); end if;
  end loop;
  if coalesce(trim(v_dados->>'cliente_cpf'), '') <> '' and not public.phoneitz_cpf_ok(v_dados->>'cliente_cpf') then
    v_erros := v_erros || 'CPF do cliente inválido (dígito não confere)'::text;
  end if;
  if not public.phoneitz_imei_ok(v_dados->>'imei1') then v_erros := v_erros || 'IMEI 1 inválido (dígito não confere)'::text; end if;
  if coalesce(trim(v_dados->>'imei2'), '') <> '' and not public.phoneitz_imei_ok(v_dados->>'imei2') then
    v_erros := v_erros || 'IMEI 2 inválido (dígito não confere)'::text;
  end if;
  begin
    if coalesce(v_dados->>'data_venda', '') !~ '^\d{2}/\d{2}/\d{4}$' then raise exception 'formato'; end if;
    v_data := to_date(v_dados->>'data_venda', 'DD/MM/YYYY');
    if to_char(v_data, 'DD/MM/YYYY') <> v_dados->>'data_venda' then raise exception 'data'; end if;
  exception when others then
    v_erros := v_erros || 'data da venda tem que ser DD/MM/AAAA'::text;
  end;
  begin
    if (v_dados->>'valor_centavos')::bigint <= 0 then v_erros := v_erros || 'valor tem que ser maior que zero'::text; end if;
  exception when others then
    v_erros := v_erros || 'valor inválido'::text;
  end;
  v_bateria := coalesce(trim(v_dados->>'bateria'), '');
  if v_bateria <> '' and (v_bateria !~ '^\d{1,3}$' or v_bateria::int not between 1 and 100) then
    v_erros := v_erros || 'bateria tem que ser de 1 a 100'::text;
  end if;
  if lower(coalesce(v_dados->>'estado', '')) like 'semin%' and v_bateria = '' then
    v_erros := v_erros || 'seminovo precisa da saúde da bateria'::text;
  end if;
  if length(v_dados::text) > 8000 then v_erros := v_erros || 'texto grande demais'::text; end if;
  if p_venda_id is not null and not exists (select 1 from public.vendas v where v.id = p_venda_id and v.loja_id = v_loja) then
    v_erros := v_erros || 'venda não encontrada nesta loja'::text;
  end if;
  if array_length(v_erros, 1) > 0 then
    raise exception 'Não emitido. Corrija: %', array_to_string(v_erros, '; ');
  end if;

  -- Número em sequência, sem repetir e sem pular (uma emissão por vez por loja).
  perform pg_advisory_xact_lock(hashtext('phoneitz_comprovante:' || v_loja::text));
  select coalesce(max(substring(c.numero from 4)::int), 0) + 1 into v_proximo from public.comprovantes_venda c where c.loja_id = v_loja;
  v_numero := 'PZ-' || lpad(v_proximo::text, 4, '0');
  v_dados := jsonb_set(v_dados, '{numero}', to_jsonb(v_numero));
  v_codigo := public.phoneitz_codigo_comprovante(v_dados);

  insert into public.comprovantes_venda (loja_id, numero, venda_id, dados, codigo)
  values (v_loja, v_numero, p_venda_id, v_dados, v_codigo)
  returning id into v_id;

  return jsonb_build_object('id', v_id, 'numero', v_numero, 'codigo', v_codigo, 'dados', v_dados);
end;
$$;
revoke all on function public.phoneitz_emitir_comprovante(uuid, jsonb) from public, anon;
grant execute on function public.phoneitz_emitir_comprovante(uuid, jsonb) to authenticated;

-- Grava o caminho do PDF e a impressão digital (uma vez só).
create or replace function public.phoneitz_registrar_arquivo_comprovante(p_id uuid, p_sha256 text, p_caminho text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.comprovantes_venda;
begin
  select * into c from public.comprovantes_venda where id = p_id;
  if c.id is null or not public.phoneitz_e_dono_da_loja(c.loja_id) then raise exception 'Comprovante não encontrado.'; end if;
  if c.sha256 is not null then raise exception 'Este comprovante já tem arquivo registrado.'; end if;
  if p_sha256 !~ '^[0-9A-F]{64}$' then raise exception 'Impressão digital inválida.'; end if;
  if p_caminho <> c.loja_id::text || '/' || c.numero || '.pdf' then raise exception 'Caminho do arquivo inválido.'; end if;
  update public.comprovantes_venda set sha256 = p_sha256, arquivo_path = p_caminho where id = p_id;
end;
$$;
revoke all on function public.phoneitz_registrar_arquivo_comprovante(uuid, text, text) from public, anon;
grant execute on function public.phoneitz_registrar_arquivo_comprovante(uuid, text, text) to authenticated;

-- Cancela com o motivo (o registro fica; o número não é reaproveitado).
create or replace function public.phoneitz_cancelar_comprovante(p_id uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.comprovantes_venda;
begin
  select * into c from public.comprovantes_venda where id = p_id;
  if c.id is null or not public.phoneitz_e_dono_da_loja(c.loja_id) then raise exception 'Comprovante não encontrado.'; end if;
  if c.situacao = 'cancelado' then raise exception 'Este comprovante já está cancelado.'; end if;
  if coalesce(trim(p_motivo), '') = '' then raise exception 'Diga o motivo do cancelamento.'; end if;
  update public.comprovantes_venda
     set situacao = 'cancelado', cancelado_motivo = left(trim(p_motivo), 300), cancelado_em = now()
   where id = p_id;
end;
$$;
revoke all on function public.phoneitz_cancelar_comprovante(uuid, text) from public, anon;
grant execute on function public.phoneitz_cancelar_comprovante(uuid, text) to authenticated;

-- ---------------------------------------------------------------------
-- Cofre dos PDFs (privado): <loja_id>/<numero>.pdf. Só o dono envia e vê. Não sobrescreve nem apaga.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('comprovantes', 'comprovantes', false, 5242880, array['application/pdf'])
on conflict (id) do nothing;

drop policy if exists "comprovantes storage: dono envia" on storage.objects;
create policy "comprovantes storage: dono envia" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'comprovantes'
    and array_length(storage.foldername(name), 1) = 1
    and public.phoneitz_e_dono_da_loja(((storage.foldername(name))[1])::uuid)
  );
drop policy if exists "comprovantes storage: dono vê" on storage.objects;
create policy "comprovantes storage: dono vê" on storage.objects
  for select to authenticated
  using (bucket_id = 'comprovantes' and public.phoneitz_e_dono_da_loja(((storage.foldername(name))[1])::uuid));
-- Sem política de troca (update) nem de apagar: o PDF emitido fica como prova.
