// Início do mês (pedido do Pedro, 25/12/2026, noite, "SIM" a 9 sugestões):
// meta viva, projeção do fechamento, comparação até o mesmo dia, ponto de equilíbrio, giro do capital,
// margem real × estimada, ranking do mês, linha do tempo do mês e prestação de contas da semana.
// Tudo calculado com os MESMOS números das outras telas (lucro bruto das vendas, custo do estoque, contas).

import { custoTotalAparelho, diasEntre, todayISO } from './calculations'
import { kpiLucro, periodoMesAtual, periodoMesAnterior, vendasNoPeriodo, type PeriodoFiltro } from './dashboard'
import { totalFixasPorMes } from './resumoFinanceiro'
import type { Aparelho, ContaPagar, ContaReceber, VendaCompleta } from '../types/domain'

const r2 = (v: number) => Math.round(v * 100) / 100
/** Custo total do aparelho; null quando a linha veio sem o custo (nunca quebra a tela). */
function custoDe(a: Partial<Pick<Aparelho, 'custo_compra' | 'custos_extras'>> | null | undefined): number | null {
  if (!a || a.custo_compra == null || !Number.isFinite(Number(a.custo_compra))) return null
  try {
    return custoTotalAparelho({ custo_compra: a.custo_compra, custos_extras: Array.isArray(a.custos_extras) ? a.custos_extras : [] }).toNumber()
  } catch {
    return null
  }
}
/** Aparelho seu (custo maior que zero). Consignado tem custo zero no estoque. */
const proprio = (a: Partial<Aparelho> | null | undefined) => (custoDe(a) ?? 0) > 0
const diaDoMes = (iso: string) => Number(iso.slice(8, 10))
const ultimoDia = (iso: string) => new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7), 0)).getUTCDate()
function somarDias(iso: string, d: number): string {
  const x = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10) + d))
  return x.toISOString().slice(0, 10)
}

/** Lucro de cada aparelho vendido (a margem da venda dividida pelo preço de cada item). */
export interface ItemVendido {
  vendaId: string
  aparelhoId: string
  nome: string
  data: string
  preco: number
  lucro: number
  /** Dias da compra à venda (null sem data de compra). */
  dias: number | null
  /** Lucro que você esperava na compra: preço sugerido − custo total (null sem preço sugerido ou consignado). */
  estimado: number | null
  /** Aparelho de terceiro (custo zero no estoque): o lucro é a comissão. */
  consignado: boolean
}

export function itensVendidos(vendas: VendaCompleta[], periodo?: PeriodoFiltro): ItemVendido[] {
  const lista: ItemVendido[] = []
  for (const v of vendasNoPeriodo(vendas, periodo)) {
    const margem = kpiLucro([v]).toNumber()
    const total = (v.itens ?? []).reduce((t, i) => t + Number(i.preco_unitario) * (i.quantidade || 1), 0)
    for (const i of v.itens) {
      if (!i.aparelho_id) continue
      const preco = Number(i.preco_unitario) * (i.quantidade || 1)
      const a = i.aparelho ?? null
      const custoCadastro = custoDe(a)
      const custo = custoCadastro ?? Number(i.custo_unitario_snapshot ?? 0)
      lista.push({
        vendaId: v.id,
        aparelhoId: i.aparelho_id,
        nome: a?.nome ?? 'Aparelho',
        data: v.data_venda,
        preco,
        lucro: r2(total > 0 ? (margem * preco) / total : margem),
        dias: a?.data_compra ? diasEntre(a.data_compra, v.data_venda) : null,
        estimado: custo > 0 && a?.preco_sugerido != null && Number(a.preco_sugerido) > 0 ? r2(Number(a.preco_sugerido) - custo) : null,
        consignado: custoCadastro !== null && custoCadastro <= 0,
      })
    }
  }
  return lista
}

