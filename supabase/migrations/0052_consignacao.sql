-- 0052: consignação (pedido do Pedro, 24/12/2026: "TEM QUE SER BEM FEITO").
-- Vender o iPhone de outra pessoa e ficar com uma comissão, sem usar o capital da loja.
-- Só ACRESCENTA: tabela nova, colunas novas (com valor padrão) em configuracoes, funções e gatilhos novos.
-- Nenhum dado existente é alterado ou apagado.
--
-- Regras combinadas no projeto (Diário da Loja e Consultor de Vendas):
-- - o aparelho fica com o Pedro durante o prazo (consignação, não intermediação);
-- - comissão de 10% do preço de venda, com mínimo de R$ 200; prazo de 21 dias;
-- - no máximo 2 aparelhos consignados ao mesmo tempo e R$ 6.000 somados;
-- - só entra aparelho que passou na conferência de procedência (IMEI regular, sem iCloud, documento do dono...);
-- - repasse ao dono em até 1 dia útil depois da venda.
-- Tudo isso fica editável em Ajustes (colunas consignacao_* de configuracoes).
--
-- Contas certas:
-- - na entrada, o aparelho vai para o estoque com custo zero (não é dinheiro do Pedro: não conta em "dinheiro parado");
-- - na venda, o banco calcula a comissão e o repasse e grava o repasse como custo da venda: o lucro da venda é a comissão;
-- - venda abaixo do preço mínimo combinado com o dono é bloqueada;
-- - venda cancelada volta a consignação para "na loja" (se o dono ainda não recebeu o repasse).
--
-- Segurança: só o DONO da loja vê e mexe em consignações (têm CPF e telefone de terceiros). A equipe pode
-- vender o aparelho (ele está no estoque), mas não vê os dados do dono do aparelho. O cliente da loja não vê nada.

-- ---------- Regras editáveis (Ajustes) ----------
alter table public.configuracoes add column if not exists consignacao_comissao_pct numeric(5, 2) not null default 10;
alter table public.configuracoes add column if not exists consignacao_comissao_minima numeric(12, 2) not null default 200;
alter table public.configuracoes add column if not exists consignacao_prazo_dias integer not null default 21;
alter table public.configuracoes add column if not exists consignacao_max_aparelhos integer not null default 2;
alter table public.configuracoes add column if not exists consignacao_max_valor numeric(12, 2) not null default 6000;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'configuracoes_consignacao_regras_ok') then
    alter table public.configuracoes add constraint configuracoes_consignacao_regras_ok check (
      consignacao_comissao_pct between 0 and 50
      and consignacao_comissao_minima between 0 and 5000
      and consignacao_prazo_dias between 1 and 180
      and consignacao_max_aparelhos between 1 and 50
      and consignacao_max_valor between 0 and 500000
    );
  end if;
end $$;

