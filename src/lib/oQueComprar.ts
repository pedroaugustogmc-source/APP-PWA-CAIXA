// "O que comprar agora" (pedido do Pedro, 24/12/2026): quais modelos comprar primeiro,
// "COM BASE EM UMA ESTRATEGIA INTELIGENTE, CONSIDERANDO O QUE EU TIVER DE RETORNO SOBRE O CAPITAL
// INVESTIDO, CONSIDERANDO OS RISCOS TBM". Só o dono vê.
//
// A conta, por modelo e capacidade:
// - venda esperada: a mediana das SUAS vendas (180 dias, com 2 ou mais); senão, a mediana dos anúncios
//   de Imperatriz (Tabela Semanal); com 1 venda sua e sem anúncio, essa venda.
// - "pague até" (teto): venda menos a taxa, menos os custos de sempre (película, frete...) e o lucro mínimo.
// - compra esperada: a mediana do que VOCÊ pagou (180 dias, custo total); sem compra sua, o teto.
// - lucro esperado = venda menos a taxa, menos a compra.
// - giro: mediana dos dias entre comprar e vender (este modelo; senão a linha; senão todas; senão 21 dias).
// - retorno ao mês = lucro ÷ capital × 30 ÷ dias do giro.
// - risco (0 a 90%) desconta o retorno: poucos dados, poucos anúncios ou tabela velha, giro lento,
//   já ter o mesmo no estoque, modelo recente (desvaloriza e tem mais risco de procedência),
//   preço de venda instável e lucro abaixo do mínimo. Risco alto e passar de 30% do caixa tiram da lista.
// Só seminovo entra na conta: lacrado, com defeito e consignado (custo zero) ficam de fora.
import { MODELOS_APPLE, type ModeloApple } from '../loja/lib/catalogo-apple'
import { modeloDoCatalogo } from './imeiCamera'
import type { PrecoMercado } from './precoInteligente'
import { linhasDesde } from './mercadoHistorico'

export interface AparelhoParaCompra {
  id?: string
  nome: string | null
  modelo: string | null
  capacidade_gb: number | null
  condicao: string
  status: string
  data_compra: string
  custo_compra: number
  custos_extras?: { valor: number }[] | null
}

export interface VendaParaCompra {
  data_venda: string
  status?: string
  itens: { aparelho_id: string | null; preco_unitario: number; aparelho?: AparelhoParaCompra | null }[]
}

export interface EntradaComprar {
  hoje: string
  vendas: VendaParaCompra[]
  aparelhos: AparelhoParaCompra[]
  precos: PrecoMercado[]
  /** Em reais. */
  lucroMinimo: number
  /** Saldo do caixa em reais; null quando o Pedro ainda não informou o caixa inicial. */
  caixa: number | null
  /** Parte da venda que fica com a maquininha (padrão 3%, conservador: parte das vendas é no cartão). */
  taxa?: number
}

export type NivelRisco = 'baixo' | 'medio' | 'alto'

export interface Sugestao {
  chave: string
  modelo: ModeloApple
  capacidadeGb: number
  venda: number
  fonteVenda: 'suas vendas' | 'anúncios de Imperatriz' | 'sua única venda'
  teto: number
  compra: number
  fonteCompra: 'suas compras' | 'pagando o teto'
  lucro: number
  dias: number
  fonteDias: 'este modelo' | 'a linha' | 'todas as suas vendas' | 'estimativa'
  /** Fração ao mês (0,12 = 12% ao mês). */
  retornoMes: number
  /** Retorno descontado o risco. */
  retornoAjustado: number
  risco: number
  nivel: NivelRisco
  motivos: string[]
  pctCaixa: number | null
  foraDoCaixa: boolean
  /** Custos extras típicos por aparelho (película, capa, frete) usados na conta. */
  extras: number
  vendasSuas: number
  comprasSuas: number
  noEstoque: number
}

