import type Decimal from 'decimal.js'
import { calcularMargemVenda, custoTotalAparelho, diasEntre, todayISO } from './calculations'
import { somar, toMoney } from './money'
import type { Acessorio, Aparelho, VendaCompleta } from '../types/domain'
import { modeloDoAparelho } from './integracoes'

/**
 * KPIs do dashboard, todos derivados aqui a partir de vendas/aparelhos —
 * nenhuma fórmula duplicada em página/componente. Venda é a fonte da
 * verdade pra tudo que envolve dinheiro (ver 0018/0019); aparelho isolado só
 * entra pra capital parado em estoque e alerta de item parado.
 */

export interface PeriodoFiltro {
  inicio: string
  fim: string
}

export function periodoMesAtual(referencia = todayISO()): PeriodoFiltro {
  const [ano, mes] = referencia.split('-')
  const inicio = `${ano}-${mes}-01`
  const ultimoDia = new Date(Number(ano), Number(mes), 0).getDate()
  const fim = `${ano}-${mes}-${String(ultimoDia).padStart(2, '0')}`
  return { inicio, fim }
}

export function periodoMesAnterior(referencia = todayISO()): PeriodoFiltro {
  const [anoStr, mesStr] = referencia.split('-')
  const ano = Number(anoStr)
  const mes = Number(mesStr)
  const mesAnterior = mes === 1 ? 12 : mes - 1
  const anoAnterior = mes === 1 ? ano - 1 : ano
  return periodoMesAtual(`${anoAnterior}-${String(mesAnterior).padStart(2, '0')}-01`)
}

/** Semana corrente (domingo a sábado) contendo a data de referência. */
export function periodoSemanaAtual(referencia = todayISO()): PeriodoFiltro {
  const data = new Date(`${referencia}T00:00:00`)
  const domingo = new Date(data)
  domingo.setDate(data.getDate() - data.getDay())
  const sabado = new Date(domingo)
  sabado.setDate(domingo.getDate() + 6)
  return { inicio: domingo.toISOString().slice(0, 10), fim: sabado.toISOString().slice(0, 10) }
}

export function dentroDoPeriodo(dataISO: string, periodo?: PeriodoFiltro): boolean {
  if (!periodo) return true
  return dataISO >= periodo.inicio && dataISO <= periodo.fim
}

export function vendasNoPeriodo(vendas: VendaCompleta[], periodo?: PeriodoFiltro): VendaCompleta[] {
  return vendas.filter((v) => v.status === 'concluida' && dentroDoPeriodo(v.data_venda, periodo))
}

export function margemDaVenda(venda: VendaCompleta): Decimal {
  return calcularMargemVenda({
    itens: venda.itens.map((item) => ({
      precoUnitario: item.preco_unitario,
      custoUnitario: item.custo_unitario_snapshot,
      quantidade: item.quantidade,
    })),
    pagamentos: venda.pagamentos.map((p) => ({ valor: p.valor, taxaPct: p.taxa_pct })),
    tradeIns: venda.tradeIn ? [{ valorAvaliacao: venda.tradeIn.valor_avaliacao }] : [],
    comissaoVendedorValor: venda.comissao_vendedor_valor,
  }).margemVenda
}

/** KPI — lucro líquido (margem somada) das vendas concluídas no período. */
export function kpiLucro(vendas: VendaCompleta[], periodo?: PeriodoFiltro): Decimal {
  return somar(vendasNoPeriodo(vendas, periodo).map((v) => margemDaVenda(v)))
}

export function kpiReceitaTotal(vendas: VendaCompleta[], periodo?: PeriodoFiltro): Decimal {
  return somar(
    vendasNoPeriodo(vendas, periodo).flatMap((v) => v.itens.map((i) => toMoney(i.preco_unitario).times(i.quantidade))),
  )
}

export function kpiTicketMedio(vendas: VendaCompleta[], periodo?: PeriodoFiltro): Decimal {
  const doPeriodo = vendasNoPeriodo(vendas, periodo)
  if (doPeriodo.length === 0) return toMoney(0)
  return kpiReceitaTotal(vendas, periodo).dividedBy(doPeriodo.length)
}

