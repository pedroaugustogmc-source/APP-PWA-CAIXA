import { describe, expect, it } from 'vitest'
import {
  comparacaoAteOMesmoDia,
  giroDoCapital,
  itensVendidos,
  linhaDoTempoDoMes,
  margemMediaPorAparelho,
  margemRealVsEstimada,
  metaViva,
  pontoDeEquilibrio,
  prestacaoDeContas,
  projecaoFechamento,
  rankingDoMes,
  semanaDaPrestacao,
  textoPrestacao,
} from './inicioMes'
import type { Aparelho, ContaPagar, ContaReceber, VendaCompleta } from '../types/domain'

const ap = (id: string, nome: string, custo: number, data_compra: string, extra: Partial<Aparelho> = {}) =>
  ({ id, nome, custo_compra: custo, custos_extras: [], data_compra, status: 'vendido', preco_sugerido: null, ...extra }) as unknown as Aparelho

function venda(id: string, data: string, preco: number, custo: number, a: Aparelho, extra: Partial<VendaCompleta> = {}): VendaCompleta {
  return {
    id,
    data_venda: data,
    status: 'concluida',
    created_at: `${data}T12:00:00Z`,
    cliente_nome: null,
    comissao_vendedor_valor: 0,
    itens: [{ id: `i-${id}`, venda_id: id, aparelho_id: a.id, acessorio_id: null, quantidade: 1, preco_unitario: preco, custo_unitario_snapshot: custo, aparelho: a }],
    pagamentos: [{ id: `p-${id}`, venda_id: id, forma: 'pix', valor: preco, parcelas: 1, taxa_pct: 0, taxa_valor: 0 }],
    tradeIn: null,
    ...extra,
  } as unknown as VendaCompleta
}

const a1 = ap('a1', 'IPHONE 13', 2000, '2026-12-01', { preco_sugerido: 2500 })
const a2 = ap('a2', 'IPHONE 14', 2500, '2026-12-05', { preco_sugerido: 3100 })
const a3 = ap('a3', 'IPHONE 12', 1500, '2026-11-01')
const vendas = [
  venda('v1', '2026-12-04', 2500, 2000, a1), // lucro 500, 3 dias, estimado 500
  venda('v2', '2026-12-20', 3000, 2500, a2), // lucro 500, 15 dias, estimado 600
  venda('v3', '2026-11-10', 1900, 1500, a3), // lucro 400 (mês passado, dia 10)
  venda('v4', '2026-11-28', 1800, 1500, ap('a4', 'IPHONE 11', 1500, '2026-11-20')), // lucro 300 (depois do dia 25)
]

