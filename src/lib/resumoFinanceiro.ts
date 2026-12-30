import Decimal from 'decimal.js'
import { custoTotalAparelho, diasEntre, todayISO } from './calculations'
import { dentroDoPeriodo, kpiLucro, margemDaVenda, vendasNoPeriodo, type PeriodoFiltro } from './dashboard'
import { kpiFluxoCaixa } from './financeiro'
import { somar, toMoney } from './money'
import type { Aparelho, Configuracoes, ContaPagar, ContaReceber, Retirada, VendaCompleta } from '../types/domain'

/**
 * Financeiro completo (pedido do Pedro, 24/12/2026). Todas as contas do Resumo
 * e do relatório em PDF saem daqui, para a tela e o PDF nunca discordarem.
 *
 * Regras:
 * - Caixa: o que tinha no dia do "caixa inicial" + tudo o que entrou − tudo o que saiu − retiradas, até hoje.
 * - Lucro líquido real do mês: lucro das vendas (já sem custo, taxa da maquininha e comissão) − despesas pagas no mês.
 *   Retirada NÃO é despesa: é o Pedro tirando o lucro, sai do caixa e não do lucro.
 * - Divisão do lucro: as porcentagens que o Pedro definir, sobre o lucro líquido do mês.
 * - Reserva de garantia: valor fixo por aparelho vendido, menos o que foi pago com categoria "Garantia".
 */

export const CATEGORIA_GARANTIA = /garantia/i

export interface ResumoMes {
  periodo: PeriodoFiltro
  entradas: { vendas: Decimal; recebimentos: Decimal; total: Decimal }
  /** repasses: o que foi pago aos donos de aparelhos consignados (sai do caixa, mas não é despesa: o repasse já é o custo da venda). */
  saidas: { compras: Decimal; contasPagas: Decimal; comissoes: Decimal; repasses: Decimal; total: Decimal }
  retiradas: Decimal
  /** Entrou − saiu − retiradas, só deste mês. */
  saldoMes: Decimal
  lucroVendas: Decimal
  despesas: Decimal
  lucroLiquido: Decimal
  meta: Decimal
  /** 0 a 100+ (pode passar de 100). null quando não há meta. */
  pctMeta: number | null
  qtdVendas: number
  aparelhosVendidos: number
}

export interface EntradaFinanceiro {
  vendas: VendaCompleta[]
  contasPagar: ContaPagar[]
  contasReceber: ContaReceber[]
  aparelhos: Aparelho[]
  retiradas: Retirada[]
  config: Partial<Configuracoes>
  /** Repasses pagos a donos de aparelhos consignados (0052): valor e data do Pix. */
  repasses?: { valor: number; data: string }[]
}

function repassesNo(e: EntradaFinanceiro, periodo: PeriodoFiltro): Decimal {
  return somar((e.repasses ?? []).filter((r) => dentroDoPeriodo(r.data, periodo)).map((r) => r.valor))
}

function retiradasNo(retiradas: Retirada[], periodo: PeriodoFiltro): Decimal {
  return somar(retiradas.filter((r) => dentroDoPeriodo(r.data, periodo)).map((r) => r.valor))
}

function aparelhosVendidosNo(vendas: VendaCompleta[], periodo: PeriodoFiltro): number {
  return vendasNoPeriodo(vendas, periodo).reduce((n, v) => n + v.itens.filter((i) => i.aparelho_id).length, 0)
}

export function resumoDoMes(e: EntradaFinanceiro, periodo: PeriodoFiltro): ResumoMes {
  const fluxo = kpiFluxoCaixa(e.vendas, e.contasReceber, e.contasPagar, periodo, e.aparelhos)
  const retiradas = retiradasNo(e.retiradas, periodo)
  const repasses = repassesNo(e, periodo)
  const lucroVendas = kpiLucro(e.vendas, periodo)
  const despesas = somar(
    e.contasPagar
      .filter((c) => c.status === 'quitada' && c.data_pagamento && dentroDoPeriodo(c.data_pagamento, periodo))
      .map((c) => c.valor),
  )
  const lucroLiquido = lucroVendas.minus(despesas)
  const meta = toMoney(e.config.meta_mensal_lucro ?? 0)
  return {
    periodo,
    entradas: { vendas: fluxo.detalhe.vendas, recebimentos: fluxo.detalhe.recebimentos, total: fluxo.entrou },
    saidas: { compras: fluxo.detalhe.compras, contasPagas: fluxo.detalhe.contasPagas, comissoes: fluxo.detalhe.comissoes, repasses, total: fluxo.saiu.plus(repasses) },
    retiradas,
    saldoMes: fluxo.saldo.minus(repasses).minus(retiradas),
    lucroVendas,
    despesas,
    lucroLiquido,
    meta,
    pctMeta: meta.greaterThan(0) ? lucroLiquido.dividedBy(meta).times(100).toDecimalPlaces(0).toNumber() : null,
    qtdVendas: vendasNoPeriodo(e.vendas, periodo).length,
    aparelhosVendidos: aparelhosVendidosNo(e.vendas, periodo),
  }
}

