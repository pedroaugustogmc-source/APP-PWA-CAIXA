# 23/12/2026 · Vitrine aplicada no banco do sistema (rurqtctrbzxppeickltz)

- Backup antes: schema `backup_20261223` (57 tabelas, 1364 linhas).
- Ensaio completo desfeito no fim (TESTE_DESFEITO): 10 rascunhos A01–A10, 0 pendências.
- Aplicado: `migrations/0041_vitrine.sql` + liga a vitrine da loja 6967b712… (slug `phoneitz`, ativa = false) e cria os rascunhos do estoque.
- Conferência depois: 57 tabelas, 1364 linhas = backup, nenhuma diferença.
  Vitrine: 10 rascunhos A01–A10, 0 pendências, 40 modelos, gatilho e bucket criados, RLS em todas as tabelas novas.
- Público (chave publicável): vitrine_aparelhos [], vitrine_lojas [], privado e pendências negados (401), aparelhos [].