describe('Início do mês', () => {
  it('lucro por aparelho e margem média', () => {
    const itens = itensVendidos(vendas, { inicio: '2026-12-01', fim: '2026-12-31' })
    expect(itens.map((i) => [i.nome, i.lucro, i.dias, i.estimado])).toEqual([
      ['IPHONE 13', 500, 3, 500],
      ['IPHONE 14', 500, 15, 600],
    ])
    expect(margemMediaPorAparelho(vendas, '2026-12-25')).toBe(425)
  })

  it('meta viva: falta, por dia (contando hoje) e quantos aparelhos', () => {
    const m = metaViva({ lucroMes: 1000, meta: 3000, margemMedia: 425, hoje: '2026-12-25' })!
    expect(m.falta).toBe(2000)
    expect(m.diasRestantes).toBe(7)
    expect(m.porDia).toBe(285.71)
    expect(m.aparelhos).toBe(5)
    expect(metaViva({ lucroMes: 3500, meta: 3000, margemMedia: 425, hoje: '2026-12-25' })!.batida).toBe(true)
    expect(metaViva({ lucroMes: 1000, meta: 0, margemMedia: 425 })).toBeNull()
  })

  it('comparação justa: só até o mesmo dia do mês passado', () => {
    const c = comparacaoAteOMesmoDia(vendas, '2026-12-25')
    expect(c.atual).toBe(1000)
    expect(c.anterior).toBe(400) // a venda de 28/11 fica de fora
    expect(c.variacao).toBe(1.5)
    expect(c.periodoAnterior).toEqual({ inicio: '2026-11-01', fim: '2026-11-25' })
    // 31 de março compara com 28 de fevereiro
    expect(comparacaoAteOMesmoDia([], '2027-03-31').periodoAnterior.fim).toBe('2027-02-28')
    expect(comparacaoAteOMesmoDia([], '2026-12-25').variacao).toBeNull()
  })

  it('projeção do fechamento em três cenários, no ritmo dos últimos 30 dias', () => {
    const p = projecaoFechamento(vendas, '2026-12-25')
    // últimos 30 dias (26/11 a 25/12): 300 + 500 + 500 = 1300 → 43,33 por dia; faltam 6 dias
    expect(p.ritmoDia).toBe(43.33)
    expect(p.diasRestantes).toBe(6)
    expect(p.provavel).toBe(1260)
    expect(p.ruim).toBe(1130)
    expect(p.bom).toBe(1390)
  })

  it('ponto de equilíbrio: o dia em que o lucro passou das contas fixas', () => {
    const fixa = (id: string, valor: number) => ({ id, recorrente: true, serie_id: id, status: 'pendente', valor, data_vencimento: '2026-12-10', descricao: id }) as unknown as ContaPagar
    const p = pontoDeEquilibrio({ vendas, contasPagar: [fixa('aluguel', 600), fixa('internet', 100)], margemMedia: 425, hoje: '2026-12-25' })!
    expect(p.fixas).toBe(700)
    expect(p.lucro).toBe(1000)
    expect(p.passouEm).toBe('2026-12-20')
    expect(p.falta).toBe(0)
    const ainda = pontoDeEquilibrio({ vendas, contasPagar: [fixa('aluguel', 1500)], margemMedia: 425, hoje: '2026-12-25' })!
    expect(ainda.passouEm).toBeNull()
    expect(ainda.falta).toBe(500)
    expect(ainda.aparelhos).toBe(2)
    expect(pontoDeEquilibrio({ vendas, contasPagar: [], margemMedia: 425 })).toBeNull()
  })

  it('giro do capital e dias médios para vender', () => {
    const estoque = [ap('e1', 'X', 3000, '2026-12-22', { status: 'em_estoque' }), ap('e2', 'Y', 1500, '2026-12-23', { status: 'em_estoque' })]
    const g = giroDoCapital({ vendas, aparelhos: estoque, hoje: '2026-12-25' })
    expect(g.custoVendidoMes).toBe(4500)
    expect(g.capitalEstoque).toBe(4500)
    expect(g.giro).toBe(1)
    expect(g.diasMedios).toBe(9)
    expect(giroDoCapital({ vendas, aparelhos: [], hoje: '2026-12-25' }).giro).toBeNull()
  })

  it('margem real contra a estimada na compra', () => {
    const m = margemRealVsEstimada(vendas, { inicio: '2026-12-01', fim: '2026-12-31' })!
    expect(m.mediaReal).toBe(500)
    expect(m.mediaEstimada).toBe(550)
    expect(m.acerto).toBe(0.5)
    expect(m.itens[0]!.nome).toBe('IPHONE 14') // a maior diferença para baixo vem primeiro
    expect(m.itens[0]!.diferenca).toBe(-100)
    const semPreco = margemRealVsEstimada(vendas, { inicio: '2026-11-01', fim: '2026-11-30' })!
    expect(semPreco.itens).toEqual([])
    expect(semPreco.semEstimativa).toBe(2)
  })

  it('ranking do mês', () => {
    const r = rankingDoMes(vendas, { inicio: '2026-12-01', fim: '2026-12-31' })
    expect(r.maisRapido!.nome).toBe('IPHONE 13')
    expect(r.maisLento!.nome).toBe('IPHONE 14')
    expect(r.total).toBe(2)
    expect(rankingDoMes([], { inicio: '2026-12-01', fim: '2026-12-31' }).maiorLucro).toBeNull()
  })

  it('linha do tempo do mês, mais recente primeiro', () => {
    const contasPagar = [{ id: 'c1', descricao: 'Aluguel', valor: 600, status: 'quitada', data_pagamento: '2026-12-10', data_vencimento: '2026-12-10' }] as unknown as ContaPagar[]
    const contasReceber = [{ id: 'r1', descricao: 'Parcela', cliente_nome: 'Bia', valor: 300, status: 'quitada', data_recebimento: '2026-12-15', venda_id: null }] as unknown as ContaReceber[]
    const l = linhaDoTempoDoMes({
      vendas,
      aparelhos: [a1, a2, a3],
      contasPagar,
      contasReceber,
      consignacoes: [{ numero: 2, dono_nome: 'José', entrada_em: '2026-12-12', repassado_em: null, repasse: null, devolvido_em: null, aparelho: { nome: 'IPHONE 13 PRO' } }],
      mes: { inicio: '2026-12-01', fim: '2026-12-31' },
    })
    expect(l.map((e) => `${e.dia} ${e.tipo}`)).toEqual([
      '2026-12-20 venda',
      '2026-12-15 recebida',
      '2026-12-12 consignado',
      '2026-12-10 paga',
      '2026-12-05 compra',
      '2026-12-04 venda',
      '2026-12-01 compra',
    ])
    expect(l[2]!.titulo).toBe('Consignado recebido (CS-0002): IPHONE 13 PRO de José')
  })

  it('semana da prestação: no domingo é a semana que fechou', () => {
    expect(semanaDaPrestacao('2026-12-27')).toEqual({ semana: { inicio: '2026-12-20', fim: '2026-12-26' }, fechada: true }) // domingo
    expect(semanaDaPrestacao('2026-12-25')).toEqual({ semana: { inicio: '2026-12-20', fim: '2026-12-25' }, fechada: false }) // sexta
    expect(semanaDaPrestacao('2026-12-25', true).semana).toEqual({ inicio: '2026-12-13', fim: '2026-12-19' })
  })

  it('consignado (custo zero) não vira compra, nem capital, nem margem estimada', () => {
    const cs = ap('cs1', 'IPHONE 15', 0, '2026-12-21', { status: 'em_estoque', preco_sugerido: 4000 })
    const csVendido = ap('cs2', 'IPHONE 15 PRO', 0, '2026-12-02', { preco_sugerido: 5000 })
    const vCs = venda('vcs', '2026-12-22', 5000, 4600, csVendido) // comissão R$ 400
    const todas = [...vendas, vCs]
    const itens = itensVendidos(todas, { inicio: '2026-12-22', fim: '2026-12-22' })
    expect(itens[0]!.consignado).toBe(true)
    expect(itens[0]!.estimado).toBeNull()
    const m = margemRealVsEstimada(todas, { inicio: '2026-12-01', fim: '2026-12-31' })!
    expect(m.itens.length).toBe(2)
    expect(m.semEstimativa).toBe(0)
    const g = giroDoCapital({ vendas: todas, aparelhos: [cs, ap('e1', 'X', 4500, '2026-12-22', { status: 'em_estoque' })], hoje: '2026-12-25' })
    expect(g.custoVendidoMes).toBe(4500) // o repasse do consignado não é dinheiro seu
    expect(g.capitalEstoque).toBe(4500)
    const l = linhaDoTempoDoMes({ vendas: todas, aparelhos: [cs, csVendido], contasPagar: [], contasReceber: [], mes: { inicio: '2026-12-01', fim: '2026-12-31' } })
    expect(l.some((e) => e.tipo === 'compra')).toBe(false)
    const p = prestacaoDeContas({ vendas: todas, aparelhos: [cs, ap('e1', 'X', 3000, '2026-12-22', { status: 'em_estoque' })], contasPagar: [], contasReceber: [], semana: { inicio: '2026-12-20', fim: '2026-12-26' }, fechada: true })
    expect(p.comprados).toBe(1)
    expect(p.estoqueQtd).toBe(1)
    expect(p.consignadosQtd).toBe(1)
    expect(textoPrestacao(p)).toContain('Estoque agora: 1 aparelho (R$ 3.000,00 de custo) + 1 consignado')
  })

  it('prestação de contas com os números e o texto pronto', () => {
    const contasPagar = [
      { id: 'c1', descricao: 'Anúncio Instagram', categoria: null, valor: 100, status: 'quitada', data_pagamento: '2026-12-21' },
      { id: 'c2', descricao: 'Internet', categoria: null, valor: 50, status: 'quitada', data_pagamento: '2026-12-22' },
    ] as unknown as ContaPagar[]
    const estoque = [ap('e1', 'X', 3000, '2026-12-22', { status: 'em_estoque' })]
    const p = prestacaoDeContas({ vendas, aparelhos: [...estoque, a1, a2], contasPagar, contasReceber: [], semana: { inicio: '2026-12-20', fim: '2026-12-26' }, fechada: true })
    expect(p.entrou).toBe(3000)
    expect(p.saiu).toBe(3150)
    expect(p.lucroBruto).toBe(500)
    expect(p.resultado).toBe(350)
    expect(p.comprados).toBe(1)
    expect(p.vendidos).toBe(1)
    expect(p.diasMedios).toBe(15)
    expect(p.anuncios).toBe(100)
    expect(p.custoPorVenda).toBe(100)
    expect(p.estoqueQtd).toBe(1)
    const t = textoPrestacao(p)
    expect(t.split('\n')[0]).toBe('Prestação de contas · 20/12 a 26/12')
    expect(t).toContain('Entrou: R$ 3.000,00')
    expect(t).toContain('Resultado (lucro bruto − contas pagas): R$ 350,00')
    expect(t).toContain('Gasto com anúncio: R$ 100,00 · custo por venda R$ 100,00')
    expect(t).toContain('Estoque agora: 1 aparelho (R$ 3.000,00 de custo)')
  })
})

