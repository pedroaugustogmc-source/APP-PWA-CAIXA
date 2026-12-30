// Gastos, segunda leva (pedidos do Pedro, 30/12/2026). Tudo aqui é conta pura, sem banco, para ser testado:
// - único, parcelado ou fixo, com o dia em que é cobrado (e cobrança automática no dia);
// - fatura do cartão da loja (o dia em que o dinheiro sai de verdade);
// - próximas cobranças, gasto que disparou, revisão dos fixos, orçamento sugerido;
// - onde mais gasta, comprovantes faltando, últimos 12 meses, custo de anúncio por venda.

import type { ContaPagar } from '../types/domain'
import { CATEGORIAS_GASTO, categoriaDoGasto, chaveMes, ehGasto, gastosDoMes, mesAnterior, mesDe, nomeMes, type CategoriaGasto, type FormaPagamento, type MesRef } from './gastos'
import { normalizar } from './buscaUniversal'

const centavos = (v: number | string) => Math.round(Number(v) * 100)
const reaisDe = (c: number) => c / 100
const partes = (data: string): [number, number, number] => {
  const [a, m, d] = data.split('-').map(Number)
  return [a ?? 0, m ?? 1, d ?? 1]
}
const iso = (a: number, m: number, d: number) => `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
const diasNoMes = (a: number, m: number) => new Date(Date.UTC(a, m, 0)).getUTCDate()

/** O mesmo dia do mês, `n` meses depois; dia 31 em fevereiro vira o último dia de fevereiro. */
export function somarMeses(data: string, n: number, dia?: number): string {
  const [a, m, d] = partes(data)
  const total = a * 12 + (m - 1) + n
  const ano = Math.floor(total / 12)
  const mes = (total % 12) + 1
  return iso(ano, mes, Math.min(dia ?? d, diasNoMes(ano, mes)))
}

/** Dia do mês (1 a 31) em que cai a próxima cobrança, a partir de hoje: hoje mesmo se o dia for hoje. */
export function proximoDia(dia: number, hoje: string): string {
  const [a, m, d] = partes(hoje)
  if (dia >= d && dia <= diasNoMes(a, m)) return iso(a, m, dia)
  if (dia >= d) return iso(a, m, diasNoMes(a, m))
  return somarMeses(iso(a, m, 1), 1, dia)
}

/* ---------- Fatura do cartão da loja ---------- */

/**
 * Dia em que a compra no crédito sai do caixa: o vencimento da fatura em que ela cai.
 * Compra antes do dia em que a fatura fecha entra na fatura deste mês; no dia ou depois, na do mês seguinte.
 * O vencimento é o primeiro dia `vence` depois do fechamento.
 */
export function diaDaFatura(compra: string, fecha: number, vence: number): string {
  const [a, m, d] = partes(compra)
  const fechamento = d < Math.min(fecha, diasNoMes(a, m)) ? iso(a, m, Math.min(fecha, diasNoMes(a, m))) : somarMeses(iso(a, m, 1), 1, fecha)
  const [fa, fm, fd] = partes(fechamento)
  const mesmoMes = vence > fd && vence <= diasNoMes(fa, fm)
  return mesmoMes ? iso(fa, fm, vence) : somarMeses(iso(fa, fm, 1), 1, vence)
}

export interface CartaoLoja {
  fecha: number
  vence: number
}

/* ---------- Único, parcelado ou fixo ---------- */

export type TipoGasto = 'unico' | 'parcelado' | 'fixo'

export interface GastoParaPlanejar {
  valor: number
  categoria: CategoriaGasto
  descricao: string
  forma: FormaPagamento | null
  /** Único: o dia em que foi (ou vai ser) pago. Parcelado e fixo: o dia da primeira cobrança. */
  data: string
  tipo: TipoGasto
  /** Parcelado: em quantas vezes (2 a 48). */
  parcelas?: number
  /** O valor digitado é o de cada parcela, não o total. */
  valorEhDaParcela?: boolean
  /** Cobrado sozinho no dia (cartão, débito automático). */
  automatico?: boolean
  pagoA?: string | null
  vendaId?: string | null
  observacoes?: string | null
}

export interface LinhaPlanejada {
  descricao: string
  categoria: CategoriaGasto
  valor: number
  data_vencimento: string
  data_pagamento: string | null
  status: 'quitada' | 'pendente'
  recorrente: boolean
  forma_pagamento: FormaPagamento | null
  cobranca_automatica: boolean
  pago_a: string | null
  venda_id: string | null
  caixa_em: string | null
  parcela_numero: number | null
  parcela_total: number | null
  observacoes: string | null
}

/** Divide o total em `n` parcelas de centavos inteiros; a diferença dos centavos fica na primeira. */
export function dividirEmParcelas(total: number, n: number): number[] {
  const c = centavos(total)
  const base = Math.floor(c / n)
  const sobra = c - base * n
  return Array.from({ length: n }, (_, i) => reaisDe(base + (i === 0 ? sobra : 0)))
}

/**
 * As contas que o gasto vira. O que já foi cobrado (data até hoje) entra como pago; o que vem depois
 * entra como "a pagar" naquele dia (ou é pago sozinho no dia, se a cobrança for automática).
 * Parcelado: uma conta por parcela, todo mês no mesmo dia. Fixo: a primeira conta; as seguintes o sistema cria.
 */
export function planejarGasto(g: GastoParaPlanejar, hoje: string, cartao?: CartaoLoja | null): LinhaPlanejada[] {
  const descricao = g.descricao.trim()
  const dia = Number(g.data.slice(8, 10))
  const comum = {
    categoria: g.categoria,
    forma_pagamento: g.forma,
    cobranca_automatica: g.tipo !== 'unico' || g.data > hoje ? !!g.automatico : false,
    pago_a: g.pagoA?.trim() || null,
    venda_id: g.vendaId ?? null,
    observacoes: g.observacoes?.trim() || null,
  }
  const caixa = (data: string) => (g.forma === 'credito' && cartao ? diaDaFatura(data, cartao.fecha, cartao.vence) : null)
  const linha = (data: string, valor: number, extra: Partial<LinhaPlanejada>): LinhaPlanejada => ({
    ...comum,
    descricao,
    valor,
    data_vencimento: data,
    data_pagamento: data <= hoje ? data : null,
    status: data <= hoje ? 'quitada' : 'pendente',
    recorrente: false,
    caixa_em: caixa(data),
    parcela_numero: null,
    parcela_total: null,
    ...extra,
  })
  if (g.tipo === 'parcelado') {
    const n = Math.max(2, Math.min(48, Math.round(g.parcelas ?? 2)))
    const valores = g.valorEhDaParcela ? Array.from({ length: n }, () => reaisDe(centavos(g.valor))) : dividirEmParcelas(g.valor, n)
    return valores.map((v, i) => {
      const data = somarMeses(g.data, i, dia)
      return linha(data, v, { descricao: `${descricao} (${i + 1}/${n})`, parcela_numero: i + 1, parcela_total: n })
    })
  }
  if (g.tipo === 'fixo') return [linha(g.data, reaisDe(centavos(g.valor)), { recorrente: true })]
  return [linha(g.data, reaisDe(centavos(g.valor)), {})]
}

/** Total que o gasto vai custar, somando as parcelas. */
export function totalPlanejado(linhas: Pick<LinhaPlanejada, 'valor'>[]): number {
  return reaisDe(linhas.reduce((t, l) => t + centavos(l.valor), 0))
}

/** "3x de R$ 100,00 · primeira hoje, última em mar/2027". */
export function resumoDoPlano(linhas: Pick<LinhaPlanejada, 'valor' | 'data_vencimento'>[]): { vezes: number; ultima: string | null } {
  return { vezes: linhas.length, ultima: linhas.length > 1 ? (linhas[linhas.length - 1]?.data_vencimento ?? null) : null }
}

/* ---------- Próximas cobranças ---------- */

type Conta = Pick<ContaPagar, 'id' | 'descricao' | 'categoria' | 'valor' | 'status' | 'data_pagamento' | 'data_vencimento'> &
  Partial<Pick<ContaPagar, 'recorrente' | 'serie_id' | 'parcela_grupo' | 'parcela_numero' | 'parcela_total' | 'cobranca_automatica' | 'pago_a' | 'comprovante_path' | 'forma_pagamento' | 'created_at' | 'revisado_em' | 'caixa_em' | 'venda_id'>>

/** Contas ainda a pagar que são gastos da loja (categoria de gasto), da mais próxima para a mais longe. */
export function proximasCobrancas<T extends Conta>(contas: T[], hoje: string, dias = 45): T[] {
  const limite = addDias(hoje, dias)
  return contas
    .filter((c) => c.status === 'pendente' && c.data_vencimento <= limite && ehCategoriaDeGasto(c.categoria))
    .sort((a, b) => a.data_vencimento.localeCompare(b.data_vencimento) || a.descricao.localeCompare(b.descricao))
}

export function addDias(data: string, n: number): string {
  const d = new Date(`${data}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export function ehCategoriaDeGasto(categoria: string | null | undefined): boolean {
  return !!categoria && (CATEGORIAS_GASTO as readonly string[]).includes(categoria)
}

