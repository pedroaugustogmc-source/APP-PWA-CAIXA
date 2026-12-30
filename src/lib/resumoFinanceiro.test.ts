import { describe, expect, it } from 'vitest'
import { caixaAtual, caixaNoComecoDoDia, diaPrimeiro, dinheiroParado, divisaoDoLucro, mesVizinho, nomeDoMes, reservaGarantia, resumoDoMes, totalFixasPorMes, type EntradaFinanceiro } from './resumoFinanceiro'
import Decimal from 'decimal.js'
import type { Aparelho, ContaPagar, VendaCompleta } from '../types/domain'

const periodo = { inicio: '2026-12-01', fim: '2026-12-31' }

function venda(id: string, data: string, preco: number, custo: number, taxa = 0, aparelho = true): VendaCompleta {
  return {
    id, user_id: 'u', loja_id: 'l', vendedor_user_id: 'u', cliente_id: null, cliente_nome: null, cliente_contato: null,
    status: 'concluida', comissao_vendedor_pct: null, comissao_vendedor_valor: 0, observacoes: null, data_venda: data,
    created_at: '', updated_at: '',
    itens: [{ id: `i${id}`, venda_id: id, user_id: 'u', loja_id: 'l', aparelho_id: aparelho ? `a${id}` : null, acessorio_id: aparelho ? null : 'x', quantidade: 1, preco_unitario: preco, custo_unitario_snapshot: custo, created_at: '' }],
    pagamentos: [{ id: `p${id}`, venda_id: id, user_id: 'u', loja_id: 'l', forma: 'pix', valor: preco, parcelas: 1, taxa_pct: taxa, taxa_valor: preco * taxa, created_at: '' }],
    tradeIn: null,
  } as unknown as VendaCompleta
}

function conta(id: string, valor: number, pago: string | null, categoria: string | null = null, extra: Partial<ContaPagar> = {}): ContaPagar {
  return {
    id, user_id: 'u', loja_id: 'l', fornecedor_id: null, descricao: id, categoria, valor, data_vencimento: pago ?? '2026-12-20',
    data_pagamento: pago, status: pago ? 'quitada' : 'pendente', recorrente: false, observacoes: null, created_at: '', updated_at: '', ...extra,
  }
}

function aparelho(id: string, custo: number, compra: string, status: Aparelho['status'] = 'em_estoque'): Aparelho {
  return { id, nome: `IPHONE ${id}`, modelo: '', custo_compra: custo, custos_extras: [], data_compra: compra, status } as unknown as Aparelho
}

const base: EntradaFinanceiro = {
  vendas: [venda('1', '2026-12-05', 3000, 2400), venda('2', '2026-12-10', 2800, 2300), venda('3', '2026-11-10', 2000, 1500)],
  contasPagar: [conta('Aluguel', 400, '2026-12-05'), conta('Conserto', 150, '2026-12-12', 'Garantia'), conta('Futura', 90, null)],
  contasReceber: [],
  aparelhos: [aparelho('13', 2000, '2026-12-01'), aparelho('14', 2500, '2026-12-20'), aparelho('v', 1000, '2026-11-01', 'vendido')],
  retiradas: [{ id: 'r1', user_id: 'u', loja_id: 'l', valor: 300, data: '2026-12-15', descricao: null, created_at: '' }],
  config: { meta_mensal_lucro: 2000 },
}

describe('resumo do mês', () => {
  it('lucro líquido = lucro das vendas − despesas pagas no mês (retirada não entra)', () => {
    const r = resumoDoMes(base, periodo)
    expect(r.lucroVendas.toNumber()).toBe(1100)
    expect(r.despesas.toNumber()).toBe(550)
    expect(r.lucroLiquido.toNumber()).toBe(550)
    expect(r.pctMeta).toBe(28)
    expect(r.qtdVendas).toBe(2)
    expect(r.aparelhosVendidos).toBe(2)
  })
  it('saldo do mês desconta compras, contas pagas e retiradas', () => {
    const r = resumoDoMes(base, periodo)
    expect(r.entradas.total.toNumber()).toBe(5800)
    expect(r.saidas.compras.toNumber()).toBe(4500)
    expect(r.saidas.contasPagas.toNumber()).toBe(550)
    expect(r.retiradas.toNumber()).toBe(300)
    expect(r.saldoMes.toNumber()).toBe(5800 - 4500 - 550 - 300)
  })
  it('sem meta, não mostra porcentagem', () => {
    expect(resumoDoMes({ ...base, config: {} }, periodo).pctMeta).toBeNull()
  })
})

