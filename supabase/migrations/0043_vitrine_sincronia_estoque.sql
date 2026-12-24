-- Sincronia completa estoque → loja (pedido do Pedro, 23/12/2026: "tudo que eu
-- fizer no painel tem que estar sincronizado com a loja").
--
-- Só acrescenta: duas funções novas e dois gatilhos novos. Nenhuma tabela,
-- coluna ou dado existente muda. O gatilho de status da 0041 continua igual.
--
-- 1) Editar o aparelho no estoque (cor, bateria, capacidade, modelo, condição)
--    atualiza a ficha da vitrine. Regra para não apagar o que o lojista
--    arrumou na Vitrine: cada campo só muda se ainda estiver igual ao que veio
--    do estoque (ou vazio). Aparelho que vira "com defeito" sai do site
--    (volta para rascunho) e aparece nas pendências. Aparelho que estava nas
--    pendências e foi corrigido no estoque vira rascunho sozinho.
-- 2) Apagar o aparelho no estoque tira ele da loja na hora (vai para a
--    lixeira da vitrine antes de sumir), sem quebrar a exclusão do estoque.
-- Nunca derruba a operação do estoque: qualquer erro vira uma pendência.

create or replace function public.vitrine_acompanhar_dados()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  va record;
  v_modelo_antigo text;
  v_modelo_novo text;
  v_cond_antiga text;
  v_cond_nova text;
  v_cor_antiga text;
  v_cor_nova text;
  motivo text;
begin
  begin
    if not exists (select 1 from public.vitrine_lojas vl where vl.loja_id = new.loja_id) then
      return null;
    end if;

    select v.* into va from public.vitrine_aparelhos v where v.aparelho_id = new.id;

    -- Ainda não está na vitrine: se estava pendente e foi corrigido, tenta de novo.
    if va.id is null then
      if new.status::text = 'em_estoque' then
        motivo := public.vitrine_criar_rascunho(new.id);
        if motivo is not null then
          insert into public.vitrine_pendencias (aparelho_id, loja_id, nome, motivo)
          values (new.id, new.loja_id, left(coalesce(new.nome, new.modelo), 60), motivo)
          on conflict (aparelho_id) do update set motivo = excluded.motivo, nome = excluded.nome, criado_em = now();
        end if;
      end if;
      return null;
    end if;

    if va.excluido_em is not null then
      return null;
    end if;

    v_cond_antiga := case old.condicao::text when 'novo' then 'lacrado' when 'seminovo' then 'seminovo' when 'vitrine' then 'seminovo' end;
    v_cond_nova := case new.condicao::text when 'novo' then 'lacrado' when 'seminovo' then 'seminovo' when 'vitrine' then 'seminovo' end;

    -- Virou "com defeito": sai do site e vira pendência.
    if v_cond_nova is null then
      update public.vitrine_aparelhos set status = 'rascunho' where id = va.id and status in ('disponivel', 'reservado');
      insert into public.vitrine_pendencias (aparelho_id, loja_id, nome, motivo)
      values (new.id, new.loja_id, left(coalesce(new.nome, new.modelo), 60), 'está marcado com defeito no estoque')
      on conflict (aparelho_id) do update set motivo = excluded.motivo, nome = excluded.nome, criado_em = now();
      return null;
    end if;

    -- Condição (seminovo/lacrado): só se a vitrine ainda estiver com a do estoque.
    if v_cond_nova is distinct from v_cond_antiga and va.condicao = coalesce(v_cond_antiga, va.condicao) then
      update public.vitrine_aparelhos set condicao = v_cond_nova where id = va.id;
    end if;

    -- Modelo.
    v_modelo_antigo := public.vitrine_modelo_do_estoque(old.nome, old.modelo);
    v_modelo_novo := public.vitrine_modelo_do_estoque(new.nome, new.modelo);
    if v_modelo_novo is not null and v_modelo_novo is distinct from v_modelo_antigo
       and (v_modelo_antigo is null or va.modelo_slug = v_modelo_antigo) then
      update public.vitrine_aparelhos set modelo_slug = v_modelo_novo where id = va.id;
    end if;

    -- Capacidade.
    if new.capacidade_gb is distinct from old.capacidade_gb and new.capacidade_gb in (64, 128, 256, 512, 1024)
       and va.capacidade_gb is not distinct from coalesce(old.capacidade_gb, va.capacidade_gb) then
      update public.vitrine_aparelhos set capacidade_gb = new.capacidade_gb where id = va.id;
    end if;

    -- Cor.
    v_cor_antiga := public.vitrine_cor(old.cor);
    v_cor_nova := public.vitrine_cor(new.cor);
    if v_cor_nova is distinct from v_cor_antiga and va.cor = v_cor_antiga then
      update public.vitrine_aparelhos set cor = v_cor_nova where id = va.id;
    end if;

    -- Saúde da bateria (só seminovo).
    if new.bateria_saude is distinct from old.bateria_saude
       and (va.bateria_saude is null or va.bateria_saude is not distinct from old.bateria_saude) then
      update public.vitrine_aparelhos
        set bateria_saude = case when condicao = 'seminovo' and new.bateria_saude between 1 and 100 then new.bateria_saude else null end
        where id = va.id;
    end if;

    delete from public.vitrine_pendencias p where p.aparelho_id = new.id and p.motivo = 'está marcado com defeito no estoque';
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

create trigger vitrine_acompanhar_dados
  after update of nome, modelo, cor, capacidade_gb, bateria_saude, condicao on public.aparelhos
  for each row execute function public.vitrine_acompanhar_dados();

-- Antes de apagar do estoque: tira da loja na hora. A linha da vitrine some junto
-- com o aparelho (on delete cascade da 0041); isto garante que, mesmo se a
-- exclusão demorar ou falhar no meio, o cliente não veja o aparelho.
create or replace function public.vitrine_antes_de_apagar_estoque()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    update public.vitrine_aparelhos set excluido_em = now() where aparelho_id = old.id and excluido_em is null;
  exception when others then
    null;
  end;
  return old;
end;
$$;

create trigger vitrine_antes_de_apagar_estoque
  before delete on public.aparelhos
  for each row execute function public.vitrine_antes_de_apagar_estoque();

revoke all on function public.vitrine_acompanhar_dados() from public;
revoke all on function public.vitrine_acompanhar_dados() from anon, authenticated;
revoke all on function public.vitrine_antes_de_apagar_estoque() from public;
revoke all on function public.vitrine_antes_de_apagar_estoque() from anon, authenticated;
