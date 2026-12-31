import { describe, expect, it } from 'vitest'
import { montarBackupPdf } from './backupPdfDados'
import type { DadosBackup } from './backup'

const brl = (v: number) => `R$ ${v.toFixed(2)}`
const dados = (tabelas: Record<string, unknown[]>): DadosBackup => ({ formato: 'phoneitz-backup-dados', versao: 1, criado_em: '2026-12-30T12:00:00Z', loja: { id: 'l', nome: 'PHONEITZ' }, tabelas, puladas: [] })

describe('montarBackupPdf', () => {
  const d = dados({
    aparelhos: [
      { id: 'a1', nome: 'IPHONE 13', imei: '353317877637349', status: 'em_estoque', custo_compra: 2000, custos_extras: [{ valor: 30 }], data_compra: '2026-12-01', bateria_saude: 88 },
      { id: 'a2', nome: 'IPHONE 14', status: 'vendido', custo_compra: 2500, custos_extras: [], data_compra: '2026-11-20' },
    ],
    vendas: [
      { id: 'v1', status: 'concluida', cliente_nome: 'Ana', data_venda: '2026-12-10' },
      { id: 'v2', status: 'cancelada', cliente_nome: 'Bia', data_venda: '2026-12-11' },
    ],
    venda_itens: [
      { venda_id: 'v1', aparelho_id: 'a2', preco_unitario: 3000, custo_unitario_snapshot: 2500, quantidade: 1 },
      { venda_id: 'v2', aparelho_id: 'a1', preco_unitario: 9999, custo_unitario_snapshot: 2000, quantidade: 1 },
    ],
    venda_pagamentos: [{ venda_id: 'v1', forma: 'cartao', parcelas: 10, taxa_valor: 120, valor: 3000 }],
    clientes: [{ nome: 'Ana', contato: '99' }],
    contas_pagar: [{ descricao: 'Aluguel', valor: 800, status: 'quitada', data_pagamento: '2026-12-05' }],
    aparelho_eventos: [{ id: 1 }, { id: 2 }],
  })
  const r = montarBackupPdf(d, brl)
  it('estoque com IMEI, custo com extras e total do que está na loja', () => {
    const est = r.secoes.find((s) => s.id === 'estoque')!
    expect(est.linhas[0]).toEqual(['IPHONE 13', '353317877637349', '88%', '01/12/2026', 'Em estoque', 'R$ 2030.00'])
    expect(est.total?.at(-1)).toBe('R$ 2030.00')
  })
  it('vendas: lucro tira custo e taxa; cancelada não entra no total', () => {
    const v = r.secoes.find((s) => s.id === 'vendas')!
    const ana = v.linhas.find((l) => l[1] === 'Ana')!
    expect(ana[3]).toBe('cartão 10x')
    expect(ana[5]).toBe('R$ 380.00')
    expect(v.total).toEqual(['Total', '', '', '', 'R$ 3000.00', 'R$ 380.00'])
    expect(v.linhas.find((l) => l[1] === 'Bia')![2]).toMatch(/cancelada/)
  })
  it('resumo e tabelas extras contadas', () => {
    expect(r.resumo[0]).toMatchObject({ rotulo: 'Aparelhos na loja', valor: '1' })
    expect(r.outras).toEqual([{ tabela: 'aparelho_eventos', quantidade: 2 }])
    expect(r.secoes.some((s) => s.id === 'consignados')).toBe(false)
  })
})
