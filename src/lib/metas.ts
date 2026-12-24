/**
 * Meta da semana (pedido do Pedro, 23/12/2026): se ele não definiu uma meta semanal,
 * o app calcula sozinho a partir da meta do mês, proporcional aos 7 dias:
 * meta do mês ÷ dias do mês atual × 7, arredondada para baixo no centavo.
 * Uma meta semanal digitada em Ajustes sempre vale mais que a calculada.
 */
export interface MetaSemana {
  valor: number
  calculada: boolean
}

export function diasNoMes(hoje: Date): number {
  return new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0).getDate()
}

export function metaSemanalEfetiva(metaSemanal: number, metaMensal: number, hoje: Date = new Date()): MetaSemana {
  const semanal = Number(metaSemanal) || 0
  if (semanal > 0) return { valor: semanal, calculada: false }
  const mensal = Number(metaMensal) || 0
  if (mensal <= 0) return { valor: 0, calculada: false }
  const centavos = Math.floor((Math.round(mensal * 100) * 7) / diasNoMes(hoje))
  return { valor: centavos / 100, calculada: true }
}