/** Lucro médio por aparelho (últimos 90 dias; se não houver venda, o histórico inteiro). */
export function margemMediaPorAparelho(vendas: VendaCompleta[], hoje = todayISO()): number | null {
  const recentes = itensVendidos(vendas, { inicio: somarDias(hoje, -90), fim: hoje })
  const base = recentes.length ? recentes : itensVendidos(vendas)
  if (!base.length) return null
  return r2(base.reduce((t, i) => t + i.lucro, 0) / base.length)
}

/* ---------- 1. Meta do mês viva ---------- */
export interface MetaViva {
  meta: number
  lucro: number
  progresso: number
  batida: boolean
  falta: number
  /** Dias que sobram no mês, contando hoje. */
  diasRestantes: number
  porDia: number
  /** Aparelhos que faltam vender, pela margem média (null sem histórico). */
  aparelhos: number | null
}

export function metaViva(e: { lucroMes: number; meta: number; margemMedia: number | null; hoje?: string }): MetaViva | null {
  if (!(e.meta > 0)) return null
  const hoje = e.hoje ?? todayISO()
  const diasRestantes = ultimoDia(hoje) - diaDoMes(hoje) + 1
  const falta = r2(Math.max(0, e.meta - e.lucroMes))
  return {
    meta: e.meta,
    lucro: e.lucroMes,
    progresso: Math.max(0, e.lucroMes / e.meta),
    batida: e.lucroMes >= e.meta,
    falta,
    diasRestantes,
    porDia: r2(falta / diasRestantes),
    aparelhos: e.margemMedia && e.margemMedia > 0 ? Math.ceil(falta / e.margemMedia) : null,
  }
}

/* ---------- 3. Comparação com o mês passado até o mesmo dia ---------- */
export interface ComparacaoMes {
  atual: number
  anterior: number
  /** Variação em fração (0,18 = +18%). null quando o mês passado até o mesmo dia foi zero. */
  variacao: number | null
  /** Até que dia do mês passado entrou na conta (limitado ao último dia dele). */
  diaAnterior: number
  periodoAnterior: PeriodoFiltro
}

export function comparacaoAteOMesmoDia(vendas: VendaCompleta[], hoje = todayISO()): ComparacaoMes {
  const mes = periodoMesAtual(hoje)
  const anterior = periodoMesAnterior(hoje)
  const diaAnterior = Math.min(diaDoMes(hoje), ultimoDia(anterior.inicio))
  const fimAnterior = `${anterior.inicio.slice(0, 8)}${String(diaAnterior).padStart(2, '0')}`
  const atual = kpiLucro(vendas, { inicio: mes.inicio, fim: hoje }).toNumber()
  const ant = kpiLucro(vendas, { inicio: anterior.inicio, fim: fimAnterior }).toNumber()
  return { atual, anterior: ant, variacao: ant !== 0 ? (atual - ant) / Math.abs(ant) : null, diaAnterior, periodoAnterior: { inicio: anterior.inicio, fim: fimAnterior } }
}

/* ---------- 2. Projeção do fechamento do mês ---------- */
export interface Projecao {
  ruim: number
  provavel: number
  bom: number
  /** Lucro por dia dos últimos 30 dias (a base da conta). */
  ritmoDia: number
  diasRestantes: number
}

/**
 * Lucro de hoje até o fim do mês no ritmo dos últimos 30 dias: provável = ritmo inteiro;
 * ruim = metade do ritmo; bom = ritmo e meio. O que já entrou no mês fica como está.
 */
export function projecaoFechamento(vendas: VendaCompleta[], hoje = todayISO()): Projecao {
  const atual = kpiLucro(vendas, { inicio: periodoMesAtual(hoje).inicio, fim: hoje }).toNumber()
  const ritmoDia = kpiLucro(vendas, { inicio: somarDias(hoje, -29), fim: hoje }).toNumber() / 30
  // Hoje já está (ou não) nas vendas; o que falta são os dias seguintes.
  const diasRestantes = ultimoDia(hoje) - diaDoMes(hoje)
  const resto = Math.max(0, ritmoDia) * diasRestantes
  return { ruim: r2(atual + resto * 0.5), provavel: r2(atual + resto), bom: r2(atual + resto * 1.5), ritmoDia: r2(ritmoDia), diasRestantes }
}