/** KPI — variação % do lucro do mês vs. mês anterior (null se o mês anterior não teve lucro). */
export function kpiVariacaoLucroMesAnterior(vendas: VendaCompleta[], referencia = todayISO()): number | null {
  const mesAtual = kpiLucro(vendas, periodoMesAtual(referencia))
  const mesAnterior = kpiLucro(vendas, periodoMesAnterior(referencia))
  if (mesAnterior.isZero()) return null
  return mesAtual.minus(mesAnterior).dividedBy(mesAnterior.abs()).toNumber()
}

/** KPI — giro de estoque: média de dias entre compra e venda, só itens serializados (aparelhos). */
export function kpiGiroEstoqueMedio(vendas: VendaCompleta[]): number {
  const dias: number[] = []
  for (const venda of vendas) {
    if (venda.status !== 'concluida') continue
    for (const item of venda.itens) {
      if (!item.aparelho?.data_compra) continue
      const d = diasEntre(item.aparelho.data_compra, venda.data_venda)
      if (Number.isFinite(d)) dias.push(d)
    }
  }
  if (dias.length === 0) return 0
  return dias.reduce((a, b) => a + b, 0) / dias.length
}

export interface CapitalParado {
  aparelhos: Decimal
  acessorios: Decimal
  total: Decimal
}

/** KPI — capital preso em estoque (aparelhos em_estoque/reservado + acessórios), não realizado ainda. */
export function kpiCapitalPresoEmEstoque(aparelhos: Aparelho[], acessorios: Acessorio[]): CapitalParado {
  const emEstoque = aparelhos.filter((a) => a.status === 'em_estoque' || a.status === 'reservado')
  const valorAparelhos = somar(emEstoque.map((a) => custoTotalAparelho(a)))
  const valorAcessorios = somar(acessorios.map((a) => toMoney(a.custo_unitario).times(a.quantidade_estoque)))
  return { aparelhos: valorAparelhos, acessorios: valorAcessorios, total: valorAparelhos.plus(valorAcessorios) }
}

/**
 * KPI — total investido desde sempre, não só o que ainda está parado em
 * estoque: soma o custo de TODO aparelho já cadastrado (qualquer status —
 * vendido, baixado, perdido, tanto faz; o dinheiro já saiu do bolso quando
 * foi comprado) + acessórios ainda em estoque (custo atual) + acessórios já
 * vendidos (custo congelado no momento da venda, via custo_unitario_snapshot
 * — o único jeito de recuperar isso depois que a unidade saiu do estoque,
 * já que o cadastro de acessório só guarda a quantidade que resta).
 */
export function kpiCapitalTotalInvestido(aparelhos: Aparelho[], acessorios: Acessorio[], vendas: VendaCompleta[]): Decimal {
  const totalAparelhos = somar(aparelhos.map((a) => custoTotalAparelho(a)))
  const totalAcessoriosEmEstoque = somar(acessorios.map((a) => toMoney(a.custo_unitario).times(a.quantidade_estoque)))
  const totalAcessoriosVendidos = somar(
    vendas.flatMap((v) =>
      v.itens.filter((i) => i.acessorio_id).map((i) => toMoney(i.custo_unitario_snapshot).times(i.quantidade)),
    ),
  )
  return totalAparelhos.plus(totalAcessoriosEmEstoque).plus(totalAcessoriosVendidos)
}

export interface MargemPorModelo {
  key: string
  nome: string
  margem_media: number
  quantidade: number
  /** Data da venda mais recente desse modelo/produto (YYYY-MM-DD). */
  ultima_venda: string
}

/**
 * KPI — margem média (%) por modelo de aparelho / nome de acessório, dos
 * itens já vendidos. Margem por item ignora taxa de pagamento e comissão
 * (atributos da venda inteira, não do item) — é um ranking de produto, não
 * o cálculo de margem final da venda (esse é `calcularMargemVenda`).
 */
