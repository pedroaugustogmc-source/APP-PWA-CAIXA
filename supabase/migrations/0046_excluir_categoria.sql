-- Excluir categoria mesmo em uso (pedido do Pedro, 24/12/2026): os aparelhos e acessórios
-- dela ficam "sem categoria" e a categoria é apagada, tudo de uma vez.
-- Roda com as permissões de quem chama (as regras de acesso de cada tabela continuam valendo).
create or replace function public.excluir_categoria(p_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.aparelhos set categoria_id = null where categoria_id = p_id;
  update public.acessorios set categoria_id = null where categoria_id = p_id;
  delete from public.categorias where id = p_id;
  if not found then
    raise exception 'Categoria não encontrada ou sem permissão para excluir.';
  end if;
end;
$$;
revoke all on function public.excluir_categoria(uuid) from public;
grant execute on function public.excluir_categoria(uuid) to authenticated;
