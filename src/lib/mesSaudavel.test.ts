import { describe, expect, it } from 'vitest'
import { mesSaudavel } from './mesSaudavel'
import type { EntradaFinanceiro } from './resumoFinanceiro'
import type { ContaPagar, Retirada, VendaCompleta } from '../types/domain'

const HOJE = '2026-12-30'
let n = 0
const venda = (data: string, margens: number[]) =>
  ({
    id: `v${++n}`,
    status: 'concluida',
    data_venda: data,
    comissao_vendedor_valor: 0,
    tradeIn: null,
    itens: margens.map((m, i) => ({ id: `i${n}${i}`, aparelho_id: `a${n}${i}`, acessorio_id: null, quantidade: 1, preco_unitario: 2000 + m, custo_unitario_snapshot: 2000 })),
    pagamentos: [{ valor: margens.reduce((t, m) => t + 2000 + m, 0), taxa_pct: 0 }],
  }) as unknown as VendaCompleta
const conta = (valor: number, pago: string | null, venc?: string) =>
  ({ id: `c${++n}`, descricao: 'x', categoria: null, valor, status: pago ? 'quitada' : 'pendente', data_pagamento: pago, data_vencimento: venc ?? pago ?? HOJE }) as unknown as ContaPagar

function base(extra: Partial<EntradaFinanceiro> = {}): EntradaFinanceiro {
  return {
    vendas: [venda('2026-12-03', [400]), venda('2026-12-15', [400, 400]), venda('2026-12-28', [400]), venda('2026-11-10', [300, 300]), venda('2026-10-05', [500])],
    contasPagar: [conta(610, '2026-12-10'), conta(200, null, '2026-12-31'), conta(800, null, '2027-01-05'), conta(190, '2026-11-12'), conta(400, '2026-10-20')],
    contasReceber: [],
    aparelhos: [],
    retiradas: [{ id: 'r1', valor: 100, data: '2026-12-20', descricao: null } as unknown as Retirada],
    config: { meta_mensal_lucro: 1000, reserva_garantia_por_aparelho: 50, divisao_reinvestir_pct: 50, divisao_bezerros_pct: 10, divisao_pessoal_pct: 40 } as EntradaFinanceiro['config'],
    ...extra,
  }
}