describe('caixa', () => {
  it('sem caixa inicial, não inventa saldo', () => {
    expect(caixaAtual(base, '2026-12-24')).toBeNull()
  })
  it('caixa inicial + entradas − saídas − retiradas', () => {
    const c = caixaAtual({ ...base, config: { caixa_inicial: 15000, caixa_inicial_data: '2026-12-01' } }, '2026-12-24')!
    expect(c.saldo.toNumber()).toBe(15000 + 5800 - 4500 - 550 - 300)
  })
})

describe('caixa a partir do dia 1º', () => {
  const comCaixa = { ...base, config: { caixa_inicial: 10000, caixa_inicial_data: '2026-11-01' } }
  it('diaPrimeiro leva qualquer data para o dia 1º do mês', () => {
    expect(diaPrimeiro('2026-12-24')).toBe('2026-12-01')
    expect(diaPrimeiro('2027-01-01')).toBe('2027-01-01')
  })
  it('no próprio dia informado, o saldo é o informado', () => {
    expect(caixaNoComecoDoDia(comCaixa, '2026-11-01')!.toNumber()).toBe(10000)
  })
  it('no dia 1º do mês seguinte, soma tudo o que entrou e saiu no mês anterior', () => {
    const dia1 = caixaNoComecoDoDia(comCaixa, '2026-12-01')!
    expect(dia1.toNumber()).toBe(caixaAtual(comCaixa, '2026-11-30')!.saldo.toNumber())
    expect(dia1.toNumber()).not.toBe(10000)
  })
  it('antes do saldo informado, não inventa número', () => {
    expect(caixaNoComecoDoDia(comCaixa, '2026-10-01')).toBeNull()
    expect(caixaNoComecoDoDia(base, '2026-12-01')).toBeNull()
  })
})

describe('divisão do lucro', () => {
  it('sem porcentagens, não divide', () => {
    expect(divisaoDoLucro(new Decimal(1000), {})).toBeNull()
  })
  it('divide e a soma bate com o lucro', () => {
    const d = divisaoDoLucro(new Decimal(1000.01), { divisao_reinvestir_pct: 50, divisao_bezerros_pct: 30, divisao_pessoal_pct: 20 })!
    // bezerros saiu (30/12/2026): a % antiga volta para reinvestir
    expect(d.pcts).toEqual({ reinvestir: 80, pessoal: 20 })
    expect(d.reinvestir.plus(d.pessoal).toNumber()).toBe(1000.01)
    expect(d.fechaEm100).toBe(true)
  })
  it('prejuízo: nada para dividir', () => {
    const d = divisaoDoLucro(new Decimal(-200), { divisao_reinvestir_pct: 50, divisao_bezerros_pct: 30, divisao_pessoal_pct: 20 })!
    expect(d.semLucro).toBe(true)
    expect(d.reinvestir.toNumber()).toBe(0)
  })
  it('avisa quando não soma 100', () => {
    expect(divisaoDoLucro(new Decimal(100), { divisao_reinvestir_pct: 50, divisao_bezerros_pct: 30, divisao_pessoal_pct: 10 })!.fechaEm100).toBe(false)
  })
})

describe('reserva de garantia', () => {
  it('sem valor por aparelho, desligada', () => {
    expect(reservaGarantia(base, periodo, '2026-12-24')).toBeNull()
  })
  it('valor por aparelho vendido menos o que foi pago de garantia', () => {
    const r = reservaGarantia({ ...base, config: { reserva_garantia_por_aparelho: 100, reserva_garantia_desde: '2026-12-01' } }, periodo, '2026-12-24')!
    expect(r.aparelhosVendidos).toBe(2)
    expect(r.acumulado.toNumber()).toBe(200)
    expect(r.usado.toNumber()).toBe(150)
    expect(r.saldo.toNumber()).toBe(50)
    expect(r.separarNoMes.toNumber()).toBe(200)
  })
})

describe('dinheiro parado', () => {
  it('soma o estoque, ordena pelo mais antigo e alerta acima de 30% do capital', () => {
    const caixa = caixaAtual({ ...base, config: { caixa_inicial: 1000, caixa_inicial_data: '2026-12-01' } }, '2026-12-24')
    const d = dinheiroParado(base.aparelhos, caixa, '2026-12-24')
    expect(d.total.toNumber()).toBe(4500)
    expect(d.quantidade).toBe(2)
    expect(d.itens[0]!.nome).toBe('IPHONE 13')
    expect(d.itens[0]!.dias).toBe(23)
    expect(d.acimaDe30.length).toBeGreaterThan(0)
  })
  it('sem caixa, não calcula porcentagem', () => {
    expect(dinheiroParado(base.aparelhos, null, '2026-12-24').acimaDe30).toEqual([])
  })
})