export interface CaixaAtual {
  inicial: Decimal
  desde: string
  entrou: Decimal
  saiu: Decimal
  retiradas: Decimal
  saldo: Decimal
}

/** null enquanto o Pedro não informar quanto tinha no caixa e em que dia. */
export function caixaAtual(e: EntradaFinanceiro, hoje = todayISO()): CaixaAtual | null {
  const inicial = e.config.caixa_inicial
  const desde = e.config.caixa_inicial_data
  if (inicial === null || inicial === undefined || !desde) return null
  const periodo = { inicio: desde, fim: hoje }
  const fluxo = kpiFluxoCaixa(e.vendas, e.contasReceber, e.contasPagar, periodo, e.aparelhos)
  const retiradas = retiradasNo(e.retiradas, periodo)
  const repasses = repassesNo(e, periodo)
  const ini = toMoney(inicial)
  return { inicial: ini, desde, entrou: fluxo.entrou, saiu: fluxo.saiu.plus(repasses), retiradas, saldo: ini.plus(fluxo.saldo).minus(repasses).minus(retiradas) }
}

/** Primeiro dia do mês de uma data (YYYY-MM-DD → YYYY-MM-01). O caixa sempre parte do dia 1º (pedido do Pedro, 24/12/2026). */
export function diaPrimeiro(iso: string): string {
  return `${iso.slice(0, 7)}-01`
}

/** Dia anterior (YYYY-MM-DD). */
function diaAnterior(iso: string): string {
  const [ano, mes, dia] = iso.split('-').map(Number)
  const d = new Date(Date.UTC(ano!, mes! - 1, dia! - 1))
  return d.toISOString().slice(0, 10)
}

/**
 * Saldo do caixa no começo de um dia: o saldo informado mais tudo o que entrou e saiu antes desse dia.
 * null se o caixa não foi informado ou se o dia é anterior ao saldo informado.
 */
export function caixaNoComecoDoDia(e: EntradaFinanceiro, dia: string): Decimal | null {
  const inicial = e.config.caixa_inicial
  const desde = e.config.caixa_inicial_data
  if (inicial === null || inicial === undefined || !desde || dia < desde) return null
  const ini = toMoney(inicial)
  if (dia === desde) return ini
  const periodo = { inicio: desde, fim: diaAnterior(dia) }
  const fluxo = kpiFluxoCaixa(e.vendas, e.contasReceber, e.contasPagar, periodo, e.aparelhos)
  return ini.plus(fluxo.saldo).minus(repassesNo(e, periodo)).minus(retiradasNo(e.retiradas, periodo))
}

// Divisão do lucro em duas partes: reinvestir na loja e o salário do Pedro (bezerros saiu da plataforma,
// pedido de 30/12/2026; a % antiga de bezerros, se havia, volta para "reinvestir").
export interface DivisaoLucro {
  reinvestir: Decimal
  pessoal: Decimal
  pcts: { reinvestir: number; pessoal: number }
  /** false quando as porcentagens não somam 100. */
  fechaEm100: boolean
  /** Lucro do mês zero ou negativo: não há o que dividir. */
  semLucro: boolean
}

export function pctsDivisao(config: Partial<Configuracoes>): { reinvestir: number; pessoal: number } | null {
  const r = config.divisao_reinvestir_pct
  const b = config.divisao_bezerros_pct
  const p = config.divisao_pessoal_pct
  if (r == null || p == null) return null
  return { reinvestir: Number(r) + Number(b ?? 0), pessoal: Number(p) }
}

export function divisaoDoLucro(lucroLiquido: Decimal, config: Partial<Configuracoes>): DivisaoLucro | null {
  const pcts = pctsDivisao(config)
  if (!pcts) return null
  const base = lucroLiquido.greaterThan(0) ? lucroLiquido : new Decimal(0)
  const parte = (pct: number) => base.times(pct).dividedBy(100).toDecimalPlaces(2)
  const reinvestir = parte(pcts.reinvestir)
  // O que sobrar do arredondamento vai para o pessoal, para a soma bater com o lucro.
  const soma = pcts.reinvestir + pcts.pessoal
  const pessoal = Math.abs(soma - 100) < 0.001 ? base.minus(reinvestir) : parte(pcts.pessoal)
  return { reinvestir, pessoal, pcts, fechaEm100: Math.abs(soma - 100) < 0.001, semLucro: !lucroLiquido.greaterThan(0) }
}