export function kpiMargemPorModelo(vendas: VendaCompleta[]): MargemPorModelo[] {
  const grupos = new Map<string, { nome: string; margens: number[]; ultima: string; ultimaCriada: string }>()
  for (const venda of vendas) {
    if (venda.status !== 'concluida') continue
    for (const item of venda.itens) {
      if (toMoney(item.preco_unitario).isZero()) continue
      // Mesmo modelo escrito de jeitos diferentes ("IPHONE 14", "iPhone 14", "iPhone 14 Preto" + "Normal")
      // vira uma linha só (pedido do Pedro, 24/12/2026: a lista estava grande e repetida).
      const nome = item.aparelho
        ? modeloDoAparelho(item.aparelho) || 'Aparelho sem modelo'
        : (item.acessorio?.nome ?? 'Item removido').trim()
      const key = `${item.aparelho ? 'aparelho' : 'acessorio'}:${nome.toLocaleLowerCase('pt-BR')}`
      const margemPct = toMoney(item.preco_unitario).minus(item.custo_unitario_snapshot).dividedBy(item.preco_unitario).toNumber()
      const grupo = grupos.get(key) ?? { nome, margens: [], ultima: '', ultimaCriada: '' }
      grupo.margens.push(margemPct)
      const criada = venda.created_at ?? ''
      if (venda.data_venda > grupo.ultima || (venda.data_venda === grupo.ultima && criada > grupo.ultimaCriada)) {
        grupo.ultima = venda.data_venda
        grupo.ultimaCriada = criada
      }
      grupos.set(key, grupo)
    }
  }
  return [...grupos.entries()]
    .map(([key, { nome, margens, ultima, ultimaCriada }]) => ({
      key,
      nome,
      margem_media: margens.reduce((a, b) => a + b, 0) / margens.length,
      quantidade: margens.length,
      ultima_venda: ultima,
      ordem: `${ultima}|${ultimaCriada}`,
    }))
    // Pedido do Pedro (23/12/2026): o que vendeu mais recentemente aparece primeiro.
    .sort((a, b) => (a.ordem < b.ordem ? 1 : a.ordem > b.ordem ? -1 : b.margem_media - a.margem_media))
    .map(({ ordem: _ordem, ...resto }) => resto)
}

/** KPI — aparelhos em estoque/reservado além do prazo (próprio ou padrão da loja). */
export function kpiAparelhosParados(aparelhos: Aparelho[], diasLimitePadrao: number, hojeISO = todayISO()): Aparelho[] {
  return aparelhos.filter((a) => {
    if (a.status !== 'em_estoque' && a.status !== 'reservado') return false
    const limite = a.dias_planejados ?? diasLimitePadrao
    return diasEntre(a.data_compra, hojeISO) > limite
  })
}

export interface SemanaDoMes {
  inicio: string
  fim: string
  lucro: number
  vendas: number
  atual: boolean
}

/**
 * O lucro bruto do mês semana a semana (domingo a sábado, cortado no começo e no fim do mês): a soma
 * das semanas dá exatamente o lucro do mês. Semanas que ainda não começaram ficam de fora, a não ser
 * que já tenham venda lançada.
 */
export function semanasDoMes(vendas: VendaCompleta[], hojeISO = todayISO()): SemanaDoMes[] {
  const mes = periodoMesAtual(hojeISO)
  const ultimo = Number(mes.fim.slice(8, 10))
  const prefixo = mes.inicio.slice(0, 8)
  const semanas: SemanaDoMes[] = []
  let dia = 1
  while (dia <= ultimo) {
    const inicio = `${prefixo}${String(dia).padStart(2, '0')}`
    const diaDaSemana = new Date(`${inicio}T12:00:00`).getDay()
    const fimDia = Math.min(ultimo, dia + (6 - diaDaSemana))
    const fim = `${prefixo}${String(fimDia).padStart(2, '0')}`
    const periodo = { inicio, fim }
    const n = vendasNoPeriodo(vendas, periodo).length
    if (inicio <= hojeISO || n > 0) {
      semanas.push({ inicio, fim, lucro: kpiLucro(vendas, periodo).toNumber(), vendas: n, atual: hojeISO >= inicio && hojeISO <= fim })
    }
    dia = fimDia + 1
  }
  return semanas
}

/** Data da última venda concluída, ou null. */
export function ultimaVendaConcluida(vendas: VendaCompleta[]): string | null {
  let ultima: string | null = null
  for (const v of vendas) if (v.status === 'concluida' && (!ultima || v.data_venda > ultima)) ultima = v.data_venda
  return ultima
}

/** Quanto custaram os aparelhos e acessórios vendidos no período (vendas concluídas). */
export function custoVendido(vendas: VendaCompleta[], periodo?: PeriodoFiltro): number {
  return vendasNoPeriodo(vendas, periodo).reduce(
    (t, v) => t + v.itens.reduce((s, i) => s + Number(i.custo_unitario_snapshot ?? 0) * (i.quantidade || 1), 0),
    0,
  )
}
