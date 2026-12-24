-- Dados do vendedor no rodapé da loja (como no site antigo da PhoneItz).
-- Eles ficam na parte privada da vitrine; esta função entrega só esses quatro campos,
-- e só da loja que está no ar (ou para a própria equipe, na prévia). Não muda nenhum dado.
create or replace function public.vitrine_vendedor(p_slug text)
returns table (vendedor_nome text, vendedor_documento text, vendedor_endereco text, vendedor_email text)
language sql stable security definer set search_path = '' as $$
  select p.vendedor_nome, p.vendedor_documento, p.vendedor_endereco, p.vendedor_email
  from public.vitrine_lojas l
  join public.vitrine_lojas_privado p on p.loja_id = l.loja_id
  where l.slug = p_slug
    and (l.ativa or public.phoneitz_tem_acesso_loja(l.loja_id));
$$;
revoke all on function public.vitrine_vendedor(text) from public;
grant execute on function public.vitrine_vendedor(text) to anon, authenticated;
