import { custoVendido, kpiLucro, periodoMesAtual, periodoSemanaAtual, vendasNoPeriodo } from './dashboard'
import { totalFixasPorMes } from './resumoFinanceiro'
import { todayISO } from './calculations'
import type { ContaPagar, VendaCompleta } from '../types/domain'

// A grade do Início (pedido do Pedro, 25/12/2026, adaptada do modelo "Lucro do mês · Lucro da semana ·
// Rentabilidade no ano · Reserva"): os mesmos cálculos do Início, com o retorno sobre o custo do que foi
// vendido e quantos meses o caixa aguenta as contas fixas.

export const META_FOLEGO_MESES = 3

export interface ResumoInicio {
  lucroMes: number
  vendasMes: number
  /** Lucro ÷ custo do que foi vendido no mês, em %. null sem venda. */
  retornoMes: number | null
  lucroSemana: number
  vendasSemana: number
  inicioSemana: string
  lucroAno: number
  vendasAno: number
  retornoAno: number | null
  /** Meses que o caixa paga as contas fixas. null sem caixa informado ou sem conta fixa. */
  folegoMeses: number | null
  fixasPorMes: number
}

const pct = (lucro: number, custo: number) => (custo > 0 ? Math.round((lucro / custo) * 1000) / 10 : null)

export function resumoInicio(e: { vendas: VendaCompleta[]; contasPagar: ContaPagar[]; caixa: number | null; hoje?: string }): ResumoInicio {
  const hoje = e.hoje ?? todayISO()
  const mes = periodoMesAtual(hoje)
  const semana = periodoSemanaAtual(hoje)
  const ano = { inicio: `${hoje.slice(0, 4)}-01-01`, fim: `${hoje.slice(0, 4)}-12-31` }
  const lucroMes = kpiLucro(e.vendas, mes).toNumber()
  const lucroAno = kpiLucro(e.vendas, ano).toNumber()
  const fixas = totalFixasPorMes(e.contasPagar).total.toNumber()
  return {
    lucroMes,
    vendasMes: vendasNoPeriodo(e.vendas, mes).length,
    retornoMes: pct(lucroMes, custoVendido(e.vendas, mes)),
    lucroSemana: kpiLucro(e.vendas, semana).toNumber(),
    vendasSemana: vendasNoPeriodo(e.vendas, semana).length,
    inicioSemana: semana.inicio,
    lucroAno,
    vendasAno: vendasNoPeriodo(e.vendas, ano).length,
    retornoAno: pct(lucroAno, custoVendido(e.vendas, ano)),
    folegoMeses: e.caixa !== null && fixas > 0 ? Math.round((Math.max(0, e.caixa) / fixas) * 10) / 10 : null,
    fixasPorMes: fixas,
  }
}