/* ---------- 4. Ponto de equilíbrio ---------- */
export interface PontoEquilibrio {
  fixas: number
  lucro: number
  cobertura: number
  /** Dia (AAAA-MM-DD) em que o lucro do mês passou das contas fixas; null se ainda não passou. */
  passouEm: string | null
  falta: number
  aparelhos: number | null
}

export function pontoDeEquilibrio(e: { vendas: VendaCompleta[]; contasPagar: ContaPagar[]; margemMedia: number | null; hoje?: string }): PontoEquilibrio | null {
  const hoje = e.hoje ?? todayISO()
  const fixas = totalFixasPorMes(e.contasPagar).total.toNumber()
  if (!(fixas > 0)) return null
  const mes = periodoMesAtual(hoje)
  const doMes = vendasNoPeriodo(e.vendas, { inicio: mes.inicio, fim: hoje }).slice().sort((a, b) => a.data_venda.localeCompare(b.data_venda) || a.created_at.localeCompare(b.created_at))
  let acumulado = 0
  let passouEm: string | null = null
  for (const v of doMes) {
    acumulado += kpiLucro([v]).toNumber()
    if (!passouEm && acumulado >= fixas) passouEm = v.data_venda
  }
  const lucro = r2(acumulado)
  if (passouEm && lucro < fixas) passouEm = null
  const falta = r2(Math.max(0, fixas - lucro))
  return { fixas, lucro, cobertura: Math.max(0, lucro / fixas), passouEm, falta, aparelhos: e.margemMedia && e.margemMedia > 0 ? Math.ceil(falta / e.margemMedia) : null }
}

/* ---------- 5. Giro do capital ---------- */
export interface GiroCapital {
  /** Custo do que foi vendido no mês ÷ dinheiro parado no estoque hoje (vezes). null sem estoque. */
  giro: number | null
  custoVendidoMes: number
  capitalEstoque: number
  /** Média de dias da compra à venda, dos vendidos no mês (null sem venda com data de compra). */
  diasMedios: number | null
  vendidosMes: number
}

export function giroDoCapital(e: { vendas: VendaCompleta[]; aparelhos: Aparelho[]; hoje?: string }): GiroCapital {
  const hoje = e.hoje ?? todayISO()
  const mes = { inicio: periodoMesAtual(hoje).inicio, fim: hoje }
  // Só o dinheiro seu: aparelho consignado (custo zero no estoque) não entra nem no vendido nem no parado.
  const custoVendidoMes = r2(
    vendasNoPeriodo(e.vendas, mes).reduce(
      (t, v) => t + (v.itens ?? []).reduce((s, i) => (i.aparelho_id && (custoDe(i.aparelho) ?? 1) > 0 ? s + Number(i.custo_unitario_snapshot ?? 0) * (i.quantidade || 1) : s), 0),
      0,
    ),
  )
  const capitalEstoque = r2(e.aparelhos.filter((a) => a.status === 'em_estoque' || a.status === 'reservado').reduce((t, a) => t + (custoDe(a) ?? 0), 0))
  const itens = itensVendidos(e.vendas, mes)
  const comDias = itens.filter((i) => i.dias !== null)
  return {
    giro: capitalEstoque > 0 ? Math.round((custoVendidoMes / capitalEstoque) * 100) / 100 : null,
    custoVendidoMes,
    capitalEstoque,
    diasMedios: comDias.length ? Math.round(comDias.reduce((t, i) => t + i.dias!, 0) / comDias.length) : null,
    vendidosMes: itens.length,
  }
}

/* ---------- 6. Margem real × estimada ---------- */
export interface MargemComparada {
  itens: (ItemVendido & { estimado: number; diferenca: number })[]
  mediaReal: number
  mediaEstimada: number
  /** Fração dos aparelhos em que o lucro real ficou igual ou acima do esperado. */
  acerto: number
  semEstimativa: number
}

