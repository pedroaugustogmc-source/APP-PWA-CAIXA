import { kpiCapitalPresoEmEstoque } from './dashboard'
import type { Acessorio, Aparelho, ContaPagar, ContaReceber } from '../types/domain'

// "Onde está o seu dinheiro" (pedido do Pedro, 25/12/2026, no modelo do "Onde está o patrimônio"):
// o capital da loja dividido em caixa, aparelhos no estoque (pelo custo), acessórios e o que falta receber.
// Os mesmos números do Início e do Resumo. Contas a pagar aparecem à parte (são dinheiro que vai sair).

export type ChaveFatia = 'caixa' | 'aparelhos' | 'acessorios' | 'receber'

export interface Fatia {
  chave: ChaveFatia
  rotulo: string
  valor: number
  /** Porcentagem com uma casa (a soma dá 100). */
  pct: number
}

export interface OndeEstaODinheiro {
  fatias: Fatia[]
  total: number
  aPagar: number
  semCaixa: boolean
  caixaNegativo: number | null
}

const ROTULOS: Record<ChaveFatia, string> = {
  caixa: 'Caixa',
  aparelhos: 'Aparelhos no estoque',
  acessorios: 'Acessórios',
  receber: 'A receber',
}

const pendente = (c: { status: string }) => c.status === 'pendente'

export function ondeEstaODinheiro(e: {
  caixa: number | null
  aparelhos: Aparelho[]
  acessorios: Acessorio[]
  contasReceber: ContaReceber[]
  contasPagar: ContaPagar[]
}): OndeEstaODinheiro {
  const estoque = kpiCapitalPresoEmEstoque(e.aparelhos, e.acessorios)
  const receber = e.contasReceber.filter(pendente).reduce((t, c) => t + Number(c.valor), 0)
  const aPagar = e.contasPagar.filter(pendente).reduce((t, c) => t + Number(c.valor), 0)
  const valores: [ChaveFatia, number][] = [
    ['caixa', e.caixa !== null && e.caixa > 0 ? e.caixa : 0],
    ['aparelhos', estoque.aparelhos.toNumber()],
    ['acessorios', estoque.acessorios.toNumber()],
    ['receber', receber],
  ]
  const comValor = valores.filter(([, v]) => v > 0.004)
  const total = Math.round(comValor.reduce((t, [, v]) => t + v, 0) * 100) / 100
  const fatias: Fatia[] = comValor
    .map(([chave, valor]) => ({ chave, rotulo: ROTULOS[chave], valor: Math.round(valor * 100) / 100, pct: total > 0 ? Math.round((valor / total) * 1000) / 10 : 0 }))
    .sort((a, b) => b.valor - a.valor)
  // Arredondamento: a soma das porcentagens fecha em 100,0 (a diferença vai para a maior fatia).
  if (fatias.length) {
    const soma = Math.round(fatias.reduce((t, f) => t + f.pct, 0) * 10) / 10
    fatias[0]!.pct = Math.round((fatias[0]!.pct + (100 - soma)) * 10) / 10
  }
  return {
    fatias,
    total,
    aPagar: Math.round(aPagar * 100) / 100,
    semCaixa: e.caixa === null,
    caixaNegativo: e.caixa !== null && e.caixa < 0 ? e.caixa : null,
  }
}

/** "R$ 16,6 mil", "R$ 1,25 mi" ou o valor inteiro quando é pequeno. */
export function reaisCompacto(v: number): string {
  if (Math.abs(v) >= 1_000_000) return `R$ ${(v / 1_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} mi`
  if (Math.abs(v) >= 1_000) return `R$ ${(v / 1_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil`
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\u00a0/g, ' ')
}
