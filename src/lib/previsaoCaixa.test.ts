import { describe, expect, it } from 'vitest'
import { giroDasVendas, mesSeguinte, previsaoCaixa, somarDias, type EntradaPrevisao } from './previsaoCaixa'

const conta = (id: string, descricao: string, valor: number, data_vencimento: string, extra: Record<string, unknown> = {}) => ({ id, descricao, valor, data_vencimento, status: 'pendente', ...extra })

function entrada(extra: Partial<EntradaPrevisao> = {}): EntradaPrevisao {
  return {
    hoje: '2026-12-25',
    saldoHoje: 5000,
    contasPagar: [
      conta('p1', 'Aluguel atrasado', 800, '2026-12-20'),
      conta('p2', 'Luz', 200, '2027-01-05'),
      conta('p3', 'Aluguel da sala', 800, '2026-12-10', { status: 'quitada', recorrente: true, serie_id: 's2' }),
      conta('p4', 'Conta paga', 999, '2026-12-28', { status: 'quitada' }),
      conta('p5', 'Longe demais', 50, '2027-02-20'),
    ],
    contasReceber: [conta('r1', 'Parcela Carlos', 400, '2026-12-28'), conta('r2', 'Parcela atrasada', 300, '2026-12-01')],
    repasses: [{ codigo: 'CS-0001', dono: 'José', valor: 1700, ate: '2026-12-26' }],
    estoque: [
      { id: 'e1', nome: 'IPHONE 13 AZUL', status: 'em_estoque', data_compra: '2026-12-20', custo: 1830, preco: 2390 },
      { id: 'e2', nome: 'IPHONE 14', status: 'em_estoque', data_compra: '2026-11-01', custo: 2400, preco: 2800 },
      { id: 'e3', nome: 'IPHONE 12 SEM PREÇO', status: 'em_estoque', data_compra: '2026-12-22', custo: 1200, preco: null },
      { id: 'e4', nome: 'CONSIGNADO', status: 'em_estoque', data_compra: '2026-12-22', custo: 0, preco: 2500 },
      { id: 'e5', nome: 'IPHONE 15 RESERVADO', status: 'reservado', data_compra: '2026-12-23', custo: 2600, preco: 3000 },
      { id: 'e6', nome: 'VENDIDO', status: 'vendido', data_compra: '2026-12-01', custo: 1000, preco: 1500 },
    ],
    vendas: [],
    reserva: 500,
    ...extra,
  }
}

describe('datas', () => {
  it('mês seguinte igual ao banco (31/01 vira o último dia de fevereiro)', () => {
    expect(mesSeguinte('2026-12-15')).toBe('2027-01-15')
    expect(mesSeguinte('2027-01-31')).toBe('2027-02-28')
    expect(mesSeguinte('2028-01-31')).toBe('2028-02-29')
    expect(somarDias('2026-12-25', 30)).toBe('2027-01-24')
  })
})

describe('giro das vendas', () => {
  const venda = (data_venda: string, data_compra: string, extra: Record<string, unknown> = {}, custo = 1800) => ({
    data_venda,
    ...extra,
    itens: [{ aparelho_id: 'a', aparelho: { data_compra, custo_compra: custo, condicao: 'seminovo' } }],
  })
  it('mediana dos seus últimos 180 dias, sem cancelada nem consignado', () => {
    const vendas = [
      venda('2026-12-10', '2026-11-30'),
      venda('2026-12-15', '2026-11-25'),
      venda('2026-12-20', '2026-11-20'),
      venda('2026-12-21', '2026-09-01', { status: 'cancelada' }),
      venda('2026-12-22', '2026-10-01', {}, 0),
      venda('2026-01-10', '2025-10-01'),
    ]
    expect(giroDasVendas(vendas, '2026-12-25')).toEqual({ dias: 20, fonte: 'suas vendas' })
    expect(giroDasVendas(vendas.slice(0, 2), '2026-12-25')).toEqual({ dias: 21, fonte: 'padrão, até você ter 3 vendas' })
  })
})

describe('previsão de caixa', () => {
  const p = previsaoCaixa(entrada())

  it('sem vender nada: contas, fixas futuras e repasse, dia a dia', () => {
    expect(p.ate).toBe('2027-01-24')
    expect(p.semVender).toHaveLength(31)
    const saldo = (d: string) => p.semVender.find((x) => x.dia === d)!.saldo
    expect(saldo('2026-12-25')).toBe(4200) // aluguel atrasado sai hoje
    expect(saldo('2026-12-26')).toBe(2500) // repasse ao José
    expect(saldo('2026-12-28')).toBe(2900) // parcela do Carlos
    expect(saldo('2027-01-05')).toBe(2700) // luz
    expect(saldo('2027-01-10')).toBe(1900) // aluguel fixo do mês que vem (o banco ainda não criou)
    expect(p.fimSemVender).toBe(1900)
    expect(p.menorSemVender).toEqual({ dia: '2027-01-10', saldo: 1900 })
  })

  it('o que fica de fora: conta paga, conta depois de 30 dias, recebimento atrasado', () => {
    expect(p.movimentos.some((m) => /Conta paga|Longe demais|atrasada/.test(m.descricao))).toBe(false)
    expect(p.receberAtrasado).toEqual({ quantidade: 1, total: 300 })
    expect(p.movimentos.find((m) => m.descricao === 'Aluguel atrasado')).toMatchObject({ dia: '2026-12-25', atrasado: true, tipo: 'pagar' })
    expect(p.movimentos.find((m) => m.tipo === 'fixa_pagar')).toMatchObject({ dia: '2027-01-10', valor: -800, descricao: 'Aluguel da sala' })
  })

  it('pode gastar: o menor saldo sem vender, menos a reserva de garantia', () => {
    expect(p.reserva).toBe(500)
    expect(p.podeGastar).toBe(1400)
    expect(previsaoCaixa(entrada({ reserva: 0 })).podeGastar).toBe(1900)
    expect(previsaoCaixa(entrada({ saldoHoje: 1000 })).podeGastar).toBe(0) // fica negativo: não dá para gastar nada
  })

  it('vendendo no seu ritmo: cada aparelho no dia do giro, já sem a taxa', () => {
    const vendas = p.movimentos.filter((m) => m.tipo === 'venda')
    expect(vendas.map((v) => [v.dia, v.valor, v.descricao])).toEqual([
      ['2026-12-26', 2910, 'Venda provável: IPHONE 15 RESERVADO'],
      ['2027-01-01', 2716, 'Venda provável: IPHONE 14'],
      ['2027-01-10', 2318.3, 'Venda provável: IPHONE 13 AZUL'],
    ])
    expect(p.vendasPrevistas).toEqual({ quantidade: 3, total: 7944.3 })
    expect(p.semPreco).toBe(1)
    expect(p.fimVendendo).toBe(9844.3)
    expect(p.menorVendendo).toEqual({ dia: '2026-12-25', saldo: 4200 })
    expect(p.giroDias).toBe(21)
    expect(p.giroFonte).toBe('padrão, até você ter 3 vendas')
  })

  it('caixa que fica negativo aparece no menor ponto', () => {
    const q = previsaoCaixa(entrada({ saldoHoje: 1000 }))
    expect(q.menorSemVender).toEqual({ dia: '2027-01-10', saldo: -2100 })
  })

  it('repasse que vence depois dos 30 dias não entra', () => {
    const q = previsaoCaixa(entrada({ repasses: [{ codigo: 'CS-0002', dono: 'Ana', valor: 900, ate: '2027-03-01' }] }))
    expect(q.movimentos.some((m) => m.tipo === 'repasse')).toBe(false)
  })
})
