import { describe, expect, it } from 'vitest'
import { diasNoMes, metaSemanalEfetiva } from './metas'

describe('meta da semana', () => {
  it('calcula pela meta do mês quando não há meta semanal', () => {
    // dezembro tem 31 dias: 500 ÷ 31 × 7 = 112,903… → 112,90
    expect(metaSemanalEfetiva(0, 500, new Date(2026, 11, 23))).toEqual({ valor: 112.9, calculada: true })
    // fevereiro de 2027 tem 28 dias: 500 ÷ 28 × 7 = 125
    expect(metaSemanalEfetiva(0, 500, new Date(2027, 1, 10))).toEqual({ valor: 125, calculada: true })
  })
  it('meta semanal digitada vale mais', () => {
    expect(metaSemanalEfetiva(200, 500, new Date(2026, 11, 23))).toEqual({ valor: 200, calculada: false })
  })
  it('sem meta nenhuma fica zero', () => {
    expect(metaSemanalEfetiva(0, 0)).toEqual({ valor: 0, calculada: false })
  })
  it('dias do mês', () => {
    expect(diasNoMes(new Date(2026, 11, 1))).toBe(31)
    expect(diasNoMes(new Date(2028, 1, 1))).toBe(29)
  })
})
