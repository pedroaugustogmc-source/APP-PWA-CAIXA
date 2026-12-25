import { LIMITE_CAIXA, todasAsSugestoes, type EntradaComprar, type Sugestao } from './oQueComprar'

// O JARVIS como gestor do dinheiro da loja (pedido do Pedro, 25/12/2026): decisão de compra,
// qual modelo devolve mais por real investido e simulação de "se eu colocar R$ X". Tudo com os
// números da própria loja (vendas, compras, Tabela Semanal); não é recomendação de aplicação financeira.

export type Veredito = 'compra' | 'negocia' | 'nao_compra' | 'sem_dados'

export interface DecisaoCompra {
  veredito: Veredito
  /** Até quanto pagar para sobrar o seu lucro mínimo. */
  teto: number | null
  /** Preço de venda usado na conta. */
  venda: number | null
  fonteVenda: Sugestao['fonteVenda'] | null
  /** Lucro líquido esperado pagando o preço pedido (venda menos taxa, extras e o preço). */
  lucro: number | null
  lucroNoTeto: number | null
  dias: number | null
  pctCaixa: number | null
  motivos: string[]
  sugestao: Sugestao | null
}

const TAXA = 0.03
const arred = (v: number) => Math.round(v * 100) / 100

export function decidirCompra(
  e: EntradaComprar,
  pedido: { slug: string; capacidadeGb: number | null; preco: number | null; bateria: number | null },
): DecisaoCompra {
  const { todas } = todasAsSugestoes(e)
  const doModelo = todas.filter((s) => s.modelo.slug === pedido.slug)
  const s = pedido.capacidadeGb ? (doModelo.find((x) => x.capacidadeGb === pedido.capacidadeGb) ?? null) : doModelo.length === 1 ? doModelo[0]! : null
  const vazio: DecisaoCompra = { veredito: 'sem_dados', teto: null, venda: null, fonteVenda: null, lucro: null, lucroNoTeto: null, dias: null, pctCaixa: null, motivos: [], sugestao: null }
  if (!s) {
    if (!pedido.capacidadeGb && doModelo.length > 1) return { ...vazio, motivos: ['Diga a capacidade (128, 256…) para eu fazer a conta.'] }
    return { ...vazio, motivos: ['Não tenho preço de venda desse modelo: nem venda sua nem anúncio na Tabela Semanal.'] }
  }
  const liquido = s.venda * (1 - (e.taxa ?? TAXA))
  const lucroNoTeto = arred(liquido - s.extras - s.teto)
  const base = { teto: s.teto, venda: s.venda, fonteVenda: s.fonteVenda, lucroNoTeto, dias: s.dias, sugestao: s }
  if (pedido.preco === null) {
    return { ...base, veredito: s.teto > 0 ? 'negocia' : 'nao_compra', lucro: null, pctCaixa: null, motivos: ['Sem o preço pedido: pague no máximo o teto.', ...s.motivos.slice(0, 2)] }
  }
  const lucro = arred(liquido - s.extras - pedido.preco)
  const pctCaixa = e.caixa && e.caixa > 0 ? pedido.preco / e.caixa : null
  const motivos: string[] = []
  let veredito: Veredito
  if (s.teto <= 0 || lucroNoTeto <= 0) {
    veredito = 'nao_compra'
    motivos.push('Pela conta, nem pagando barato sobra lucro.')
  } else if (pedido.preco <= s.teto) {
    veredito = 'compra'
  } else if (pedido.preco <= s.teto * 1.1) {
    veredito = 'negocia'
    motivos.push(`Pedindo ${Math.round((pedido.preco / s.teto - 1) * 100)}% acima do seu teto.`)
  } else {
    veredito = 'nao_compra'
    motivos.push('Pedindo bem acima do que dá lucro.')
  }
  if (e.caixa !== null && e.caixa <= 0) {
    veredito = 'nao_compra'
    motivos.push('Seu caixa está zerado ou negativo: não dá para comprar agora.')
  } else if (pctCaixa !== null && pctCaixa > LIMITE_CAIXA) {
    veredito = 'nao_compra'
    motivos.push(`Passa da sua regra de ${Math.round(LIMITE_CAIXA * 100)}% do caixa num aparelho só (seria ${Math.round(pctCaixa * 100)}%).`)
  } else if (e.caixa === null) {
    motivos.push('Informe o caixa no Resumo para eu conferir a regra dos 30%.')
  }
  if (pedido.bateria !== null && pedido.bateria < 80) {
    if (veredito === 'compra') veredito = 'negocia'
    motivos.push(`Bateria em ${pedido.bateria}%: o cliente pede desconto ou troca. Desconte o custo da troca antes de fechar.`)
  }
  motivos.push(...s.motivos.slice(0, 2))
  return { ...base, veredito, lucro, pctCaixa, motivos }
}

