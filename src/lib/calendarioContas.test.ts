import { describe, expect, it } from 'vitest'
import { calendarioDoMes, mesVizinho, resumoDoMes, situacaoDaConta } from './calendarioContas'

const conta = (id: string, data_vencimento: string, status: 'pendente' | 'quitada' | 'cancelada') => ({ id, data_vencimento, status })

describe('calendário de contas', () => {
  const hoje = '2026-12-25'
  const contas = [
    conta('a', '2026-12-07', 'quitada'),
    conta('b', '2026-12-09', 'pendente'),
    conta('c', '2026-12-28', 'pendente'),
    conta('d', '2026-12-09', 'quitada'),
    conta('e', '2026-12-15', 'cancelada'),
    conta('f', '2026-11-30', 'pendente'),
  ]

  it('dezembro de 2026 começa na terça e fecha em semanas inteiras', () => {
    const cel = calendarioDoMes(contas, 2026, 12, hoje)
    expect(cel.slice(0, 2)).toEqual([null, null])
    expect(cel[2]?.dia).toBe(1)
    expect(cel.length % 7).toBe(0)
    expect(cel.filter(Boolean)).toHaveLength(31)
  })

  it('marca pago, atrasado e pendente, sem as canceladas e sem outro mês', () => {
    const cel = calendarioDoMes(contas, 2026, 12, hoje)
    const dia = (d: number) => cel.find((c) => c?.dia === d)!
    expect(dia(7).situacoes).toEqual(['pago'])
    expect(dia(9).situacoes).toEqual(['atrasado', 'pago'])
    expect(dia(28).situacoes).toEqual(['pendente'])
    expect(dia(15).situacoes).toEqual([])
    expect(dia(30).contas).toHaveLength(0)
  })

  it('resume o mês e vence hoje ainda é pendente', () => {
    expect(resumoDoMes(contas, 2026, 12, hoje)).toEqual({ pago: 2, pendente: 1, atrasado: 1 })
    expect(situacaoDaConta(conta('x', hoje, 'pendente'), hoje)).toBe('pendente')
  })

  it('anda entre os meses virando o ano', () => {
    expect(mesVizinho(2026, 12, 1)).toEqual({ ano: 2027, mes: 1 })
    expect(mesVizinho(2026, 1, -1)).toEqual({ ano: 2025, mes: 12 })
  })
})
