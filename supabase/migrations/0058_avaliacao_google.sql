-- 0058: link de avaliação da loja no Google (fila aprovada pelo Pedro, 25/12/2026).
-- Só ACRESCENTA uma coluna em configuracoes (vazia para todos). Nada é apagado nem alterado.
-- A permissão continua a da tabela: só o dono da loja lê e grava (RLS de configuracoes).
alter table public.configuracoes add column if not exists link_avaliacao_google text
  check (
    link_avaliacao_google is null
    or (
      char_length(link_avaliacao_google) between 12 and 500
      and link_avaliacao_google ~* '^https://([a-z0-9-]+\.)*(google\.com|google\.com\.br|g\.page|goo\.gl)(/|$)'
      and link_avaliacao_google !~ '\s'
    )
  );

comment on column public.configuracoes.link_avaliacao_google is
  'Link "Pedir avaliações" do Perfil da Empresa no Google. Vai na mensagem de pós-venda para o cliente avaliar a loja.';