export interface Evitar {
  s: Sugestao
  motivo: string
}

export interface ResultadoComprar {
  comprar: Sugestao[]
  evitar: Evitar[]
  semCaixa: boolean
  mercadoLidoEm: string | null
}

export const LIMITE_CAIXA = 0.3
const DIAS_HISTORICO = 180
const DIAS_GIRO = 365
const DIAS_PADRAO = 21
const EXTRAS_PADRAO = 30

const arred = (v: number) => Math.round(v * 100) / 100
const piso50 = (v: number) => Math.floor(v / 50) * 50
const perto50 = (v: number) => Math.round(v / 50) * 50

export function mediana(valores: number[]): number | null {
  if (!valores.length) return null
  const o = [...valores].sort((a, b) => a - b)
  const m = Math.floor(o.length / 2)
  return o.length % 2 ? o[m]! : (o[m - 1]! + o[m]!) / 2
}

function diasEntre(de: string, ate: string): number {
  const a = Date.UTC(+de.slice(0, 4), +de.slice(5, 7) - 1, +de.slice(8, 10))
  const b = Date.UTC(+ate.slice(0, 4), +ate.slice(5, 7) - 1, +ate.slice(8, 10))
  return Math.round((b - a) / 86_400_000)
}

const chaveDe = (slug: string, cap: number) => `${slug}|${cap}`
const extras = (a: AparelhoParaCompra) => (a.custos_extras ?? []).reduce((t, c) => t + (Number(c.valor) || 0), 0)
const custoTotal = (a: AparelhoParaCompra) => (Number(a.custo_compra) || 0) + extras(a)
const ehSeminovoProprio = (a: AparelhoParaCompra) => a.condicao === 'seminovo' && (Number(a.custo_compra) || 0) > 0

export function oQueComprar(e: EntradaComprar): ResultadoComprar {
  const lucroMin = Math.max(0, e.lucroMinimo)
  const { todas, mercadoLidoEm } = todasAsSugestoes(e)
  const motivoEvitar = (s: Sugestao): string | null => {
    if (s.lucro <= 0) return 'pela conta, dá prejuízo'
    if (s.foraDoCaixa) return `cada um passa de 30% do seu caixa (${Math.round((s.pctCaixa ?? 0) * 100)}%)`
    if (s.nivel === 'alto') return `risco alto: ${s.motivos[0] ?? 'muitos sinais de risco'}`
    if (s.lucro < lucroMin) return 'lucro esperado abaixo do seu lucro mínimo'
    return null
  }
  const ordenadas = [...todas].sort((a, b) => b.retornoAjustado - a.retornoAjustado)
  const comprar = ordenadas.filter((s) => motivoEvitar(s) === null).slice(0, 5)
  const evitar = ordenadas
    .map((s) => ({ s, motivo: motivoEvitar(s) }))
    .filter((x): x is Evitar => x.motivo !== null)
    .slice(0, 5)
  return { comprar, evitar, semCaixa: e.caixa === null, mercadoLidoEm }
}