describe('mês saudável', () => {
  it('mês em andamento: gastos, meta, aparelhos, o que falta e quanto dá para tirar', () => {
    const s = mesSaudavel(base(), { ano: 2026, mes: 12 }, HOJE)
    expect(s.gastosPagos).toBe(610)
    expect(s.aPagar).toBe(200) // a de janeiro não entra
    expect(s.mediaAnterior).toBe(295) // novembro 190 e outubro 400
    expect(s.gastoDoMes).toBe(810)
    expect(s.usouMedia).toBe(false)
    expect(s.usouMeta).toBe(true)
    expect(s.lucroDesejado).toBe(1000)
    expect(s.precisaLucrar).toBe(1810)
    expect(s.fonteMargem).toBe('vendas')
    expect(s.margemMedia).toBe(385.71) // 2.700 ÷ 7 aparelhos em 90 dias
    expect(s.reservaPorAparelho).toBe(50)
    expect(s.lucroPorAparelho).toBe(335.71)
    expect(s.aparelhosParaMeta).toBe(6)
    expect(s.aparelhosEmpate).toBe(3)
    expect(s.lucroFeito).toBe(1600)
    expect(s.aparelhosVendidos).toBe(4)
    expect(s.falta).toBe(210)
    expect(s.faltaAparelhos).toBe(1)
    expect(s.situacao).toBe('contas_pagas')
    expect(s.diasRestantes).toBe(2)
    expect(s.projecao).toBe(1653.33)
    expect(s.pesoDosGastos).toBeCloseTo(0.506, 3)
    // livre 1.600 − 810 = 790; 40% é seu = 316; já tirou 100 → 216
    expect(s.pctPessoal).toBe(40)
    expect(s.retiradasDoMes).toBe(100)
    expect(s.podeTirar).toBe(216)
    expect(s.caixa).toBeNull()
  })

  it('passou da meta: saudável, nada falta', () => {
    const s = mesSaudavel(base({ config: { meta_mensal_lucro: 500 } as EntradaFinanceiro['config'] }), { ano: 2026, mes: 12 }, HOJE)
    expect(s.precisaLucrar).toBe(1310)
    expect(s.situacao).toBe('saudavel')
    expect(s.falta).toBe(0)
    expect(s.faltaAparelhos).toBe(0)
    expect(s.pctPessoal).toBeNull()
    expect(s.podeTirar).toBe(690) // sem divisão: todo o lucro livre (1.600 − 810) menos os 100 já tirados
  })

  it('sem meta: o lucro saudável é pelo menos igual aos gastos (gastos até metade do lucro das vendas)', () => {
    const s = mesSaudavel(base({ config: {} as EntradaFinanceiro['config'] }), { ano: 2026, mes: 12 }, HOJE)
    expect(s.usouMeta).toBe(false)
    expect(s.lucroDesejado).toBe(810)
    expect(s.precisaLucrar).toBe(1620)
    expect(s.lucroPorAparelho).toBe(385.71) // sem reserva de garantia
    expect(s.aparelhosParaMeta).toBe(5)
  })

  it('pouco lançado no mês: usa a média dos 3 meses anteriores para não ser pego de surpresa', () => {
    const e = base({ contasPagar: [conta(50, '2026-12-02'), conta(190, '2026-11-12'), conta(400, '2026-10-20')] })
    const s = mesSaudavel(e, { ano: 2026, mes: 12 }, HOJE)
    expect(s.gastoDoMes).toBe(295)
    expect(s.usouMedia).toBe(true)
  })

  it('mês fechado: só o que foi pago, sem projeção nem dias restantes', () => {
    const s = mesSaudavel(base(), { ano: 2026, mes: 11 }, HOJE)
    expect(s.emAndamento).toBe(false)
    expect(s.aPagar).toBe(0)
    expect(s.gastoDoMes).toBe(190)
    expect(s.lucroFeito).toBe(600)
    expect(s.diasRestantes).toBe(0)
    expect(s.projecao).toBeNull()
  })

  it('sem venda: usa o lucro mínimo dos Ajustes; sem ele, não chuta quantidade', () => {
    const e = base({ vendas: [] })
    const com = mesSaudavel(e, { ano: 2026, mes: 12 }, HOJE, 250)
    expect(com.fonteMargem).toBe('lucro_minimo')
    expect(com.lucroPorAparelho).toBe(200) // 250 − 50 de reserva
    expect(com.aparelhosParaMeta).toBe(10)
    expect(com.situacao).toBe('abaixo')
    expect(com.pesoDosGastos).toBeNull()
    expect(com.podeTirar).toBe(0)
    const sem = mesSaudavel(e, { ano: 2026, mes: 12 }, HOJE, null)
    expect(sem.fonteMargem).toBe('nenhuma')
    expect(sem.aparelhosParaMeta).toBeNull()
    expect(sem.faltaAparelhos).toBeNull()
  })

  it('caixa informado limita quanto dá para tirar', () => {
    const e = base({ config: { caixa_inicial: 0, caixa_inicial_data: '2026-12-29' } as EntradaFinanceiro['config'] })
    const s = mesSaudavel(e, { ano: 2026, mes: 12 }, HOJE)
    expect(s.caixa).not.toBeNull()
    expect(s.podeTirar).toBeLessThanOrEqual(Math.max(0, s.caixa!))
  })

  it('nos primeiros dias do mês não projeta', () => {
    expect(mesSaudavel(base(), { ano: 2027, mes: 1 }, '2027-01-02').projecao).toBeNull()
    expect(mesSaudavel(base(), { ano: 2027, mes: 1 }, '2027-01-02').diasRestantes).toBe(30)
  })
})
