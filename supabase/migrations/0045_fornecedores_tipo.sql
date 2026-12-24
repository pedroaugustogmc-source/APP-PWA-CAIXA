-- Fornecedores separados em Aparelhos e Acessórios (pedido do Pedro, 24/12/2026).
-- Só acrescenta uma coluna opcional; nenhum fornecedor existente muda.
-- Vazio = o painel decide pelo uso (fornecedor só de acessórios vai para Acessórios; o resto, Aparelhos).
alter table public.fornecedores
  add column if not exists tipo text check (tipo in ('aparelhos', 'acessorios'));