/** Quanto ainda falta pagar de um parcelado (as parcelas pendentes do grupo). */
export function faltaDoParcelado<T extends Conta>(contas: T[], grupo: string): { parcelas: number; valor: number } {
  const pend = contas.filter((c) => c.parcela_grupo === grupo && c.status === 'pendente')
  return { parcelas: pend.length, valor: reaisDe(pend.reduce((t, c) => t + centavos(c.valor), 0)) }
}

/* ---------- Gasto que disparou ---------- */

export interface Disparo {
  categoria: CategoriaGasto
  total: number
  media: number
  /** 0,5 = 50% acima da média. */
  acima: number
}

/**
 * Categorias que, no mês, passaram 30% da média dos 3 meses anteriores (e por pelo menos R$ 50).
 * Só compara com meses que tiveram gasto na categoria, para um mês vazio não puxar a média para baixo.
 */
export function gastosQueDispararam<T extends Conta>(contas: T[], m: MesRef): Disparo[] {
  const meses = [mesAnterior(m), mesAnterior(mesAnterior(m)), mesAnterior(mesAnterior(mesAnterior(m)))]
  const somaPor = (mes: MesRef) => {
    const s = new Map<CategoriaGasto, number>()
    for (const g of gastosDoMes(contas, mes)) s.set(categoriaDoGasto(g), (s.get(categoriaDoGasto(g)) ?? 0) + centavos(g.valor))
    return s
  }
  const atual = somaPor(m)
  const antes = meses.map(somaPor)
  const out: Disparo[] = []
  for (const [cat, c] of atual) {
    const hist = antes.map((s) => s.get(cat) ?? 0).filter((v) => v > 0)
    if (hist.length === 0) continue
    const media = hist.reduce((t, v) => t + v, 0) / hist.length
    if (c > media * 1.3 && c - media >= 5000) out.push({ categoria: cat, total: reaisDe(c), media: reaisDe(Math.round(media)), acima: c / media - 1 })
  }
  return out.sort((a, b) => b.acima - a.acima)
}