export function margemRealVsEstimada(vendas: VendaCompleta[], periodo: PeriodoFiltro): MargemComparada | null {
  // Consignado fica fora: o lucro dele é a comissão, não dá para comparar com preço sugerido − custo.
  const todos = itensVendidos(vendas, periodo).filter((i) => !i.consignado)
  const com = todos.filter((i): i is ItemVendido & { estimado: number } => i.estimado !== null).map((i) => ({ ...i, diferenca: r2(i.lucro - i.estimado) }))
  if (!com.length) return todos.length ? { itens: [], mediaReal: 0, mediaEstimada: 0, acerto: 0, semEstimativa: todos.length } : null
  const media = (xs: number[]) => r2(xs.reduce((t, x) => t + x, 0) / xs.length)
  return {
    itens: com.sort((a, b) => a.diferenca - b.diferenca),
    mediaReal: media(com.map((i) => i.lucro)),
    mediaEstimada: media(com.map((i) => i.estimado)),
    acerto: com.filter((i) => i.diferenca >= 0).length / com.length,
    semEstimativa: todos.length - com.length,
  }
}

/* ---------- 9. Ranking do mês ---------- */
export interface RankingMes {
  maiorLucro: ItemVendido | null
  maisRapido: ItemVendido | null
  maisLento: ItemVendido | null
  total: number
}

export function rankingDoMes(vendas: VendaCompleta[], periodo: PeriodoFiltro): RankingMes {
  const itens = itensVendidos(vendas, periodo)
  const comDias = itens.filter((i) => i.dias !== null)
  const por = <T,>(xs: T[], f: (x: T) => number, maior: boolean) => xs.reduce<T | null>((m, x) => (m === null || (maior ? f(x) > f(m) : f(x) < f(m)) ? x : m), null)
  return {
    maiorLucro: por(itens, (i) => i.lucro, true),
    maisRapido: por(comDias, (i) => i.dias!, false),
    maisLento: comDias.length > 1 ? por(comDias, (i) => i.dias!, true) : null,
    total: itens.length,
  }
}

/* ---------- 11. Linha do tempo do mês ---------- */
export interface EventoMes {
  dia: string
  tipo: 'venda' | 'compra' | 'paga' | 'recebida' | 'consignado' | 'repasse' | 'devolvido'
  titulo: string
  valor: number | null
  /** Para abrir a tela certa. */
  link: string
}

export interface ConsignacaoMes {
  numero: number
  dono_nome: string
  entrada_em: string
  repassado_em: string | null
  repasse: number | null
  devolvido_em: string | null
  aparelho?: { nome: string } | null
}

const diaLocal = (s: string) => (s.length > 10 ? todayISO(new Date(s)) : s)