describe('contas fixas e meses', () => {
  it('soma só a última conta de cada série ativa', () => {
    const contas = [
      conta('a', 100, null, null, { recorrente: true, serie_id: 's1', data_vencimento: '2026-12-05' }),
      conta('b', 120, null, null, { recorrente: true, serie_id: 's1', data_vencimento: '2027-01-05' }),
      conta('c', 80, null, null, { recorrente: true, serie_id: 's2', data_vencimento: '2026-12-10', status: 'cancelada' }),
      conta('d', 50, null),
    ]
    const t = totalFixasPorMes(contas)
    expect(t.quantidade).toBe(1)
    expect(t.total.toNumber()).toBe(120)
  })
  it('nome e navegação de mês', () => {
    expect(nomeDoMes(periodo)).toBe('dezembro de 2026')
    expect(mesVizinho('2026-12-01', 1)).toBe('2027-01-01')
    expect(mesVizinho('2026-01-01', -1)).toBe('2025-12-01')
  })
})

describe('consignação no financeiro', () => {
  // Aparelho de terceiro: entra com custo zero; vende por 1.850; o banco grava 1.650 (repasse) como custo da venda.
  const comConsignado: EntradaFinanceiro = {
    ...base,
    vendas: [...base.vendas, venda('c', '2026-12-18', 1850, 1650)],
    aparelhos: [...base.aparelhos, aparelho('cons', 0, '2026-12-02', 'vendido'), aparelho('cons2', 0, '2026-12-03')],
    repasses: [{ valor: 1650, data: '2026-12-19' }],
    config: { ...base.config, caixa_inicial: 10000, caixa_inicial_data: '2026-12-01' },
  }
  it('lucro do mês sobe só a comissão (200) e o repasse não vira despesa', () => {
    const r = resumoDoMes(comConsignado, periodo)
    expect(r.lucroVendas.toNumber()).toBe(1100 + 200)
    expect(r.despesas.toNumber()).toBe(550)
  })
  it('caixa: a venda entra inteira e o repasse ao dono sai (sobra a comissão)', () => {
    const r = resumoDoMes(comConsignado, periodo)
    expect(r.saidas.repasses.toNumber()).toBe(1650)
    expect(r.saidas.compras.toNumber()).toBe(4500)
    expect(r.saldoMes.toNumber()).toBe(5800 + 1850 - 4500 - 550 - 1650 - 300)
    const c = caixaAtual(comConsignado, '2026-12-31')!
    expect(c.saldo.toNumber()).toBe(10000 + 5800 + 1850 - 4500 - 550 - 1650 - 300)
    // até o dia 19: o aparelho de R$ 2.500 só foi comprado no dia 20
    expect(caixaNoComecoDoDia(comConsignado, '2026-12-20')!.toNumber()).toBe(10000 + 5800 + 1850 - 2000 - 550 - 1650 - 300)
  })
  it('repasse de outro mês não entra neste', () => {
    const r = resumoDoMes({ ...comConsignado, repasses: [{ valor: 1650, data: '2027-01-02' }] }, periodo)
    expect(r.saidas.repasses.toNumber()).toBe(0)
  })
  it('aparelho consignado (custo zero) não conta como dinheiro parado', () => {
    const d = dinheiroParado(comConsignado.aparelhos, null, '2026-12-24')
    expect(d.itens.map((i) => i.id)).toEqual(['13', '14'])
    expect(d.total.toNumber()).toBe(4500)
  })
})

import { pctSalarioPorFaixa } from './resumoFinanceiro'
describe('salário sugerido (30/12/2026)', () => {
  it('faixas: 20% até R$ 2.000, 30% até R$ 5.000, 40% acima', () => {
    expect(pctSalarioPorFaixa(-100)).toBe(20)
    expect(pctSalarioPorFaixa(2000)).toBe(20)
    expect(pctSalarioPorFaixa(2000.01)).toBe(30)
    expect(pctSalarioPorFaixa(5000)).toBe(30)
    expect(pctSalarioPorFaixa(8000)).toBe(40)
  })
})