/* ---------- Revisão dos fixos (a cada 3 meses) ---------- */

export interface FixoParaRevisar {
  serieId: string
  descricao: string
  categoria: CategoriaGasto
  valor: number
  /** Desde quando o fixo existe. */
  desde: string
  /** Quanto custou nos últimos 3 meses. */
  ultimos3: number
  /** A conta mais nova da série (é ela que decide se repete). */
  ultimaId: string
}

/** Fixos com mais de 90 dias sem o Pedro dizer "ainda uso". */
export function fixosParaRevisar<T extends Conta>(contas: T[], hoje: string): FixoParaRevisar[] {
  const porSerie = new Map<string, T[]>()
  for (const c of contas) if (c.serie_id && c.status !== 'cancelada' && ehCategoriaDeGasto(c.categoria)) porSerie.set(c.serie_id, [...(porSerie.get(c.serie_id) ?? []), c])
  const corte = addDias(hoje, -90)
  const out: FixoParaRevisar[] = []
  for (const [serie, lista] of porSerie) {
    const ordem = [...lista].sort((a, b) => a.data_vencimento.localeCompare(b.data_vencimento))
    const ultima = ordem[ordem.length - 1]
    if (!ultima || !ultima.recorrente) continue
    const desde = ordem[0]!.data_vencimento
    if (desde > corte) continue
    const revisado = ordem.map((c) => c.revisado_em ?? '').sort().pop() || null
    if (revisado && revisado > corte) continue
    const ultimos3 = reaisDe(ordem.filter((c) => ehGasto(c) && (c.data_pagamento ?? '') > corte).reduce((t, c) => t + centavos(c.valor), 0))
    out.push({ serieId: serie, descricao: ultima.descricao, categoria: categoriaDoGasto(ultima), valor: Number(ultima.valor), desde, ultimos3, ultimaId: ultima.id })
  }
  return out.sort((a, b) => b.valor - a.valor)
}

/* ---------- Orçamento sugerido ---------- */

