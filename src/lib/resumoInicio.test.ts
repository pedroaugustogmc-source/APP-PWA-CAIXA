import { describe, expect, it } from 'vitest'
import { resumoInicio } from './resumoInicio'
import { ondeEstaODinheiro, reaisCompacto } from './ondeEstaODinheiro'
import type { Acessorio, Aparelho, ContaPagar, ContaReceber, VendaCompleta } from '../types/domain'

function venda(id: string, data: string, preco: number, custo: number, status = 'concluida'): VendaCompleta {
  return {
    id, user_id: 'u', loja_id: 'l', vendedor_user_id: 'u', cliente_id: null, cliente_nome: null, cliente_contato: null,
    status, comissao_vendedor_pct: null, comissao_vendedor_valor: 0, observacoes: null, data_venda: data, created_at: '', updated_at: '',
    itens: [{ id: `i${id}`, venda_id: id, user_id: 'u', loja_id: 'l', aparelho_id: `a${id}`, acessorio_id: null, quantidade: 1, preco_unitario: preco, custo_unitario_snapshot: custo, created_at: '' }],
    pagamentos: [{ id: `p${id}`, venda_id: id, user_id: 'u', loja_id: 'l', forma: 'pix', valor: preco, parcelas: 1, taxa_pct: 0, taxa_valor: 0, created_at: '' }],
    tradeIn: null,
  } as unknown as VendaCompleta
}
const fixa = (serie: string, valor: number, venc: string) =>
  ({ id: `${serie}${venc}`, recorrente: true, serie_id: serie, status: 'pendente', valor, data_vencimento: venc }) as unknown as ContaPagar

// As vendas reais de dezembro (03/12 +280, 04/12 −8,50, 10/12 +79,25) e uma de novembro (+122).
const vendas = [venda('a', '2026-12-03', 2780, 2500), venda('b', '2026-12-04', 491.5, 500), venda('c', '2026-12-10', 2079.25, 2000), venda('n', '2026-11-25', 2122, 2000), venda('x', '2026-12-12', 3000, 1000, 'cancelada')]

describe('grade do Início', () => {
  it('lucro do mês com o retorno sobre o custo do que foi vendido', () => {
    const r = resumoInicio({ vendas, contasPagar: [], caixa: null, hoje: '2026-12-25' })
    expect(r.lucroMes).toBeCloseTo(350.75, 2)
    expect(r.vendasMes).toBe(3)
    // 350,75 ÷ 5.000 = 7,0%
    expect(r.retornoMes).toBe(7)
  })
  it('semana sem venda dá zero, desde domingo 20/12', () => {
    const r = resumoInicio({ vendas, contasPagar: [], caixa: null, hoje: '2026-12-25' })
    expect(r.lucroSemana).toBe(0)
    expect(r.vendasSemana).toBe(0)
    expect(r.inicioSemana).toBe('2026-12-20')
  })
  it('retorno no ano junta novembro e dezembro', () => {
    const r = resumoInicio({ vendas, contasPagar: [], caixa: null, hoje: '2026-12-25' })
    expect(r.lucroAno).toBeCloseTo(472.75, 2)
    expect(r.vendasAno).toBe(4)
    // 472,75 ÷ 7.000 = 6,75% → 6,8
    expect(r.retornoAno).toBe(6.8)
  })
  it('fôlego do caixa pelas contas fixas (a última de cada série)', () => {
    const contas = [fixa('s1', 500, '2026-12-10'), fixa('s1', 500, '2027-01-10'), fixa('s2', 1500, '2027-01-05')]
    const r = resumoInicio({ vendas, contasPagar: contas, caixa: 6000, hoje: '2026-12-25' })
    expect(r.fixasPorMes).toBe(2000)
    expect(r.folegoMeses).toBe(3)
    expect(resumoInicio({ vendas, contasPagar: contas, caixa: null }).folegoMeses).toBeNull()
    expect(resumoInicio({ vendas, contasPagar: [], caixa: 6000 }).folegoMeses).toBeNull()
    expect(resumoInicio({ vendas, contasPagar: contas, caixa: -200 }).folegoMeses).toBe(0)
  })
  it('sem venda nenhuma', () => {
    const r = resumoInicio({ vendas: [], contasPagar: [], caixa: null, hoje: '2026-12-25' })
    expect(r.retornoMes).toBeNull()
    expect(r.retornoAno).toBeNull()
  })
})

describe('onde está o seu dinheiro', () => {
  const aparelhos = [
    { status: 'em_estoque', custo_compra: 6990, custos_extras: [] },
    { status: 'reservado', custo_compra: 2800, custos_extras: [{ descricao: 'película', valor: 100 }] },
    { status: 'vendido', custo_compra: 9999, custos_extras: [] },
  ] as unknown as Aparelho[]
  const receber = [{ status: 'pendente', valor: 700 }, { status: 'quitada', valor: 999 }] as unknown as ContaReceber[]
  const pagar = [{ status: 'pendente', valor: 450 }, { status: 'quitada', valor: 80 }] as unknown as ContaPagar[]

  it('divide caixa, aparelhos e a receber e fecha em 100%', () => {
    const r = ondeEstaODinheiro({ caixa: 6000, aparelhos, acessorios: [] as Acessorio[], contasReceber: receber, contasPagar: pagar })
    expect(r.total).toBe(16590)
    expect(r.fatias.map((f) => [f.chave, f.pct])).toEqual([['aparelhos', 59.6], ['caixa', 36.2], ['receber', 4.2]])
    expect(r.fatias.reduce((t, f) => t + f.pct, 0)).toBeCloseTo(100, 5)
    expect(r.aPagar).toBe(450)
    expect(r.semCaixa).toBe(false)
  })
  it('caixa negativo fica fora da rosca e é avisado', () => {
    const r = ondeEstaODinheiro({ caixa: -300, aparelhos, acessorios: [], contasReceber: [], contasPagar: [] })
    expect(r.fatias.map((f) => f.chave)).toEqual(['aparelhos'])
    expect(r.caixaNegativo).toBe(-300)
  })
  it('valor compacto', () => {
    expect(reaisCompacto(16590)).toBe('R$ 16,6 mil')
    expect(reaisCompacto(450)).toBe('R$ 450,00')
  })
})