/** Modelos com lucro, do melhor retorno por mês (já descontado o risco) para o pior. */
export function retornoPorModelo(e: EntradaComprar): Sugestao[] {
  return todasAsSugestoes(e)
    .todas.filter((s) => s.lucro > 0)
    .sort((a, b) => b.retornoAjustado - a.retornoAjustado)
}

export interface LinhaSimulacao {
  sugestao: Sugestao
  unidades: number
  investido: number
  lucroPorGiro: number
}

export interface Simulacao {
  linhas: LinhaSimulacao[]
  investido: number
  sobra: number
  lucroPorGiro: number
  /** Dias do giro mais lento entre os escolhidos. */
  dias: number | null
  /** Limite por aparelho pela regra dos 30% do caixa (null sem caixa informado). */
  limitePorAparelho: number | null
}

/**
 * "Se eu colocar R$ 5.000": com um modelo, quantos dá para comprar; sem modelo, distribui entre os
 * três de melhor retorno, um de cada vez, sem passar da regra dos 30% do caixa por aparelho.
 */
export function simularInvestimento(e: EntradaComprar, valor: number, alvo?: { slug: string; capacidadeGb: number | null }): Simulacao {
  const limite = e.caixa && e.caixa > 0 ? e.caixa * LIMITE_CAIXA : null
  let candidatos = retornoPorModelo(e)
  if (alvo) {
    candidatos = candidatos.filter((s) => s.modelo.slug === alvo.slug && (!alvo.capacidadeGb || s.capacidadeGb === alvo.capacidadeGb)).slice(0, 1)
  } else {
    candidatos = candidatos.filter((s) => limite === null || s.compra <= limite).slice(0, 3)
  }
  const linhas = new Map<string, LinhaSimulacao>()
  let resto = valor
  let comprou = true
  while (comprou && candidatos.length) {
    comprou = false
    for (const s of candidatos) {
      if (s.compra <= 0 || s.compra > resto) continue
      const l = linhas.get(s.chave) ?? { sugestao: s, unidades: 0, investido: 0, lucroPorGiro: 0 }
      l.unidades += 1
      l.investido = arred(l.investido + s.compra)
      l.lucroPorGiro = arred(l.lucroPorGiro + s.lucro)
      linhas.set(s.chave, l)
      resto = arred(resto - s.compra)
      comprou = true
    }
  }
  const lista = [...linhas.values()]
  return {
    linhas: lista,
    investido: arred(lista.reduce((t, l) => t + l.investido, 0)),
    sobra: arred(resto),
    lucroPorGiro: arred(lista.reduce((t, l) => t + l.lucroPorGiro, 0)),
    dias: lista.length ? Math.max(...lista.map((l) => l.sugestao.dias)) : null,
    limitePorAparelho: limite === null ? null : Math.floor(limite / 50) * 50,
  }
}

export const AVISO_INVESTIMENTO = 'Conta feita com os números da sua loja. Não é recomendação de aplicação financeira.'