/** Média dos últimos 3 meses de cada categoria, arredondada para cima de 10 em 10 reais. */
export function orcamentoSugerido<T extends Conta>(contas: T[], m: MesRef): Partial<Record<CategoriaGasto, number>> {
  const meses = [mesAnterior(m), mesAnterior(mesAnterior(m)), mesAnterior(mesAnterior(mesAnterior(m)))]
  const soma = new Map<CategoriaGasto, number[]>()
  meses.forEach((mes, i) => {
    for (const g of gastosDoMes(contas, mes)) {
      const cat = categoriaDoGasto(g)
      const arr = soma.get(cat) ?? [0, 0, 0]
      arr[i] = (arr[i] ?? 0) + centavos(g.valor)
      soma.set(cat, arr)
    }
  })
  const out: Partial<Record<CategoriaGasto, number>> = {}
  for (const [cat, arr] of soma) {
    const comGasto = arr.filter((v) => v > 0)
    if (comGasto.length === 0) continue
    const media = comGasto.reduce((t, v) => t + v, 0) / 3
    out[cat] = Math.max(10, Math.ceil(media / 1000) * 10)
  }
  return out
}

/* ---------- Onde mais gasta ---------- */

export interface LinhaPagoA {
  nome: string
  total: number
  vezes: number
}

/** Ranking de para quem foi o dinheiro no mês (sem "para quem", vale a descrição do gasto). */
export function ondeMaisGasta<T extends Conta>(contas: T[], m: MesRef, limite = 5): LinhaPagoA[] {
  const grupos = new Map<string, { nome: string; c: number; n: number }>()
  for (const g of gastosDoMes(contas, m)) {
    const nome = (g.pago_a?.trim() || g.descricao.replace(/\s*\(\d+\/\d+\)\s*$/, '').trim()) || 'Sem nome'
    const chave = normalizar(nome)
    const atual = grupos.get(chave) ?? { nome, c: 0, n: 0 }
    grupos.set(chave, { nome: atual.nome, c: atual.c + centavos(g.valor), n: atual.n + 1 })
  }
  return [...grupos.values()]
    .map((g) => ({ nome: g.nome, total: reaisDe(g.c), vezes: g.n }))
    .sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome))
    .slice(0, limite)
}

/* ---------- Comprovantes faltando ---------- */

export function semComprovante<T extends Conta>(contas: T[], m: MesRef): T[] {
  return gastosDoMes(contas, m).filter((g) => !g.comprovante_path)
}

/* ---------- Últimos 12 meses ---------- */

export interface BarraMes {
  mes: MesRef
  chave: string
  rotulo: string
  total: number
}

export function ultimos12Meses<T extends Conta>(contas: T[], m: MesRef): BarraMes[] {
  const meses: MesRef[] = []
  let atual = m
  for (let i = 0; i < 12; i++) {
    meses.unshift(atual)
    atual = mesAnterior(atual)
  }
  const soma = new Map<string, number>()
  for (const c of contas) if (ehGasto(c)) soma.set(chaveMes(mesDe(c.data_pagamento!)), (soma.get(chaveMes(mesDe(c.data_pagamento!))) ?? 0) + centavos(c.valor))
  return meses.map((mes) => ({ mes, chave: chaveMes(mes), rotulo: nomeMes(mes, false).slice(0, 3), total: reaisDe(soma.get(chaveMes(mes)) ?? 0) }))
}

/* ---------- Anúncio por venda e lucro real por iPhone ---------- */

/** Quanto foi de anúncio para cada venda do mês; null sem anúncio ou sem venda. */
export function anuncioPorVenda<T extends Conta>(contas: T[], m: MesRef, vendas: number): number | null {
  const anuncio = gastosDoMes(contas, m).filter((g) => categoriaDoGasto(g) === 'Anúncios').reduce((t, g) => t + centavos(g.valor), 0)
  if (anuncio === 0 || vendas <= 0) return null
  return reaisDe(Math.round(anuncio / vendas))
}

export interface LucroRealVenda {
  id: string
  titulo: string
  data: string
  lucro: number
  /** A parte dos gastos do mês que cabe a esta venda. */
  parteDosGastos: number
  lucroReal: number
}

/** Cada venda do mês leva a mesma parte dos gastos do mês; o que sobra é o lucro real daquele iPhone. */
export function lucroRealPorVenda(vendas: { id: string; titulo: string; data: string; lucro: number }[], gastosDoMesTotal: number): LucroRealVenda[] {
  if (vendas.length === 0) return []
  const parte = dividirEmParcelas(gastosDoMesTotal, vendas.length)
  return [...vendas]
    .sort((a, b) => b.data.localeCompare(a.data))
    .map((v, i) => ({ ...v, parteDosGastos: parte[i] ?? 0, lucroReal: reaisDe(centavos(v.lucro) - centavos(parte[i] ?? 0)) }))
}