describe('Início não quebra com linha incompleta', () => {
  it('venda com aparelho sem custo ou sem itens', () => {
    const parcial = { id: 'x', nome: 'IPHONE X' } as unknown as Aparelho
    const v = venda('vp', '2026-12-10', 2000, 1500, parcial)
    const semItens = { id: 'vs', data_venda: '2026-12-11', status: 'concluida', comissao_vendedor_valor: 0, tradeIn: null, itens: [], pagamentos: [] } as unknown as VendaCompleta
    const todas = [v, semItens]
    const mes = { inicio: '2026-12-01', fim: '2026-12-31' }
    expect(() => itensVendidos(todas, mes)).not.toThrow()
    expect(itensVendidos(todas, mes)[0]!.consignado).toBe(false)
    expect(itensVendidos(todas, mes)[0]!.estimado).toBeNull()
    expect(() => giroDoCapital({ vendas: todas, aparelhos: [parcial, { ...parcial, id: 'y', status: 'em_estoque' } as unknown as Aparelho], hoje: '2026-12-25' })).not.toThrow()
    expect(() => linhaDoTempoDoMes({ vendas: todas, aparelhos: [{ ...parcial, data_compra: '2026-12-05' } as unknown as Aparelho], contasPagar: [], contasReceber: [], mes })).not.toThrow()
    expect(() => prestacaoDeContas({ vendas: todas, aparelhos: [parcial], contasPagar: [], contasReceber: [], semana: { inicio: '2026-12-06', fim: '2026-12-12' }, fechada: true })).not.toThrow()
    expect(() => margemRealVsEstimada(todas, mes)).not.toThrow()
    expect(() => rankingDoMes(todas, mes)).not.toThrow()
    expect(() => projecaoFechamento(todas, '2026-12-25')).not.toThrow()
    expect(() => comparacaoAteOMesmoDia(todas, '2026-12-25')).not.toThrow()
  })
})