/** Todos os modelos com conta possível (anúncio na Tabela Semanal ou venda sua), sem filtro: o JARVIS usa. */
export function todasAsSugestoes(e: EntradaComprar): { todas: Sugestao[]; mercadoLidoEm: string | null } {
  const taxa = e.taxa ?? 0.03
  const lucroMin = Math.max(0, e.lucroMinimo)

  // Vendas de seminovo próprio (sem cancelada, sem consignado).
  const vendas: { slug: string; linha: string; cap: number | null; preco: number; dias: number; idade: number }[] = []
  for (const v of e.vendas) {
    if (v.status === 'cancelada') continue
    for (const it of v.itens) {
      const a = it.aparelho
      if (!it.aparelho_id || !a || !ehSeminovoProprio(a)) continue
      const m = modeloDoCatalogo(a)
      if (!m) continue
      vendas.push({
        slug: m.slug,
        linha: m.linha,
        cap: a.capacidade_gb,
        preco: Number(it.preco_unitario) || 0,
        dias: Math.max(0, diasEntre(a.data_compra, v.data_venda)),
        idade: diasEntre(v.data_venda, e.hoje),
      })
    }
  }
  const compras = e.aparelhos
    .filter((a) => ehSeminovoProprio(a) && diasEntre(a.data_compra, e.hoje) <= DIAS_HISTORICO)
    .map((a) => ({ m: modeloDoCatalogo(a), cap: a.capacidade_gb, total: custoTotal(a), extras: extras(a) }))
    .filter((c): c is { m: ModeloApple; cap: number | null; total: number; extras: number } => !!c.m)
  const extrasTipico = mediana(compras.map((c) => c.extras)) ?? EXTRAS_PADRAO
  const estoque = e.aparelhos.filter((a) => a.status === 'em_estoque' || a.status === 'reservado')
  // Do iPhone 16 em diante (regra do Pedro), e o que o catálogo ganhar depois: desvalorizam mais rápido.
  const recentesNoCatalogo = linhasDesde('iPhone 16')

  const recentes = vendas.filter((v) => v.idade <= DIAS_HISTORICO)
  const paraGiro = vendas.filter((v) => v.idade <= DIAS_GIRO)
  const giroGeral = paraGiro.length >= 3 ? mediana(paraGiro.map((v) => v.dias)) : null

  // Candidatos: o que tem anúncio na Tabela Semanal e o que você vendeu nos últimos 180 dias.
  const chaves = new Map<string, { m: ModeloApple; cap: number }>()
  for (const p of e.precos) {
    const m = MODELOS_APPLE.find((x) => x.slug === p.modelo_slug)
    if (m) chaves.set(chaveDe(m.slug, p.capacidade_gb), { m, cap: p.capacidade_gb })
  }
  for (const v of recentes) {
    const m = MODELOS_APPLE.find((x) => x.slug === v.slug)
    if (m && v.cap) chaves.set(chaveDe(m.slug, v.cap), { m, cap: v.cap })
  }

  const todas: Sugestao[] = []
  let mercadoLidoEm: string | null = null
  for (const [chave, { m, cap }] of chaves) {
    const minhas = recentes.filter((v) => v.slug === m.slug && v.cap === cap)
    const mercado = e.precos.find((p) => p.modelo_slug === m.slug && p.capacidade_gb === cap) ?? null
    if (mercado && (!mercadoLidoEm || mercado.lido_em > mercadoLidoEm)) mercadoLidoEm = mercado.lido_em

    let venda: number
    let fonteVenda: Sugestao['fonteVenda']
    if (minhas.length >= 2) {
      venda = mediana(minhas.map((v) => v.preco))!
      fonteVenda = 'suas vendas'
    } else if (mercado) {
      venda = perto50(mercado.mediana_centavos / 100)
      fonteVenda = 'anúncios de Imperatriz'
    } else if (minhas.length === 1) {
      venda = minhas[0]!.preco
      fonteVenda = 'sua única venda'
    } else continue

    const liquido = venda * (1 - taxa)
    const teto = piso50(liquido - extrasTipico - lucroMin)
    const comprasModelo = compras.filter((c) => c.m.slug === m.slug && c.cap === cap)
    const compra = comprasModelo.length ? mediana(comprasModelo.map((c) => c.total))! : teto + extrasTipico
    const fonteCompra: Sugestao['fonteCompra'] = comprasModelo.length ? 'suas compras' : 'pagando o teto'
    const lucro = arred(liquido - compra)

    const giroModelo = paraGiro.filter((v) => v.slug === m.slug)
    const giroLinha = paraGiro.filter((v) => v.linha === m.linha)
    let dias: number
    let fonteDias: Sugestao['fonteDias']
    if (giroModelo.length >= 2) {
      dias = mediana(giroModelo.map((v) => v.dias))!
      fonteDias = 'este modelo'
    } else if (giroLinha.length >= 2) {
      dias = mediana(giroLinha.map((v) => v.dias))!
      fonteDias = 'a linha'
    } else if (giroGeral !== null) {
      dias = giroGeral
      fonteDias = 'todas as suas vendas'
    } else {
      dias = DIAS_PADRAO
      fonteDias = 'estimativa'
    }
    dias = Math.round(dias)

    const retornoMes = compra > 0 ? (lucro / compra) * (30 / Math.max(dias, 5)) : 0
    const motivos: string[] = []
    let risco = 0
    const somar = (peso: number, texto: string) => {
      risco += peso
      motivos.push(texto)
    }
    if (minhas.length === 0 && comprasModelo.length === 0) somar(0.25, 'você ainda não comprou nem vendeu este: a conta usa só os anúncios')
    else if (minhas.length === 0) somar(0.2, 'você ainda não vendeu este modelo')
    else if (minhas.length === 1) somar(0.1, 'só 1 venda sua deste modelo')
    if (fonteVenda === 'anúncios de Imperatriz' && mercado) {
      if ((mercado.amostras ?? 0) < 5) somar(0.1, 'poucos anúncios na Tabela Semanal')
      if (diasEntre(mercado.lido_em, e.hoje) > 14) somar(0.1, 'Tabela Semanal com mais de 14 dias: confira 2 ou 3 anúncios')
    }
    if (dias > 45) somar(0.25, `giro lento: uns ${dias} dias para vender`)
    else if (dias > 30) somar(0.12, `giro de uns ${dias} dias`)
    const noEstoque = estoque.filter((a) => {
      const mm = modeloDoCatalogo(a)
      return mm?.slug === m.slug && a.capacidade_gb === cap
    }).length
    if (noEstoque > 0) somar(Math.min(0.3, 0.1 * noEstoque), `você já tem ${noEstoque} igual no estoque`)
    if (recentesNoCatalogo.includes(m.linha)) somar(0.25, 'modelo recente: desvaloriza mais rápido e tem mais risco de procedência')
    if (minhas.length >= 3) {
      const med = mediana(minhas.map((v) => v.preco))!
      const faixa = Math.max(...minhas.map((v) => v.preco)) - Math.min(...minhas.map((v) => v.preco))
      if (med > 0 && faixa / med > 0.25) somar(0.1, 'o preço que você vendeu variou muito')
    }
    if (lucro < lucroMin) somar(0.2, 'lucro esperado abaixo do seu lucro mínimo')
    risco = Math.min(0.9, Math.round(risco * 100) / 100)
    const nivel: NivelRisco = risco < 0.2 ? 'baixo' : risco < 0.45 ? 'medio' : 'alto'
    const pctCaixa = e.caixa && e.caixa > 0 ? compra / e.caixa : null
    const foraDoCaixa = pctCaixa !== null && pctCaixa > LIMITE_CAIXA

    todas.push({
      chave,
      modelo: m,
      capacidadeGb: cap,
      venda: arred(venda),
      fonteVenda,
      teto,
      compra: arred(compra),
      fonteCompra,
      lucro,
      dias,
      fonteDias,
      retornoMes,
      retornoAjustado: retornoMes * (1 - risco),
      risco,
      nivel,
      motivos,
      pctCaixa,
      foraDoCaixa,
      extras: extrasTipico,
      vendasSuas: minhas.length,
      comprasSuas: comprasModelo.length,
      noEstoque,
    })
  }

  return { todas, mercadoLidoEm }
}

export const ROTULO_RISCO: Record<NivelRisco, string> = { baixo: 'risco baixo', medio: 'risco médio', alto: 'risco alto' }

export function rotuloCapacidade(gb: number): string {
  return gb >= 1024 ? `${gb / 1024} TB` : `${gb} GB`
}