-- ---------- Conferência de procedência ----------
-- Todos os itens precisam estar marcados; "origem" diz como o dono comprovou de onde veio o aparelho.
create or replace function public.phoneitz_procedencia_ok(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p is not null
    and jsonb_typeof(p) = 'object'
    and coalesce((p ->> 'imei_anatel')::boolean, false)
    and coalesce((p ->> 'sem_icloud')::boolean, false)
    and coalesce((p ->> 'documento_conferido')::boolean, false)
    and coalesce((p ->> 'face_id')::boolean, false)
    and coalesce((p ->> 'pecas_ok')::boolean, false)
    and coalesce(p ->> 'origem', '') in ('nota_fiscal', 'comprovante_compra', 'caixa_e_documento', 'declaracao')
$$;

-- Próximo dia útil (segunda a sexta) depois de uma data. Feriado não entra: o Pedro repassa antes, se quiser.
create or replace function public.phoneitz_proximo_dia_util(p date)
returns date
language sql
immutable
set search_path = ''
as $$
  select case extract(isodow from p)::int
    when 5 then p + 3
    when 6 then p + 2
    else p + 1
  end
$$;

-- ---------- Tabela ----------
create table if not exists public.consignacoes (
  id uuid primary key default gen_random_uuid(),
  loja_id uuid not null references public.lojas (id) on delete cascade,
  numero integer not null,
  aparelho_id uuid unique references public.aparelhos (id) on delete set null,
  status text not null default 'na_loja' check (status in ('na_loja', 'vendido', 'repassado', 'devolvido')),
  dono_nome text not null check (char_length(btrim(dono_nome)) between 3 and 120),
  dono_cpf text check (dono_cpf is null or dono_cpf ~ '^[0-9]{11}$'),
  dono_telefone text check (dono_telefone is null or dono_telefone ~ '^[0-9]{10,13}$'),
  dono_endereco text check (dono_endereco is null or char_length(dono_endereco) <= 200),
  preco_anuncio numeric(12, 2) not null check (preco_anuncio > 0 and preco_anuncio <= 100000),
  preco_minimo numeric(12, 2) not null check (preco_minimo > 0),
  comissao_pct numeric(5, 2) not null check (comissao_pct between 0 and 50),
  comissao_minima numeric(12, 2) not null check (comissao_minima between 0 and 5000),
  prazo_dias integer not null check (prazo_dias between 1 and 180),
  entrada_em date not null default ((now() at time zone 'America/Araguaina')::date),
  vence_em date not null,
  exclusividade boolean not null default true,
  procedencia jsonb not null check (public.phoneitz_procedencia_ok(procedencia)),
  estado text check (estado is null or char_length(estado) <= 500),
  acompanha text check (acompanha is null or char_length(acompanha) <= 200),
  observacoes text check (observacoes is null or char_length(observacoes) <= 1000),
  venda_id uuid references public.vendas (id) on delete set null,
  valor_venda numeric(12, 2),
  comissao numeric(12, 2),
  repasse numeric(12, 2),
  repasse_ate date,
  repassado_em date,
  devolvido_em date,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (loja_id, numero),
  check (preco_minimo <= preco_anuncio),
  check (vence_em >= entrada_em),
  check (status <> 'vendido' or (venda_id is not null and valor_venda is not null and repasse is not null and repasse_ate is not null)),
  check (status <> 'repassado' or (repassado_em is not null and repasse is not null and valor_venda is not null)),
  check (status <> 'devolvido' or devolvido_em is not null),
  check (repasse is null or (repasse >= 0 and comissao >= 0))
);

create index if not exists consignacoes_loja_status_idx on public.consignacoes (loja_id, status);

-- Número sequencial por loja (CS-0001, CS-0002...), sem buraco por corrida.
create or replace function public.phoneitz_consignacao_numero()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('consignacao:' || new.loja_id::text));
  select coalesce(max(c.numero), 0) + 1 into new.numero from public.consignacoes c where c.loja_id = new.loja_id;
  return new;
end;
$$;
drop trigger if exists consignacao_numero on public.consignacoes;
create trigger consignacao_numero before insert on public.consignacoes
  for each row execute function public.phoneitz_consignacao_numero();

-- Protege as contas: valores da venda e do repasse só mudam pelos gatilhos da venda;
-- status só anda pelos caminhos certos.
create or replace function public.phoneitz_consignacao_protege()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  interno boolean := coalesce(current_setting('phoneitz.consignacao_interna', true), '') = '1';
begin
  new.atualizado_em := now();
  if interno then
    return new;
  end if;
  if new.loja_id is distinct from old.loja_id or new.numero is distinct from old.numero
     or new.aparelho_id is distinct from old.aparelho_id or new.entrada_em is distinct from old.entrada_em
     or new.venda_id is distinct from old.venda_id or new.valor_venda is distinct from old.valor_venda
     or new.comissao is distinct from old.comissao or new.repasse is distinct from old.repasse
     or new.repasse_ate is distinct from old.repasse_ate then
    raise exception 'CONSIGNACAO_PROTEGIDA: esses dados vêm da venda e não podem ser mudados à mão.';
  end if;
  if new.status is distinct from old.status then
    if not ((old.status = 'vendido' and new.status = 'repassado')
         or (old.status = 'repassado' and new.status = 'vendido' and new.repassado_em is null)) then
      raise exception 'CONSIGNACAO_STATUS: não dá para mudar de % para % por aqui.', old.status, new.status;
    end if;
  elsif new.repassado_em is distinct from old.repassado_em and new.status <> 'repassado' then
    raise exception 'CONSIGNACAO_STATUS: a data do repasse só existe depois do repasse.';
  end if;
  if old.status <> 'na_loja' and (new.preco_anuncio is distinct from old.preco_anuncio or new.preco_minimo is distinct from old.preco_minimo
     or new.comissao_pct is distinct from old.comissao_pct or new.comissao_minima is distinct from old.comissao_minima) then
    raise exception 'CONSIGNACAO_PROTEGIDA: preço e comissão não mudam depois da venda.';
  end if;
  return new;
