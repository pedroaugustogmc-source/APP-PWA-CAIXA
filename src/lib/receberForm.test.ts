import { describe, expect, it } from 'vitest'
import { descricaoParcela, dividirParcelas, gerarParcelas, resumoEntrada, semSufixoParcela, somarMeses } from './receberForm'

const limpo = (s: string) => s.replace(/\u00a0/g, ' ')

describe('A receber: contas do formulário', () => {
  it('soma meses mantendo o dia e caindo no último dia do mês curto', () => {
    expect(somarMeses('2026-12-30', 2)).toBe('2027-02-28')
    expect(somarMeses('2027-01-31', 1)).toBe('2027-02-28')
    expect(somarMeses('2027-01-31', 2)).toBe('2027-03-31')
    expect(somarMeses('2028-01-31', 1)).toBe('2028-02-29')
    expect(somarMeses('2026-11-15', 14)).toBe('2028-01-15')
  })
  it('divide o total em parcelas com os centavos na última', () => {
    expect(dividirParcelas(1000, 3)).toEqual([333.33, 333.33, 333.34])
    expect(dividirParcelas(2400, 6)).toEqual([400, 400, 400, 400, 400, 400])
    expect(dividirParcelas(1000, 3).reduce((t, v) => t + v, 0)).toBeCloseTo(1000, 2)
  })
  it('gera as parcelas pelo total ou pelo valor de cada uma', () => {
    expect(gerarParcelas('2026-12-30', 3, 1000, true)).toEqual([
      { parcela: 1, data: '2026-12-30', valor: 333.33 },
      { parcela: 2, data: '2027-01-30', valor: 333.33 },
      { parcela: 3, data: '2027-02-28', valor: 333.34 },
    ])
    expect(gerarParcelas('2026-12-10', 2, 400, false).map((p) => p.valor)).toEqual([400, 400])
  })
  it('descrição da parcela e o caminho de volta', () => {
    expect(descricaoParcela('iPhone 13', 2, 6)).toBe('iPhone 13 · parcela 2 de 6')
    expect(descricaoParcela('', 2, 6)).toBe('Parcela 2 de 6')
    expect(semSufixoParcela('iPhone 13 · parcela 2 de 6')).toBe('iPhone 13')
    expect(semSufixoParcela('Parcela 2 de 6')).toBe('')
    expect(semSufixoParcela('Aluguel')).toBe('Aluguel')
  })
  it('resumo da mensal como no modelo', () => {
    const r = resumoEntrada({ tipo: 'mensal', primeira: '2026-12-30', valor: 0, variavel: false, parcelas: 2, valorEhTotal: false })
    expect(r.titulo).toBe('Todo dia 30')
    expect(r.texto).toBe('Começa em 30/12/2026 e repete sem data final. Digite o valor para ver quanto dá no ano. Em mês mais curto, entra no último dia.')
    expect(limpo(resumoEntrada({ tipo: 'mensal', primeira: '2026-12-10', valor: 300, variavel: false, parcelas: 2, valorEhTotal: false }).texto)).toBe('Começa em 10/12/2026 e repete sem data final. Dá R$ 3.600,00 em 12 meses.')
    expect(resumoEntrada({ tipo: 'mensal', primeira: '2026-12-10', valor: 300, variavel: true, parcelas: 2, valorEhTotal: false }).texto).toContain('O valor muda')
  })
  it('resumo da parcelada e da avulsa', () => {
    const p = resumoEntrada({ tipo: 'parcelada', primeira: '2026-12-30', valor: 1000, variavel: false, parcelas: 3, valorEhTotal: true })
    expect(p.titulo).toBe('3 parcelas, todo dia 30')
    expect(limpo(p.texto)).toBe('De 30/12/2026 a 28/02/2027. 3x de R$ 333,33 (a última de R$ 333,34), total de R$ 1.000,00. Em mês mais curto, entra no último dia.')
    const a = resumoEntrada({ tipo: 'avulsa', primeira: '2026-12-25', valor: 150, variavel: false, parcelas: 2, valorEhTotal: false })
    expect(a.titulo).toBe('Uma vez só, em 25/12/2026')
    expect(limpo(a.texto)).toBe('Cai numa sexta-feira. R$ 150,00 para receber. Quando receber, é só marcar como recebida.')
  })
})
