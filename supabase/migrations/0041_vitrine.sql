-- PhoneItz · Vitrine: a loja que o cliente vê, dentro do mesmo banco do sistema.
--
-- Pedido do Pedro (22/12/2026): um sistema só. O painel (este app) é onde ele
-- administra; a vitrine (o site) é onde o cliente olha e compra. Pronto para
-- várias lojas desde já (ele quer vender a plataforma para outros lojistas):
-- tudo carrega loja_id e só quem tem acesso à loja mexe nela.
--
-- Regras desta migração:
-- * SÓ ACRESCENTA. Nenhuma tabela, coluna ou dado que já existe é alterado ou apagado.
-- * O gatilho que liga o estoque à vitrine nunca derruba uma operação do sistema:
--   se der erro, a venda/cadastro continua e o erro fica anotado em vitrine_pendencias.
-- * O público só lê o que está publicado, de loja com vitrine ligada. Custo, IMEI,
--   cliente e financeiro continuam onde estão, sem nenhuma leitura pública nova.

-- =====================================================================
-- Quem pode mexer na vitrine de uma loja
-- =====================================================================
create or replace function public.phoneitz_e_dono_da_loja(p_loja_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (select 1 from public.lojas where id = p_loja_id and user_id = auth.uid());
$$;

-- =====================================================================
-- Modelos de iPhone (catálogo comum a todas as lojas)
-- =====================================================================
create table public.vitrine_modelos (
  slug text primary key check (slug ~ '^[a-z0-9-]+$'),
  nome text not null check (char_length(nome) between 3 and 60),
  linha text not null check (char_length(linha) between 3 and 40),
  ordem int not null default 0,
  ativo boolean not null default true
);
alter table public.vitrine_modelos enable row level security;
create policy "vitrine_modelos: leitura pública" on public.vitrine_modelos
  for select to anon, authenticated using (true);

insert into public.vitrine_modelos (slug, nome, linha, ordem, ativo) values
('iphone-8', 'iPhone 8', 'iPhone 8', 80, true),
('iphone-8-plus', 'iPhone 8 Plus', 'iPhone 8', 81, true),
('iphone-x', 'iPhone X', 'iPhone X', 100, true),
('iphone-xr', 'iPhone XR', 'iPhone X', 101, true),
('iphone-xs', 'iPhone XS', 'iPhone X', 102, true),
('iphone-xs-max', 'iPhone XS Max', 'iPhone X', 103, true),
('iphone-11', 'iPhone 11', 'iPhone 11', 110, true),
('iphone-11-pro', 'iPhone 11 Pro', 'iPhone 11', 111, true),
('iphone-11-pro-max', 'iPhone 11 Pro Max', 'iPhone 11', 112, true),
('iphone-se-2', 'iPhone SE (2ª geração)', 'iPhone SE', 115, true),
('iphone-12-mini', 'iPhone 12 mini', 'iPhone 12', 120, true),
('iphone-12', 'iPhone 12', 'iPhone 12', 121, true),
('iphone-12-pro', 'iPhone 12 Pro', 'iPhone 12', 122, true),
('iphone-12-pro-max', 'iPhone 12 Pro Max', 'iPhone 12', 123, true),
('iphone-se-3', 'iPhone SE (3ª geração)', 'iPhone SE', 125, true),
('iphone-13-mini', 'iPhone 13 mini', 'iPhone 13', 130, true),
('iphone-13', 'iPhone 13', 'iPhone 13', 131, true),
('iphone-13-pro', 'iPhone 13 Pro', 'iPhone 13', 132, true),
('iphone-13-pro-max', 'iPhone 13 Pro Max', 'iPhone 13', 133, true),
('iphone-14', 'iPhone 14', 'iPhone 14', 140, true),
('iphone-14-plus', 'iPhone 14 Plus', 'iPhone 14', 141, true),
('iphone-14-pro', 'iPhone 14 Pro', 'iPhone 14', 142, true),
('iphone-14-pro-max', 'iPhone 14 Pro Max', 'iPhone 14', 143, true),
('iphone-15', 'iPhone 15', 'iPhone 15', 150, true),
('iphone-15-plus', 'iPhone 15 Plus', 'iPhone 15', 151, true),
('iphone-15-pro', 'iPhone 15 Pro', 'iPhone 15', 152, true),
('iphone-15-pro-max', 'iPhone 15 Pro Max', 'iPhone 15', 153, true),
('iphone-16e', 'iPhone 16e', 'iPhone 16', 159, true),
('iphone-16', 'iPhone 16', 'iPhone 16', 160, true),
('iphone-16-plus', 'iPhone 16 Plus', 'iPhone 16', 161, true),
('iphone-16-pro', 'iPhone 16 Pro', 'iPhone 16', 162, true),
('iphone-16-pro-max', 'iPhone 16 Pro Max', 'iPhone 16', 163, true),
('iphone-17e', 'iPhone 17e', 'iPhone 17', 169, true),
('iphone-17', 'iPhone 17', 'iPhone 17', 170, true),
('iphone-air', 'iPhone Air', 'iPhone Air', 171, true),
('iphone-17-pro', 'iPhone 17 Pro', 'iPhone 17', 172, true),
('iphone-17-pro-max', 'iPhone 17 Pro Max', 'iPhone 17', 173, true),
('iphone-18-pro', 'iPhone 18 Pro', 'iPhone 18', 182, true),
('iphone-18-pro-max', 'iPhone 18 Pro Max', 'iPhone 18', 183, true),
('iphone-duo', 'iPhone Duo', 'iPhone Duo', 185, true)
on conflict (slug) do nothing;

-- =====================================================================
-- Vitrine de cada loja (o que o cliente vê sobre a loja)
-- =====================================================================
create table public.vitrine_lojas (
  loja_id uuid primary key references public.lojas (id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
  nome_publico text not null check (char_length(btrim(nome_publico)) between 2 and 60),
  cidade text check (char_length(cidade) <= 60),
  ativa boolean not null default false,
  whatsapp text check (whatsapp ~ '^55[1-9][0-9]9?[0-9]{8}$'),
  mensagem_padrao text check (char_length(mensagem_padrao) <= 300),
  instagram text check (instagram ~ '^[A-Za-z0-9._]{1,30}$'),
  -- taxa de 1x a 12x, em centésimos de ponto percentual (15% = 1500); nulo = não preenchida
  taxas_bp int[] not null default array[null,null,null,null,null,null,null,null,null,null,null,null]::int[]
    check (array_length(taxas_bp, 1) = 12),
  garantia_padrao text check (char_length(garantia_padrao) <= 600),
  texto_como_comprar text check (char_length(texto_como_comprar) <= 4000),
  texto_garantia_trocas text check (char_length(texto_garantia_trocas) <= 6000),
  mostrar_vendidos boolean not null default true,
  aviso_topo text check (char_length(aviso_topo) <= 160),
  marca_nas_fotos boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create or replace function public.vitrine_taxas_validas(t int[])
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(bool_and(x is null or (x >= 0 and x <= 5000)), true) from unnest(t) as x;
$$;
alter table public.vitrine_lojas add constraint vitrine_lojas_taxas_validas check (public.vitrine_taxas_validas(taxas_bp));

-- Parte da vitrine que só a loja vê.
create table public.vitrine_lojas_privado (
  loja_id uuid primary key references public.vitrine_lojas (loja_id) on delete cascade,
  lucro_minimo_centavos int not null default 25000 check (lucro_minimo_centavos >= 0),
  vendedor_nome text check (char_length(vendedor_nome) <= 120),
  vendedor_documento text check (char_length(vendedor_documento) <= 30),
  vendedor_endereco text check (char_length(vendedor_endereco) <= 200),
  vendedor_email text check (char_length(vendedor_email) <= 120),
  atualizado_em timestamptz not null default now()
);

alter table public.vitrine_lojas enable row level security;
alter table public.vitrine_lojas_privado enable row level security;
create policy "vitrine_lojas: público lê lojas ligadas" on public.vitrine_lojas
  for select to anon, authenticated using (ativa);
create policy "vitrine_lojas: equipe lê a própria" on public.vitrine_lojas
  for select to authenticated using (public.phoneitz_tem_acesso_loja(loja_id));
create policy "vitrine_lojas: dono cria" on public.vitrine_lojas
  for insert to authenticated with check (public.phoneitz_e_dono_da_loja(loja_id));
create policy "vitrine_lojas: dono altera" on public.vitrine_lojas
  for update to authenticated using (public.phoneitz_e_dono_da_loja(loja_id))
  with check (public.phoneitz_e_dono_da_loja(loja_id));
create policy "vitrine_lojas_privado: equipe lê" on public.vitrine_lojas_privado
  for select to authenticated using (public.phoneitz_tem_acesso_loja(loja_id));
create policy "vitrine_lojas_privado: dono cria" on public.vitrine_lojas_privado
  for insert to authenticated with check (public.phoneitz_e_dono_da_loja(loja_id));
create policy "vitrine_lojas_privado: dono altera" on public.vitrine_lojas_privado
  for update to authenticated using (public.phoneitz_e_dono_da_loja(loja_id))
  with check (public.phoneitz_e_dono_da_loja(loja_id));

-- =====================================================================
-- Aparelhos na vitrine (um para cada aparelho do estoque que vai para o site)
-- =====================================================================
create table public.vitrine_aparelhos (
  id uuid primary key default gen_random_uuid(),
  loja_id uuid not null references public.vitrine_lojas (loja_id) on delete cascade,
  aparelho_id uuid not null unique references public.aparelhos (id) on delete cascade,
  codigo text not null check (codigo ~ '^[A-Z]{1,3}[0-9]{2,4}$'),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  modelo_slug text not null references public.vitrine_modelos (slug) on update cascade,
  capacidade_gb int not null check (capacidade_gb in (64, 128, 256, 512, 1024)),
  cor text not null check (char_length(cor) between 2 and 40),
  condicao text not null check (condicao in ('seminovo', 'lacrado')),
  estado text check (estado in ('impecavel', 'marcas_leves', 'marcas_visiveis')),
  detalhe_estado text check (char_length(detalhe_estado) <= 240),
  bateria_saude int check (bateria_saude between 1 and 100),
  bateria_ciclos int check (bateria_ciclos between 0 and 5000),
  pecas jsonb not null default '[]'::jsonb check (jsonb_typeof(pecas) = 'array'),
  face_id_ok boolean,
  face_id_detalhe text check (char_length(face_id_detalhe) <= 240),
  versao text check (versao in ('brasil', 'importado')),
  chip text check (chip in ('fisico_esim', 'so_esim')),
  imei_consultado boolean not null default false,
  imei_consultado_em date,
  foto_caixa_ok boolean not null default false,
  acompanha text[] not null default '{}'
    check (acompanha <@ array['caixa', 'cabo', 'pelicula', 'recibo']::text[]),
  garantia_texto text check (char_length(garantia_texto) <= 600),
  preco_centavos int check (preco_centavos between 1000 and 10000000),
  preco_mudou_em timestamptz,
  preco_anterior_centavos int check (preco_anterior_centavos is null or preco_anterior_centavos between 1000 and 10000000),
  video_caminho text,
  video_capa text,
  video_miniatura text,
  video_largura int,
  video_altura int,
  video_duracao numeric(5, 1),
  status text not null default 'rascunho'
    check (status in ('rascunho', 'disponivel', 'reservado', 'vendido')),
  publicado_em timestamptz,
  reservado_em timestamptz,
  vendido_em timestamptz,
  conferido_em timestamptz,
  excluido_em timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint vitrine_aparelhos_codigo_por_loja unique (loja_id, codigo),
  constraint vitrine_aparelhos_video_completo check (
    (video_caminho is null and video_capa is null and video_miniatura is null
      and video_largura is null and video_altura is null and video_duracao is null)
    or
    (video_caminho is not null and video_capa is not null and video_miniatura is not null
      and video_largura between 1 and 4096 and video_altura between 1 and 4096
      and video_duracao > 0 and video_duracao <= 61)
  )
);
create index vitrine_aparelhos_loja_status_idx on public.vitrine_aparelhos (loja_id, status) where excluido_em is null;

create table public.vitrine_fotos (
  id uuid primary key default gen_random_uuid(),
  vitrine_aparelho_id uuid not null references public.vitrine_aparelhos (id) on delete cascade,
  loja_id uuid not null references public.vitrine_lojas (loja_id) on delete cascade,
  ordem int not null default 0,
  caminho_miniatura text not null,
  caminho_media text not null,
  caminho_grande text not null,
  largura int not null check (largura > 0),
  altura int not null check (altura > 0),
  criado_em timestamptz not null default now()
);
create index vitrine_fotos_aparelho_idx on public.vitrine_fotos (vitrine_aparelho_id, ordem);

-- A foto sempre fica na mesma loja do aparelho.
create or replace function public.vitrine_fotos_mesma_loja()
returns trigger language plpgsql set search_path = '' as $$
begin
  select va.loja_id into new.loja_id from public.vitrine_aparelhos va where va.id = new.vitrine_aparelho_id;
  return new;
end;
$$;
create trigger vitrine_fotos_mesma_loja before insert or update on public.vitrine_fotos
  for each row execute function public.vitrine_fotos_mesma_loja();

-- Antes de salvar: confere o que falta para publicar, datas e preço antigo riscado.
create or replace function public.vitrine_aparelhos_antes_de_salvar()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  faltando text[] := '{}';
  qtd_fotos int;
begin
  new.atualizado_em := now();
  if tg_op = 'UPDATE' then
    new.loja_id := old.loja_id;
    new.aparelho_id := old.aparelho_id;
  else
    select a.loja_id into new.loja_id from public.aparelhos a where a.id = new.aparelho_id;
  end if;

  if new.status <> 'rascunho' and new.excluido_em is null
     and (tg_op = 'INSERT' or old.status = 'rascunho' or old.excluido_em is not null) then
    if new.preco_centavos is null then faltando := array_append(faltando, 'preço'); end if;
    if new.versao is null then faltando := array_append(faltando, 'versão (Brasil ou importado)'); end if;
    if new.chip is null then faltando := array_append(faltando, 'chip'); end if;
    if not new.imei_consultado or new.imei_consultado_em is null then
      faltando := array_append(faltando, 'IMEI consultado na Anatel, com a data');
    end if;
    if new.condicao = 'seminovo' then
      if new.estado is null then faltando := array_append(faltando, 'estado'); end if;
      if coalesce(btrim(new.detalhe_estado), '') = '' then faltando := array_append(faltando, 'detalhe do estado'); end if;
      if new.bateria_saude is null then faltando := array_append(faltando, 'saúde da bateria'); end if;
      if new.face_id_ok is null then faltando := array_append(faltando, 'Face ID'); end if;
      if new.face_id_ok = false and coalesce(btrim(new.face_id_detalhe), '') = '' then
        faltando := array_append(faltando, 'detalhe do Face ID');
      end if;
    else
      if not new.foto_caixa_ok then faltando := array_append(faltando, 'foto da caixa lacrada'); end if;
    end if;
    select count(*) into qtd_fotos from public.vitrine_fotos f where f.vitrine_aparelho_id = new.id;
    if qtd_fotos < 3 then faltando := array_append(faltando, 'pelo menos 3 fotos'); end if;
    if array_length(faltando, 1) > 0 then
      raise exception 'PUBLICAR_FALTANDO: %', array_to_string(faltando, '; ') using errcode = 'P0001';
    end if;
  end if;

  if tg_op = 'INSERT' or new.status is distinct from old.status then
    if new.status in ('disponivel', 'reservado', 'vendido') and new.publicado_em is null then new.publicado_em := now(); end if;
    if new.status in ('disponivel', 'reservado') and new.conferido_em is null then new.conferido_em := now(); end if;
    if new.status = 'reservado' then new.reservado_em := now(); else new.reservado_em := null; end if;
    if new.status = 'vendido' then new.vendido_em := coalesce(new.vendido_em, now()); else new.vendido_em := null; end if;
  end if;

  -- Preço antigo riscado: só quando baixa de verdade, publicado, e o preço velho valeu pelo menos 7 dias.
  if tg_op = 'UPDATE' and new.preco_centavos is distinct from old.preco_centavos then
    if new.preco_centavos is null then
      new.preco_anterior_centavos := null;
    elsif old.preco_centavos is not null and new.preco_centavos < old.preco_centavos
          and old.status <> 'rascunho' and old.excluido_em is null
          and coalesce(old.preco_mudou_em, old.publicado_em, old.criado_em) <= now() - interval '7 days' then
      new.preco_anterior_centavos := greatest(coalesce(old.preco_anterior_centavos, 0), old.preco_centavos);
    elsif new.preco_centavos >= coalesce(old.preco_anterior_centavos, 0) then
      new.preco_anterior_centavos := null;
    end if;
    new.preco_mudou_em := now();
  end if;
  return new;
end;
$$;
create trigger vitrine_aparelhos_antes_de_salvar
  before insert or update on public.vitrine_aparelhos
  for each row execute function public.vitrine_aparelhos_antes_de_salvar();

-- =====================================================================
-- Pedidos de "me avise quando chegar" e números de visita
-- =====================================================================
create table public.vitrine_avisos (
  id uuid primary key default gen_random_uuid(),
  loja_id uuid not null references public.vitrine_lojas (loja_id) on delete cascade,
  modelo_slug text references public.vitrine_modelos (slug) on update cascade on delete set null,
  linha text check (linha is null or char_length(linha) between 3 and 40),
  capacidade_gb int check (capacidade_gb is null or capacidade_gb in (64, 128, 256, 512, 1024, 2048)),
  nome text not null check (char_length(btrim(nome)) between 2 and 60),
  whatsapp text not null check (whatsapp ~ '^55[1-9][0-9][0-9]{8,9}$'),
  observacao text check (observacao is null or char_length(observacao) <= 200),
  criado_em timestamptz not null default now(),
  avisado_em timestamptz,
  constraint vitrine_avisos_tem_modelo check (modelo_slug is not null or linha is not null)
);
create index vitrine_avisos_pendentes_idx on public.vitrine_avisos (loja_id, criado_em) where avisado_em is null;
create unique index vitrine_avisos_sem_repeticao on public.vitrine_avisos
  (loja_id, whatsapp, coalesce(modelo_slug, ''), coalesce(linha, ''), coalesce(capacidade_gb, 0))
  where avisado_em is null;

create table public.vitrine_eventos (
  id bigint generated always as identity primary key,
  loja_id uuid not null references public.vitrine_lojas (loja_id) on delete cascade,
  vitrine_aparelho_id uuid references public.vitrine_aparelhos (id) on delete cascade,
  tipo text not null check (tipo in ('visita', 'whatsapp')),
  origem text not null check (origem in ('bio', 'story', 'whatsapp', 'direto', 'outro')),
  criado_em timestamptz not null default now()
);
create index vitrine_eventos_loja_data_idx on public.vitrine_eventos (loja_id, criado_em);

-- Pendências da ligação estoque -> vitrine (o que não deu para criar sozinho e por quê).
create table public.vitrine_pendencias (
  aparelho_id uuid primary key references public.aparelhos (id) on delete cascade,
  loja_id uuid not null,
  nome text,
  motivo text not null,
  criado_em timestamptz not null default now()
);

-- =====================================================================
-- Permissões
-- =====================================================================
alter table public.vitrine_aparelhos enable row level security;
alter table public.vitrine_fotos enable row level security;
alter table public.vitrine_avisos enable row level security;
alter table public.vitrine_eventos enable row level security;
alter table public.vitrine_pendencias enable row level security;

create or replace function public.vitrine_loja_ativa(p_loja_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select ativa from public.vitrine_lojas where loja_id = p_loja_id), false);
$$;

create policy "vitrine_aparelhos: público lê publicados" on public.vitrine_aparelhos
  for select to anon, authenticated
  using (status in ('disponivel', 'reservado', 'vendido') and excluido_em is null and public.vitrine_loja_ativa(loja_id));
create policy "vitrine_aparelhos: equipe lê" on public.vitrine_aparelhos
  for select to authenticated using (public.phoneitz_tem_acesso_loja(loja_id));
create policy "vitrine_aparelhos: equipe cria" on public.vitrine_aparelhos
  for insert to authenticated with check (exists (
    select 1 from public.aparelhos a where a.id = aparelho_id and public.phoneitz_tem_acesso_loja(a.loja_id)));
create policy "vitrine_aparelhos: equipe altera" on public.vitrine_aparelhos
  for update to authenticated using (public.phoneitz_tem_acesso_loja(loja_id))
  with check (public.phoneitz_tem_acesso_loja(loja_id));
create policy "vitrine_aparelhos: dono apaga" on public.vitrine_aparelhos
  for delete to authenticated using (public.phoneitz_e_dono_da_loja(loja_id));

create policy "vitrine_fotos: público lê de publicados" on public.vitrine_fotos
  for select to anon, authenticated using (exists (
    select 1 from public.vitrine_aparelhos va
    where va.id = vitrine_fotos.vitrine_aparelho_id
      and va.status in ('disponivel', 'reservado', 'vendido') and va.excluido_em is null
      and public.vitrine_loja_ativa(va.loja_id)));
create policy "vitrine_fotos: equipe faz tudo" on public.vitrine_fotos
  for all to authenticated
  using (exists (select 1 from public.vitrine_aparelhos va where va.id = vitrine_fotos.vitrine_aparelho_id and public.phoneitz_tem_acesso_loja(va.loja_id)))
  with check (exists (select 1 from public.vitrine_aparelhos va where va.id = vitrine_fotos.vitrine_aparelho_id and public.phoneitz_tem_acesso_loja(va.loja_id)));

create policy "vitrine_avisos: qualquer um pede em loja ligada" on public.vitrine_avisos
  for insert to anon, authenticated
  with check (avisado_em is null and criado_em > now() - interval '1 minute' and public.vitrine_loja_ativa(loja_id));
create policy "vitrine_avisos: equipe lê" on public.vitrine_avisos
  for select to authenticated using (public.phoneitz_tem_acesso_loja(loja_id));
create policy "vitrine_avisos: equipe marca" on public.vitrine_avisos
  for update to authenticated using (public.phoneitz_tem_acesso_loja(loja_id)) with check (public.phoneitz_tem_acesso_loja(loja_id));
create policy "vitrine_avisos: dono apaga" on public.vitrine_avisos
  for delete to authenticated using (public.phoneitz_e_dono_da_loja(loja_id));

create policy "vitrine_eventos: qualquer um registra em loja ligada" on public.vitrine_eventos
  for insert to anon, authenticated
  with check (criado_em > now() - interval '1 minute' and public.vitrine_loja_ativa(loja_id)
    and (vitrine_aparelho_id is null or exists (
      select 1 from public.vitrine_aparelhos va
      where va.id = vitrine_eventos.vitrine_aparelho_id and va.loja_id = vitrine_eventos.loja_id
        and va.status in ('disponivel', 'reservado', 'vendido') and va.excluido_em is null)));
create policy "vitrine_eventos: equipe lê" on public.vitrine_eventos
  for select to authenticated using (public.phoneitz_tem_acesso_loja(loja_id));

create policy "vitrine_pendencias: equipe lê" on public.vitrine_pendencias
  for select to authenticated using (public.phoneitz_tem_acesso_loja(loja_id));

revoke all on public.vitrine_modelos, public.vitrine_lojas, public.vitrine_lojas_privado, public.vitrine_aparelhos,
  public.vitrine_fotos, public.vitrine_avisos, public.vitrine_eventos, public.vitrine_pendencias from anon, authenticated;
grant select on public.vitrine_modelos, public.vitrine_lojas, public.vitrine_aparelhos, public.vitrine_fotos to anon, authenticated;
grant insert (loja_id, modelo_slug, linha, capacidade_gb, nome, whatsapp, observacao) on public.vitrine_avisos to anon, authenticated;
grant insert (loja_id, vitrine_aparelho_id, tipo, origem) on public.vitrine_eventos to anon, authenticated;
grant insert, update on public.vitrine_lojas to authenticated;
grant select, insert, update on public.vitrine_lojas_privado to authenticated;
grant insert, update, delete on public.vitrine_aparelhos to authenticated;
grant insert, update, delete on public.vitrine_fotos to authenticated;
grant select, update, delete on public.vitrine_avisos to authenticated;
grant select on public.vitrine_eventos, public.vitrine_pendencias to authenticated;

-- =====================================================================
-- Ligação estoque -> vitrine (dentro do banco, na hora; nada de cópia de 5 em 5 minutos)
-- =====================================================================
create or replace function public.vitrine_normalizar(t text)
returns text language sql immutable set search_path = '' as $$
  select ' ' || btrim(regexp_replace(
    replace(upper(translate(coalesce(t, ''), 'áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ', 'aaaaaeeeeiiiiooooouuuucAAAAAEEEEIIIIOOOOOUUUUC')), 'IPHONE', ' '),
    '[^A-Z0-9]+', ' ', 'g')) || ' '
$$;

-- Modelo da vitrine a partir do nome e do modelo escritos no estoque ("IPHONE 15 PRO MAX PC", "13 PRO MAX").
create or replace function public.vitrine_modelo_do_estoque(texto_nome text, texto_modelo text)
returns text language sql stable set search_path = '' as $$
  select m.slug
  from public.vitrine_modelos m
  cross join lateral (select public.vitrine_normalizar(m.nome) as chave) k
  where k.chave <> '  '
    and (position(k.chave in public.vitrine_normalizar(texto_nome)) > 0
         or position(k.chave in public.vitrine_normalizar(texto_modelo)) > 0)
  order by length(k.chave) desc, m.ordem desc
  limit 1
$$;

create or replace function public.vitrine_cor(t text)
returns text language sql immutable set search_path = '' as $$
  select case
    when length(btrim(coalesce(t, ''))) < 2 or btrim(t) ~ '^[^A-Za-zÀ-ú]+$' then 'A conferir'
    else coalesce(
      (select v from (values
        ('SILVER', 'Prata'), ('PRATA', 'Prata'), ('GOLD', 'Dourado'), ('DOURADO', 'Dourado'),
        ('BLACK', 'Preto'), ('PRETO', 'Preto'), ('WHITE', 'Branco'), ('BRANCO', 'Branco'),
        ('BLUE', 'Azul'), ('AZUL', 'Azul'), ('RED', 'Vermelho'), ('VERMELHO', 'Vermelho'),
        ('PURPLE', 'Roxo'), ('ROXO', 'Roxo'), ('ROSA', 'Rosa'), ('PINK', 'Rosa'),
        ('GREEN', 'Verde'), ('VERDE', 'Verde'), ('YELLOW', 'Amarelo'), ('AMARELO', 'Amarelo'),
        ('MIDNIGHT', 'Meia-noite'), ('MEIA NOITE', 'Meia-noite'), ('STARLIGHT', 'Estelar'), ('ESTELAR', 'Estelar'),
        ('GRAPHITE', 'Grafite'), ('GRAFITE', 'Grafite'), ('SPACE GRAY', 'Cinza-espacial'), ('CINZA ESPACIAL', 'Cinza-espacial'),
        ('SPACE BLACK', 'Preto-espacial'), ('PRETO ESPACIAL', 'Preto-espacial'),
        ('NATURAL', 'Titânio natural'), ('TITANIO NATURAL', 'Titânio natural'), ('DESERT', 'Titânio deserto'),
        ('TITANIO DESERTO', 'Titânio deserto'), ('COSMIC ORANGE', 'Laranja-cósmico'), ('LARANJA', 'Laranja'),
        ('DEEP BLUE', 'Azul-profundo'), ('SIERRA BLUE', 'Azul-sierra'), ('PACIFIC BLUE', 'Azul-pacífico'),
        ('DEEP PURPLE', 'Roxo-profundo'), ('ULTRAMARINE', 'Ultramarino'), ('TEAL', 'Verde-acinzentado')
      ) as c(k, v)
      where c.k = btrim(public.vitrine_normalizar(t))),
      left(initcap(lower(btrim(t))), 40))
  end
$$;

create or replace function public.vitrine_slug(t text)
returns text language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(lower(translate(t,
    'áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ', 'aaaaaeeeeiiiiooooouuuucAAAAAEEEEIIIIOOOOOUUUUC')),
    '[^a-z0-9]+', '-', 'g'), '-')
$$;

-- Cria o rascunho da vitrine para um aparelho do estoque. Devolve o motivo quando não dá.
create or replace function public.vitrine_criar_rascunho(p_aparelho_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  a record;
  v_modelo text;
  v_nome_modelo text;
  v_cap int;
  v_cond text;
  v_cor text;
  v_bat int;
  v_codigo text;
  v_maior int;
  v_id uuid := gen_random_uuid();
begin
  select ap.id, ap.loja_id, ap.nome, ap.modelo, ap.cor, ap.capacidade_gb, ap.bateria_saude, ap.condicao::text as condicao, ap.status::text as status
    into a from public.aparelhos ap where ap.id = p_aparelho_id;
  if not found then return 'aparelho não encontrado'; end if;
  if not exists (select 1 from public.vitrine_lojas vl where vl.loja_id = a.loja_id) then return null; end if;
  if exists (select 1 from public.vitrine_aparelhos va where va.aparelho_id = a.id) then return null; end if;

  v_modelo := public.vitrine_modelo_do_estoque(a.nome, a.modelo);
  v_cap := a.capacidade_gb;
  v_cond := case a.condicao when 'novo' then 'lacrado' when 'seminovo' then 'seminovo' when 'vitrine' then 'seminovo' end;
  if v_cond is null then return 'está marcado com defeito no estoque'; end if;
  if v_modelo is null then return 'não reconheci o modelo'; end if;
  if v_cap is null or v_cap not in (64, 128, 256, 512, 1024) then return 'capacidade fora do padrão'; end if;

  select m.nome into v_nome_modelo from public.vitrine_modelos m where m.slug = v_modelo;
  v_cor := public.vitrine_cor(a.cor);
  v_bat := case when v_cond = 'seminovo' and a.bateria_saude between 1 and 100 then a.bateria_saude end;
  select coalesce(max((substring(va.codigo from '^A([0-9]{2,4})$'))::int), 0) into v_maior
    from public.vitrine_aparelhos va where va.loja_id = a.loja_id and va.codigo ~ '^A[0-9]{2,4}$';
  v_codigo := 'A' || lpad((v_maior + 1)::text, 2, '0');

  insert into public.vitrine_aparelhos (id, aparelho_id, codigo, slug, modelo_slug, capacidade_gb, cor, condicao, bateria_saude)
  values (v_id, a.id, v_codigo,
    public.vitrine_slug(v_nome_modelo || ' ' || case when v_cap >= 1024 then (v_cap / 1024) || 'tb' else v_cap || 'gb' end
      || ' ' || v_cor || ' ' || left(replace(v_id::text, '-', ''), 6)),
    v_modelo, v_cap, v_cor, v_cond, v_bat);
  delete from public.vitrine_pendencias p where p.aparelho_id = a.id;
  return null;
end;
$$;

-- Gatilho no estoque: acompanha entrada, reserva, venda, devolução e baixa. Nunca derruba a operação do estoque.
create or replace function public.vitrine_acompanhar_estoque()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  motivo text;
  va record;
begin
  begin
    if not exists (select 1 from public.vitrine_lojas vl where vl.loja_id = new.loja_id) then
      return null;
    end if;
    select v.id, v.status, v.excluido_em into va from public.vitrine_aparelhos v where v.aparelho_id = new.id;

    if va.id is null then
      if new.status::text = 'em_estoque' then
        motivo := public.vitrine_criar_rascunho(new.id);
        if motivo is not null then
          insert into public.vitrine_pendencias (aparelho_id, loja_id, nome, motivo)
          values (new.id, new.loja_id, left(coalesce(new.nome, new.modelo), 60), motivo)
          on conflict (aparelho_id) do update set motivo = excluded.motivo, nome = excluded.nome, criado_em = now();
        end if;
      else
        delete from public.vitrine_pendencias p where p.aparelho_id = new.id;
      end if;
      return null;
    end if;

    if tg_op = 'UPDATE' and new.status is not distinct from old.status then
      return null;
    end if;

    if va.excluido_em is null then
      if new.status::text = 'vendido' then
        if va.status in ('disponivel', 'reservado') then
          update public.vitrine_aparelhos set status = 'vendido' where id = va.id;
        elsif va.status = 'rascunho' then
          update public.vitrine_aparelhos set excluido_em = now() where id = va.id;
        end if;
      elsif new.status::text = 'reservado' then
        if va.status = 'disponivel' then
          update public.vitrine_aparelhos set status = 'reservado' where id = va.id;
        end if;
      elsif new.status::text = 'em_estoque' then
        if va.status = 'reservado' then
          update public.vitrine_aparelhos set status = 'disponivel' where id = va.id;
        elsif va.status = 'vendido' then
          -- venda cancelada ou aparelho devolvido e revendido: volta para rascunho para o lojista conferir antes de publicar
          update public.vitrine_aparelhos set status = 'rascunho' where id = va.id;
        end if;
      else
        if va.status in ('disponivel', 'reservado') then
          update public.vitrine_aparelhos set status = 'rascunho' where id = va.id;
        end if;
      end if;
    elsif new.status::text = 'em_estoque' and va.status = 'rascunho' then
      -- rascunho que tinha ido para a lixeira porque vendeu, e voltou para o estoque
      update public.vitrine_aparelhos set excluido_em = null where id = va.id;
    end if;
  exception when others then
    begin
      insert into public.vitrine_pendencias (aparelho_id, loja_id, nome, motivo)
      values (new.id, new.loja_id, left(coalesce(new.nome, new.modelo), 60), 'não consegui atualizar a vitrine: ' || left(sqlerrm, 160))
      on conflict (aparelho_id) do update set motivo = excluded.motivo, criado_em = now();
    exception when others then
      null;
    end;
  end;
  return null;
end;
$$;

create trigger vitrine_acompanhar_estoque
  after insert or update of status on public.aparelhos
  for each row execute function public.vitrine_acompanhar_estoque();

-- Liga a vitrine de uma loja (o dono chama uma vez) e cria os rascunhos do que já está em estoque.
create or replace function public.vitrine_ligar(p_slug text, p_nome_publico text, p_cidade text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_loja uuid;
  a record;
  motivo text;
begin
  select l.id into v_loja from public.lojas l where l.user_id = auth.uid();
  if v_loja is null then
    raise exception 'Só o dono da loja liga a vitrine.' using errcode = '42501';
  end if;
  insert into public.vitrine_lojas (loja_id, slug, nome_publico, cidade)
  values (v_loja, lower(btrim(p_slug)), btrim(p_nome_publico), nullif(btrim(coalesce(p_cidade, '')), ''))
  on conflict (loja_id) do nothing;
  insert into public.vitrine_lojas_privado (loja_id) values (v_loja) on conflict (loja_id) do nothing;
  for a in select ap.id, ap.nome, ap.modelo from public.aparelhos ap where ap.loja_id = v_loja and ap.status::text = 'em_estoque' loop
    motivo := public.vitrine_criar_rascunho(a.id);
    if motivo is not null then
      insert into public.vitrine_pendencias (aparelho_id, loja_id, nome, motivo)
      values (a.id, v_loja, left(coalesce(a.nome, a.modelo), 60), motivo)
      on conflict (aparelho_id) do update set motivo = excluded.motivo;
    end if;
  end loop;
  return v_loja;
end;
$$;

revoke all on function public.vitrine_criar_rascunho(uuid) from public, anon, authenticated;
revoke all on function public.vitrine_acompanhar_estoque() from public, anon, authenticated;
revoke all on function public.vitrine_ligar(text, text, text) from public, anon;
grant execute on function public.vitrine_ligar(text, text, text) to authenticated;
grant execute on function public.vitrine_loja_ativa(uuid) to anon, authenticated;

-- =====================================================================
-- Fotos e vídeos (pasta de cada loja: <loja_id>/...)
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('vitrine', 'vitrine', true, 47185920, array['image/webp', 'image/jpeg', 'video/mp4'])
on conflict (id) do nothing;

create policy "vitrine storage: equipe envia" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'vitrine' and public.phoneitz_tem_acesso_loja(((storage.foldername(name))[1])::uuid));
create policy "vitrine storage: equipe troca" on storage.objects
  for update to authenticated
  using (bucket_id = 'vitrine' and public.phoneitz_tem_acesso_loja(((storage.foldername(name))[1])::uuid))
  with check (bucket_id = 'vitrine' and public.phoneitz_tem_acesso_loja(((storage.foldername(name))[1])::uuid));
create policy "vitrine storage: equipe apaga" on storage.objects
  for delete to authenticated
  using (bucket_id = 'vitrine' and public.phoneitz_tem_acesso_loja(((storage.foldername(name))[1])::uuid));
create policy "vitrine storage: equipe lista" on storage.objects
  for select to authenticated
  using (bucket_id = 'vitrine' and public.phoneitz_tem_acesso_loja(((storage.foldername(name))[1])::uuid));