end;
$$;
drop trigger if exists consignacao_protege on public.consignacoes;
create trigger consignacao_protege before update on public.consignacoes
  for each row execute function public.phoneitz_consignacao_protege();

-- ---------- Segurança: só o dono da loja ----------
alter table public.consignacoes enable row level security;

drop policy if exists "consignacoes: dono lê" on public.consignacoes;
create policy "consignacoes: dono lê" on public.consignacoes
  for select to authenticated using (public.phoneitz_e_dono_da_loja(loja_id));
drop policy if exists "consignacoes: dono cria" on public.consignacoes;
create policy "consignacoes: dono cria" on public.consignacoes
  for insert to authenticated with check (public.phoneitz_e_dono_da_loja(loja_id));
drop policy if exists "consignacoes: dono altera" on public.consignacoes;
create policy "consignacoes: dono altera" on public.consignacoes
  for update to authenticated using (public.phoneitz_e_dono_da_loja(loja_id))
  with check (public.phoneitz_e_dono_da_loja(loja_id));
-- Não existe política de apagar: o histórico de consignação fica guardado.

revoke all on public.consignacoes from anon;
revoke all on public.consignacoes from authenticated;
grant select, insert, update on public.consignacoes to authenticated;

-- ---------- Nova consignação (aparelho + consignação juntos, tudo ou nada) ----------
create or replace function public.phoneitz_criar_consignacao(p jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_loja uuid := public.phoneitz_current_loja_id();
  v_hoje date := (now() at time zone 'America/Araguaina')::date;
  cfg record;
  v_qtd int;
  v_soma numeric;
  v_anuncio numeric := (p ->> 'preco_anuncio')::numeric;
  v_minimo numeric := (p ->> 'preco_minimo')::numeric;
  v_prazo int;
  v_pct numeric;
  v_min_com numeric;
  v_aparelho uuid;
  v_id uuid;
  v_nome text;
begin
  if v_loja is null or not public.phoneitz_e_dono_da_loja(v_loja) then
    raise exception 'CONSIGNACAO_SO_DONO: só o dono da loja faz consignação.';
  end if;
  if not public.phoneitz_procedencia_ok(p -> 'procedencia') then
    raise exception 'CONSIGNACAO_PROCEDENCIA: falta conferir a procedência. Aparelho sem origem comprovada não entra.';
  end if;
  if coalesce(btrim(p ->> 'imei'), '') = '' then
    raise exception 'CONSIGNACAO_IMEI: o IMEI é obrigatório.';
  end if;

  select c.consignacao_comissao_pct as pct, c.consignacao_comissao_minima as minima, c.consignacao_prazo_dias as prazo,
         c.consignacao_max_aparelhos as max_qtd, c.consignacao_max_valor as max_valor
    into cfg
  from public.configuracoes c where c.loja_id = v_loja
  order by c.id limit 1;

  v_pct := coalesce((p ->> 'comissao_pct')::numeric, cfg.pct, 10);
  v_min_com := coalesce((p ->> 'comissao_minima')::numeric, cfg.minima, 200);
  v_prazo := coalesce((p ->> 'prazo_dias')::int, cfg.prazo, 21);

  select count(*), coalesce(sum(c.preco_anuncio), 0) into v_qtd, v_soma
  from public.consignacoes c where c.loja_id = v_loja and c.status = 'na_loja';
  if v_qtd + 1 > coalesce(cfg.max_qtd, 2) then
    raise exception 'CONSIGNACAO_LIMITE: já tem % aparelho(s) consignado(s), o limite é %.', v_qtd, coalesce(cfg.max_qtd, 2);
  end if;
  if v_soma + coalesce(v_anuncio, 0) > coalesce(cfg.max_valor, 6000) then
    raise exception 'CONSIGNACAO_LIMITE: com este aparelho a soma dos consignados passa de R$ %.', to_char(coalesce(cfg.max_valor, 6000), 'FM999999990');
  end if;

  v_nome := upper(left(btrim(coalesce(p ->> 'nome', p ->> 'modelo', 'iPhone')), 80));
  insert into public.aparelhos (loja_id, nome, modelo, cor, capacidade_gb, bateria_saude, imei, imei2, condicao, status,
                                custo_compra, custos_extras, data_compra, preco_sugerido, dias_planejados, observacoes)
  values (v_loja, v_nome, coalesce(p ->> 'modelo', ''), nullif(p ->> 'cor', ''), (p ->> 'capacidade_gb')::int,
          (p ->> 'bateria_saude')::smallint, btrim(p ->> 'imei'), nullif(btrim(coalesce(p ->> 'imei2', '')), ''),
          'seminovo', 'em_estoque', 0, '[]'::jsonb, v_hoje, v_anuncio, v_prazo,
          left('Consignado de ' || btrim(p ->> 'dono_nome') || '. Custo zero: o repasse ao dono entra como custo na venda.', 500))
  returning id into v_aparelho;

  insert into public.consignacoes (loja_id, aparelho_id, dono_nome, dono_cpf, dono_telefone, dono_endereco,
                                   preco_anuncio, preco_minimo, comissao_pct, comissao_minima, prazo_dias,
                                   entrada_em, vence_em, exclusividade, procedencia, estado, acompanha, observacoes)
  values (v_loja, v_aparelho, btrim(p ->> 'dono_nome'), nullif(regexp_replace(coalesce(p ->> 'dono_cpf', ''), '\D', '', 'g'), ''),
          nullif(regexp_replace(coalesce(p ->> 'dono_telefone', ''), '\D', '', 'g'), ''), nullif(btrim(coalesce(p ->> 'dono_endereco', '')), ''),
          v_anuncio, v_minimo, v_pct, v_min_com, v_prazo, v_hoje, v_hoje + v_prazo, coalesce((p ->> 'exclusividade')::boolean, true),
          p -> 'procedencia', nullif(btrim(coalesce(p ->> 'estado', '')), ''), nullif(btrim(coalesce(p ->> 'acompanha', '')), ''),
          nullif(btrim(coalesce(p ->> 'observacoes', '')), ''))
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.phoneitz_criar_consignacao(jsonb) from public, anon;
grant execute on function public.phoneitz_criar_consignacao(jsonb) to authenticated;

-- ---------- Devolver ao dono (aparelho sai do estoque e da loja) ----------
create or replace function public.phoneitz_devolver_consignacao(p_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  c record;
  v_hoje date := (now() at time zone 'America/Araguaina')::date;
begin
  select * into c from public.consignacoes where id = p_id for update;
  if c.id is null or not public.phoneitz_e_dono_da_loja(c.loja_id) then
    raise exception 'CONSIGNACAO_SO_DONO: consignação não encontrada.';
  end if;
  if c.status <> 'na_loja' then
    raise exception 'CONSIGNACAO_STATUS: só dá para devolver aparelho que ainda está na loja.';
  end if;
  perform set_config('phoneitz.consignacao_interna', '1', true);
  update public.consignacoes set status = 'devolvido', devolvido_em = v_hoje where id = p_id;
  perform set_config('phoneitz.consignacao_interna', '', true);
  if c.aparelho_id is not null then
    update public.aparelhos set status = 'baixado' where id = c.aparelho_id and status in ('em_estoque', 'reservado');
    update public.vitrine_aparelhos set excluido_em = now() where aparelho_id = c.aparelho_id and excluido_em is null;
  end if;
end;
$$;
revoke all on function public.phoneitz_devolver_consignacao(uuid) from public, anon;
grant execute on function public.phoneitz_devolver_consignacao(uuid) to authenticated;

-- ---------- Venda: comissão, repasse e bloqueio abaixo do mínimo ----------
-- security definer: quem vende pode ser alguém da equipe, que não lê consignações.
create or replace function public.phoneitz_consignacao_na_venda()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  v_data date;
  v_preco numeric;
  v_com numeric;
begin
  if new.aparelho_id is null then
    return new;
  end if;
  select * into c from public.consignacoes
  where aparelho_id = new.aparelho_id and status = 'na_loja' and loja_id = new.loja_id
  for update;
  if c.id is null then
    return new;
  end if;
  v_preco := new.preco_unitario;
  if v_preco < c.preco_minimo then
    raise exception 'CONSIGNADO_ABAIXO_DO_MINIMO: esse aparelho é consignado e o mínimo combinado com o dono é R$ %.',
      replace(to_char(c.preco_minimo, 'FM999999990.00'), '.', ',');
  end if;
  v_com := least(v_preco, greatest(round(v_preco * c.comissao_pct / 100, 2), c.comissao_minima));
  new.custo_unitario_snapshot := v_preco - v_com;
  select v.data_venda into v_data from public.vendas v where v.id = new.venda_id;
  perform set_config('phoneitz.consignacao_interna', '1', true);
  update public.consignacoes
     set status = 'vendido', venda_id = new.venda_id, valor_venda = v_preco, comissao = v_com,
         repasse = v_preco - v_com, repasse_ate = public.phoneitz_proximo_dia_util(coalesce(v_data, (now() at time zone 'America/Araguaina')::date))
   where id = c.id;
  perform set_config('phoneitz.consignacao_interna', '', true);
  return new;
end;
$$;
revoke all on function public.phoneitz_consignacao_na_venda() from public, anon, authenticated;
drop trigger if exists consignacao_na_venda on public.venda_itens;
create trigger consignacao_na_venda before insert on public.venda_itens
  for each row execute function public.phoneitz_consignacao_na_venda();

-- Venda cancelada: a consignação volta para "na loja", se o dono ainda não recebeu.
create or replace function public.phoneitz_consignacao_venda_cancelada()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
begin
  if old.aparelho_id is null then
    return old;
  end if;
  select * into c from public.consignacoes where aparelho_id = old.aparelho_id and venda_id = old.venda_id for update;
  if c.id is null then
    return old;
  end if;
  if c.status = 'repassado' then
    raise exception 'CONSIGNADO_JA_REPASSADO: o dono desse aparelho consignado já recebeu o repasse. Desfaça o repasse na tela de Consignados antes de cancelar a venda.';
  end if;
  perform set_config('phoneitz.consignacao_interna', '1', true);
  update public.consignacoes
     set status = 'na_loja', venda_id = null, valor_venda = null, comissao = null, repasse = null, repasse_ate = null
   where id = c.id;
  perform set_config('phoneitz.consignacao_interna', '', true);
  return old;
end;
$$;
revoke all on function public.phoneitz_consignacao_venda_cancelada() from public, anon, authenticated;
drop trigger if exists consignacao_venda_cancelada on public.venda_itens;
create trigger consignacao_venda_cancelada before delete on public.venda_itens
  for each row execute function public.phoneitz_consignacao_venda_cancelada();

grant execute on function public.phoneitz_procedencia_ok(jsonb) to authenticated;
grant execute on function public.phoneitz_proximo_dia_util(date) to authenticated;

-- Aparelho consignado que ainda está na loja não pode ser excluído do estoque: é do dono. Devolva pela tela de Consignados.
create or replace function public.phoneitz_consignado_nao_exclui()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.consignacoes c where c.aparelho_id = old.id and c.status in ('na_loja', 'vendido')) then
    raise exception 'CONSIGNADO_NAO_EXCLUI: esse aparelho é consignado. Para tirar do estoque, devolva ao dono na tela de Consignados.';
  end if;
  return old;
end;
$$;
revoke all on function public.phoneitz_consignado_nao_exclui() from public, anon, authenticated;
drop trigger if exists consignado_nao_exclui on public.aparelhos;
create trigger consignado_nao_exclui before delete on public.aparelhos
  for each row execute function public.phoneitz_consignado_nao_exclui();

-- Quais aparelhos da loja são consignados (para a Loja e os Avisos mostrarem o lucro certo: a comissão).
-- Só regras de preço: nada de nome, CPF ou telefone do dono. A equipe também usa (vende o aparelho).
create or replace function public.phoneitz_consignados_na_loja()
returns table (aparelho_id uuid, numero integer, preco_minimo numeric, comissao_pct numeric, comissao_minima numeric, vence_em date)
language sql
stable
security definer
set search_path = ''
as $$
  select c.aparelho_id, c.numero, c.preco_minimo, c.comissao_pct, c.comissao_minima, c.vence_em
  from public.consignacoes c
  where c.status = 'na_loja'
    and c.aparelho_id is not null
    and c.loja_id = public.phoneitz_current_loja_id()
    and public.phoneitz_tem_acesso_loja(c.loja_id)
$$;
revoke all on function public.phoneitz_consignados_na_loja() from public, anon;
grant execute on function public.phoneitz_consignados_na_loja() to authenticated;