/* ---------- Salário do Pedro (pedido de 30/12/2026) ---------- */

export interface SalarioSugerido {
  /** Lucro líquido médio dos últimos meses fechados (lucro das vendas − gastos da loja). */
  lucroMedio: Decimal
  mesesUsados: number
  /** % do lucro que a plataforma sugere como salário, pela faixa de lucro. */
  pctSugerido: number
  /** % em uso: a que o Pedro definiu, ou a sugerida. */
  pct: number
  definidoPeloPedro: boolean
  /** Salário mensal: lucro médio × %, arredondado para baixo de 10 em 10. */
  salario: Decimal
  /** O que volta para a loja todo mês. */
  reinvestir: Decimal
  /** Este mês, até hoje. */
  lucroMes: Decimal
  retiradoMes: Decimal
  /** Quanto já dá para tirar agora neste mês (sem passar do salário). */
  podeTirarAgora: Decimal
}

/**
 * Faixas da sugestão: com lucro pequeno, a loja precisa de quase tudo de volta para crescer o estoque;
 * conforme o lucro sobe, a parte do Pedro sobe. Até R$ 2.000/mês: 20%; até R$ 5.000: 30%; acima: 40%.
 */
export function pctSalarioPorFaixa(lucroMedio: number): number {
  if (lucroMedio <= 2000) return 20
  if (lucroMedio <= 5000) return 30
  return 40
}

export function salarioSugerido(e: EntradaFinanceiro, hoje = todayISO()): SalarioSugerido {
  const [a, m] = hoje.split('-').map(Number) as [number, number]
  const periodoDe = (ano: number, mes: number): PeriodoFiltro => {
    const fim = new Date(Date.UTC(ano, mes, 0)).toISOString().slice(0, 10)
    return { inicio: `${ano}-${String(mes).padStart(2, '0')}-01`, fim }
  }
  const lucros: Decimal[] = []
  for (let i = 1; i <= 3; i++) {
    const total = a * 12 + (m - 1) - i
    const p = periodoDe(Math.floor(total / 12), (total % 12) + 1)
    const r = resumoDoMes(e, p)
    if (r.qtdVendas > 0 || r.despesas.greaterThan(0)) lucros.push(r.lucroLiquido)
  }
  const lucroMedio = lucros.length ? somar(lucros).dividedBy(lucros.length).toDecimalPlaces(2) : new Decimal(0)
  const pctSugerido = pctSalarioPorFaixa(lucroMedio.toNumber())
  const definido = e.config.divisao_pessoal_pct
  const pct = definido != null ? Number(definido) : pctSugerido
  const base = Decimal.max(0, lucroMedio)
  const salario = base.times(pct).dividedBy(100).dividedBy(10).floor().times(10)
  const atual = resumoDoMes(e, { inicio: `${a}-${String(m).padStart(2, '0')}-01`, fim: hoje })
  const parteMes = Decimal.max(0, atual.lucroLiquido).times(pct).dividedBy(100).toDecimalPlaces(2)
  const limite = salario.greaterThan(0) ? Decimal.min(parteMes, salario) : parteMes
  return {
    lucroMedio,
    mesesUsados: lucros.length,
    pctSugerido,
    pct,
    definidoPeloPedro: definido != null,
    salario,
    reinvestir: base.minus(salario),
    lucroMes: atual.lucroLiquido,
    retiradoMes: atual.retiradas,
    podeTirarAgora: Decimal.max(0, limite.minus(atual.retiradas)),
  }
}

export interface ReservaGarantia {
  porAparelho: Decimal
  desde: string | null
  aparelhosVendidos: number
  acumulado: Decimal
  usado: Decimal
  saldo: Decimal
  /** Quanto separar pelas vendas do mês escolhido. */
  separarNoMes: Decimal
  /** Reserva em % do lucro de cada aparelho; null quando é valor fixo. */
  pct: number | null
}