export function linhaDoTempoDoMes(e: {
  vendas: VendaCompleta[]
  aparelhos: Aparelho[]
  contasPagar: ContaPagar[]
  contasReceber: ContaReceber[]
  consignacoes?: ConsignacaoMes[]
  mes: PeriodoFiltro
}): EventoMes[] {
  const dentro = (d: string | null | undefined) => !!d && diaLocal(d) >= e.mes.inicio && diaLocal(d) <= e.mes.fim
  const ev: EventoMes[] = []
  for (const v of vendasNoPeriodo(e.vendas, e.mes)) {
    const nomes = (v.itens ?? []).map((i) => i.aparelho?.nome ?? i.acessorio?.nome).filter(Boolean)
    const valor = (v.itens ?? []).reduce((t, i) => t + Number(i.preco_unitario) * (i.quantidade || 1), 0)
    ev.push({ dia: v.data_venda, tipo: 'venda', titulo: `Venda: ${nomes.join(', ') || 'itens'}${v.cliente_nome ? ` para ${v.cliente_nome}` : ''}`, valor: r2(valor), link: '/vendas' })
  }
  for (const a of e.aparelhos) {
    // Consignado (custo zero) não é compra: aparece como "Consignado recebido".
    if (dentro(a.data_compra) && proprio(a)) ev.push({ dia: a.data_compra, tipo: 'compra', titulo: `Compra: ${a.nome}`, valor: custoDe(a)!, link: '/estoque/aparelhos' })
  }
  for (const c of e.contasPagar) {
    if (c.status === 'quitada' && dentro(c.data_pagamento)) ev.push({ dia: diaLocal(c.data_pagamento!), tipo: 'paga', titulo: `Conta paga: ${c.descricao}`, valor: Number(c.valor), link: '/financeiro/pagar' })
  }
  for (const c of e.contasReceber) {
    if (c.status === 'quitada' && dentro(c.data_recebimento)) ev.push({ dia: diaLocal(c.data_recebimento!), tipo: 'recebida', titulo: `Recebido: ${c.descricao}${c.cliente_nome ? ` (${c.cliente_nome})` : ''}`, valor: Number(c.valor), link: '/financeiro/receber' })
  }
  for (const c of e.consignacoes ?? []) {
    const cs = `CS-${String(c.numero).padStart(4, '0')}`
    if (dentro(c.entrada_em)) ev.push({ dia: diaLocal(c.entrada_em), tipo: 'consignado', titulo: `Consignado recebido (${cs}): ${c.aparelho?.nome ?? 'aparelho'} de ${c.dono_nome}`, valor: null, link: '/estoque/consignados' })
    if (dentro(c.repassado_em)) ev.push({ dia: diaLocal(c.repassado_em!), tipo: 'repasse', titulo: `Repasse feito a ${c.dono_nome} (${cs})`, valor: c.repasse, link: '/estoque/consignados' })
    if (dentro(c.devolvido_em)) ev.push({ dia: diaLocal(c.devolvido_em!), tipo: 'devolvido', titulo: `Devolvido a ${c.dono_nome} (${cs})`, valor: null, link: '/estoque/consignados' })
  }
  // Mais recente primeiro; no mesmo dia, a venda antes do resto.
  const ordem: EventoMes['tipo'][] = ['venda', 'recebida', 'repasse', 'compra', 'consignado', 'paga', 'devolvido']
  return ev.sort((a, b) => b.dia.localeCompare(a.dia) || ordem.indexOf(a.tipo) - ordem.indexOf(b.tipo))
}

/* ---------- 14. Prestação de contas da semana ---------- */
export interface Prestacao {
  semana: PeriodoFiltro
  /** true: semana que já fechou (no domingo, a prestação é da semana passada). */
  fechada: boolean
  entrou: number
  saiu: number
  lucroBruto: number
  contasPagas: number
  anuncios: number
  resultado: number
  comprados: number
  valorComprado: number
  vendidos: number
  diasMedios: number | null
  custoPorVenda: number | null
  estoqueQtd: number
  /** Aparelhos de terceiros no estoque agora (custo zero). */
  consignadosQtd: number
  estoqueValor: number
}

const ANUNCIO = /an[uú]ncio|tr[aá]fego|meta ads|facebook ads|instagram ads|impulsion/i

/** Semana da prestação: no domingo, a semana que acabou (domingo a sábado); nos outros dias, a semana atual até hoje. */
export function semanaDaPrestacao(hoje = todayISO(), anterior = false): { semana: PeriodoFiltro; fechada: boolean } {
  const d = new Date(Date.UTC(+hoje.slice(0, 4), +hoje.slice(5, 7) - 1, +hoje.slice(8, 10)))
  const domingo = somarDias(hoje, -d.getUTCDay())
  const ehDomingo = d.getUTCDay() === 0
  if (ehDomingo || anterior) {
    const ini = somarDias(domingo, -7)
    return { semana: { inicio: ini, fim: somarDias(ini, 6) }, fechada: true }
  }
  return { semana: { inicio: domingo, fim: hoje }, fechada: false }
}

