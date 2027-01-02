-- Pedro (02/01/2027): publicar sem nada obrigatório (nem fotos, nem as perguntas da ficha).
-- Só troca a conferência antes de salvar; não apaga nem muda nenhum dado. Datas e preço riscado continuam iguais.
create or replace function public.vitrine_aparelhos_antes_de_salvar()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.atualizado_em := now();
  if tg_op = 'UPDATE' then
    new.loja_id := old.loja_id;
    new.aparelho_id := old.aparelho_id;
  else
    select a.loja_id into new.loja_id from public.aparelhos a where a.id = new.aparelho_id;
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