export function reservaGarantia(e: EntradaFinanceiro, periodoMes: PeriodoFiltro, hoje = todayISO()): ReservaGarantia | null {
  const valor = e.config.reserva_garantia_por_aparelho
  const pct = Number(e.config.reserva_garantia_pct ?? 0)
  const temPct = pct > 0
  if (!temPct && (valor === null || valor === undefined || Number(valor) <= 0)) return null
  const desde = e.config.reserva_garantia_desde ?? null
  const periodo = { inicio: desde ?? '0000-01-01', fim: hoje }
  const vendidos = aparelhosVendidosNo(e.vendas, periodo)
  // Em %: cada venda com aparelho separa a % do lucro dela (venda sem lucro não separa nada).
  const separarPct = (p: PeriodoFiltro) =>
    somar(vendasNoPeriodo(e.vendas, p).filter((v) => v.itens.some((i) => i.aparelho_id)).map((v) => Decimal.max(0, margemDaVenda(v)).times(pct).div(100).toDecimalPlaces(2)))
  const acumulado = temPct ? separarPct(periodo) : toMoney(valor!).times(vendidos)
  const porAparelho = temPct ? (vendidos > 0 ? acumulado.div(vendidos).toDecimalPlaces(2) : new Decimal(0)) : toMoney(valor!)
  const usado = somar(
    e.contasPagar
      .filter((c) => c.status === 'quitada' && c.data_pagamento && dentroDoPeriodo(c.data_pagamento, periodo) && CATEGORIA_GARANTIA.test(c.categoria ?? ''))
      .map((c) => c.valor),
  )
  return {
    porAparelho,
    desde,
    aparelhosVendidos: vendidos,
    acumulado,
    usado,
    saldo: acumulado.minus(usado),
    separarNoMes: temPct ? separarPct(periodoMes) : porAparelho.times(aparelhosVendidosNo(e.vendas, periodoMes)),
    pct: temPct ? pct : null,
  }
}

export interface ItemParado {
  id: string
  nome: string
  dias: number
  custo: Decimal
  /** % do capital da loja (caixa + estoque) preso neste aparelho. null sem caixa informado. */
  pctCapital: number | null
}

export interface DinheiroParado {
  total: Decimal
  quantidade: number
  mediaDias: number
  itens: ItemParado[]
  /** Aparelhos acima de 30% do capital (regra do Pedro: nunca mais de 30% do caixa num aparelho só). */
  acimaDe30: ItemParado[]
  capital: Decimal | null
}

export const LIMITE_POR_APARELHO_PCT = 30

export function dinheiroParado(aparelhos: Aparelho[], caixa: CaixaAtual | null, hoje = todayISO()): DinheiroParado {
  // Custo zero (aparelho consignado, de terceiro) não é dinheiro seu parado.
  const emEstoque = aparelhos.filter((a) => (a.status === 'em_estoque' || a.status === 'reservado') && custoTotalAparelho(a).greaterThan(0))
  const total = somar(emEstoque.map((a) => custoTotalAparelho(a)))
  const capital = caixa ? caixa.saldo.plus(total) : null
  const itens = emEstoque
    .map((a) => {
      const custo = custoTotalAparelho(a)
      return {
        id: a.id,
        nome: (a.nome || a.modelo || 'Aparelho').trim(),
        dias: a.data_compra ? diasEntre(a.data_compra, hoje) : 0,
        custo,
        pctCapital: capital && capital.greaterThan(0) ? custo.dividedBy(capital).times(100).toDecimalPlaces(0).toNumber() : null,
      }
    })
    .sort((x, y) => y.dias - x.dias || y.custo.comparedTo(x.custo))
  return {
    total,
    quantidade: itens.length,
    mediaDias: itens.length ? Math.round(itens.reduce((s, i) => s + i.dias, 0) / itens.length) : 0,
    itens,
    acimaDe30: itens.filter((i) => i.pctCapital !== null && i.pctCapital > LIMITE_POR_APARELHO_PCT),
    capital,
  }
}

/** Quanto as contas fixas somam por mês (a última de cada série). */
export function totalFixasPorMes<T extends { recorrente?: boolean; serie_id?: string | null; status: string; valor: number; data_vencimento: string }>(
  contas: T[],
): { quantidade: number; total: Decimal } {
  const ultimaDaSerie = new Map<string, T>()
  for (const c of contas) {
    if (!c.recorrente || !c.serie_id) continue
    const atual = ultimaDaSerie.get(c.serie_id)
    if (!atual || c.data_vencimento > atual.data_vencimento) ultimaDaSerie.set(c.serie_id, c)
  }
  const ativas = [...ultimaDaSerie.values()].filter((c) => c.status !== 'cancelada')
  return { quantidade: ativas.length, total: somar(ativas.map((c) => c.valor)) }
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

export function nomeDoMes(periodo: PeriodoFiltro): string {
  const [ano, mes] = periodo.inicio.split('-')
  return `${MESES[Number(mes) - 1]} de ${ano}`
}

/** Mês anterior/seguinte a partir do primeiro dia (YYYY-MM-01). */
export function mesVizinho(inicio: string, delta: number): string {
  const [ano, mes] = inicio.split('-').map(Number)
  const d = new Date(ano!, mes! - 1 + delta, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
}