export function prestacaoDeContas(e: { vendas: VendaCompleta[]; aparelhos: Aparelho[]; contasPagar: ContaPagar[]; contasReceber: ContaReceber[]; semana: PeriodoFiltro; fechada: boolean }): Prestacao {
  const s = e.semana
  const dentro = (d: string | null | undefined) => !!d && diaLocal(d) >= s.inicio && diaLocal(d) <= s.fim
  const vendasSemana = vendasNoPeriodo(e.vendas, s)
  const recebidoVendas = vendasSemana.reduce((t, v) => t + (v.pagamentos ?? []).reduce((u, p) => u + Number(p.valor) - Number(p.taxa_valor ?? 0), 0), 0)
  const recebidoContas = e.contasReceber.filter((c) => c.status === 'quitada' && dentro(c.data_recebimento) && !c.venda_id).reduce((t, c) => t + Number(c.valor), 0)
  const compras = e.aparelhos.filter((a) => dentro(a.data_compra) && proprio(a))
  const valorComprado = compras.reduce((t, a) => t + (custoDe(a) ?? 0), 0)
  const pagas = e.contasPagar.filter((c) => c.status === 'quitada' && dentro(c.data_pagamento))
  const contasPagas = pagas.reduce((t, c) => t + Number(c.valor), 0)
  const anuncios = pagas.filter((c) => ANUNCIO.test(`${c.descricao} ${c.categoria ?? ''}`)).reduce((t, c) => t + Number(c.valor), 0)
  const lucroBruto = kpiLucro(e.vendas, s).toNumber()
  const itens = itensVendidos(e.vendas, s)
  const comDias = itens.filter((i) => i.dias !== null)
  const noEstoque = e.aparelhos.filter((a) => a.status === 'em_estoque' || a.status === 'reservado')
  const emEstoque = noEstoque.filter(proprio)
  return {
    semana: s,
    fechada: e.fechada,
    entrou: r2(recebidoVendas + recebidoContas),
    saiu: r2(valorComprado + contasPagas),
    lucroBruto: r2(lucroBruto),
    contasPagas: r2(contasPagas),
    anuncios: r2(anuncios),
    resultado: r2(lucroBruto - contasPagas),
    comprados: compras.length,
    valorComprado: r2(valorComprado),
    vendidos: itens.length,
    diasMedios: comDias.length ? Math.round(comDias.reduce((t, i) => t + i.dias!, 0) / comDias.length) : null,
    custoPorVenda: anuncios > 0 && itens.length ? r2(anuncios / itens.length) : null,
    estoqueQtd: emEstoque.length,
    consignadosQtd: noEstoque.length - emEstoque.length,
    estoqueValor: r2(emEstoque.reduce((t, a) => t + (custoDe(a) ?? 0), 0)),
  }
}

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/\u00a0/g, ' ')
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

/** Texto pronto para copiar (WhatsApp ou para mandar ao Claude na prestação de contas). */
export function textoPrestacao(p: Prestacao): string {
  const linhas = [
    `Prestação de contas · ${ddmm(p.semana.inicio)} a ${ddmm(p.semana.fim)}${p.fechada ? '' : ' (semana em andamento)'}`,
    '',
    `Entrou: ${brl(p.entrou)}`,
    `Saiu: ${brl(p.saiu)} (compras ${brl(p.valorComprado)} + contas ${brl(p.contasPagas)})`,
    `Lucro bruto das vendas: ${brl(p.lucroBruto)}`,
    `Resultado (lucro bruto − contas pagas): ${brl(p.resultado)}`,
    '',
    `Aparelhos comprados: ${p.comprados}${p.comprados ? ` (${brl(p.valorComprado)})` : ''}`,
    `Aparelhos vendidos: ${p.vendidos}`,
    `Dias em estoque dos vendidos: ${p.diasMedios === null ? '—' : `${p.diasMedios} em média`}`,
    `Gasto com anúncio: ${brl(p.anuncios)}${p.custoPorVenda !== null ? ` · custo por venda ${brl(p.custoPorVenda)}` : ''}`,
    `Estoque agora: ${p.estoqueQtd} ${p.estoqueQtd === 1 ? 'aparelho' : 'aparelhos'} (${brl(p.estoqueValor)} de custo)${p.consignadosQtd ? ` + ${p.consignadosQtd} ${p.consignadosQtd === 1 ? 'consignado' : 'consignados'}` : ''}`,
  ]
  return linhas.join('\n')
}
