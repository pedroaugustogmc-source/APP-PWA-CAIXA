import { isContaAtrasada } from './financeiro'
import type { StatusConta } from '../types/domain'

// Calendário da aba A pagar (pedido do Pedro, 25/12/2026): cada dia do mês mostra se tem conta paga,
// pendente ou atrasada. Contas canceladas não entram.

export type SituacaoDia = 'pago' | 'pendente' | 'atrasado'

interface ContaDoCalendario {
  id: string
  status: StatusConta
  data_vencimento: string
}

export interface DiaDoCalendario<T> {
  dia: number
  iso: string
  contas: T[]
  /** Na ordem: atrasado, pendente, pago (só as que existem no dia). */
  situacoes: SituacaoDia[]
}

export function situacaoDaConta(c: { status: StatusConta; data_vencimento: string }, hoje: string): SituacaoDia | null {
  if (c.status === 'cancelada') return null
  if (c.status === 'quitada') return 'pago'
  return isContaAtrasada(c, hoje) ? 'atrasado' : 'pendente'
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Células do mês começando no domingo; null nas casas vazias antes do dia 1 e depois do último dia. */
export function calendarioDoMes<T extends ContaDoCalendario>(contas: T[], ano: number, mes: number, hoje: string): (DiaDoCalendario<T> | null)[] {
  const primeiro = new Date(ano, mes - 1, 1).getDay()
  const ultimo = new Date(ano, mes, 0).getDate()
  const prefixo = `${ano}-${pad(mes)}-`
  const porDia = new Map<number, T[]>()
  for (const c of contas) {
    if (c.status === 'cancelada' || !c.data_vencimento.startsWith(prefixo)) continue
    const d = Number(c.data_vencimento.slice(8, 10))
    porDia.set(d, [...(porDia.get(d) ?? []), c])
  }
  const celulas: (DiaDoCalendario<T> | null)[] = Array.from({ length: primeiro }, () => null)
  for (let dia = 1; dia <= ultimo; dia++) {
    const doDia = porDia.get(dia) ?? []
    const tem = new Set(doDia.map((c) => situacaoDaConta(c, hoje)))
    celulas.push({
      dia,
      iso: `${prefixo}${pad(dia)}`,
      contas: doDia,
      situacoes: (['atrasado', 'pendente', 'pago'] as const).filter((s) => tem.has(s)),
    })
  }
  while (celulas.length % 7) celulas.push(null)
  return celulas
}

export function resumoDoMes<T extends ContaDoCalendario>(contas: T[], ano: number, mes: number, hoje: string): Record<SituacaoDia, number> {
  const prefixo = `${ano}-${pad(mes)}-`
  const r: Record<SituacaoDia, number> = { pago: 0, pendente: 0, atrasado: 0 }
  for (const c of contas) {
    if (!c.data_vencimento.startsWith(prefixo)) continue
    const s = situacaoDaConta(c, hoje)
    if (s) r[s]++
  }
  return r
}

export function mesVizinho(ano: number, mes: number, passo: number): { ano: number; mes: number } {
  const d = new Date(ano, mes - 1 + passo, 1)
  return { ano: d.getFullYear(), mes: d.getMonth() + 1 }
}
