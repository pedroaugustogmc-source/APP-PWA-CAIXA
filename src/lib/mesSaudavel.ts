import { kpiLucro, vendasNoPeriodo, type PeriodoFiltro } from './dashboard'
import { caixaAtual, pctsDivisao, type EntradaFinanceiro } from './resumoFinanceiro'
import { chaveMes, ehGasto, mesAnterior, noMes, type MesRef } from './gastos'

// "Quanto eu tenho que tirar naquele mês para ter um lucro e operação saudável na loja" (pedido do Pedro,
// 30/12/2026). Tudo com os mesmos números do Resumo: lucro das vendas (já sem a taxa da maquininha) e
// gastos = contas pagas. Cada número tem a conta à mostra.

const c = (v: number | string | { toNumber(): number }) => Math.round((typeof v === 'object' ? v.toNumber() : Number(v)) * 100)
const r = (centavos: number) => centavos / 100

export type FonteMargem = 'vendas' | 'lucro_minimo' | 'nenhuma'
export type SituacaoMes = 'saudavel' | 'contas_pagas' | 'abaixo'

export interface MesSaudavel {
  mes: MesRef
  periodo: PeriodoFiltro
  emAndamento: boolean
  /** Gastos já pagos no mês. */
  gastosPagos: number
  /** Contas pendentes que vencem até o fim do mês (atrasadas incluídas). */
  aPagar: number
  /** Média dos gastos dos 3 meses anteriores (só meses com gasto); null sem histórico. */
  mediaAnterior: number | null
  /** Gasto do mês para a conta: o maior entre o lançado (pago + a pagar) e a média. No mês fechado, o que foi pago. */
  gastoDoMes: number
  usouMedia: boolean
  /** Lucro líquido que deve sobrar depois de pagar tudo: a meta dos Ajustes ou, sem meta, igual aos gastos. */
  lucroDesejado: number
  usouMeta: boolean
  /** Lucro nas vendas que o mês precisa ter: gasto do mês + lucro desejado. */
  precisaLucrar: number
  /** Lucro por aparelho usado na conta (margem média menos a reserva de garantia). */
  lucroPorAparelho: number | null
  margemMedia: number | null
  fonteMargem: FonteMargem
  reservaPorAparelho: number
  aparelhosParaMeta: number | null
  /** Ponto de empate: aparelhos que só pagam os gastos. */
  aparelhosEmpate: number | null
  /** Já feito no mês. */
  lucroFeito: number
  aparelhosVendidos: number
  falta: number
  faltaAparelhos: number | null
  diasRestantes: number
  /** No ritmo de hoje, o lucro das vendas no fim do mês (só no mês em andamento, depois do 3º dia). */
  projecao: number | null
  situacao: SituacaoMes
  /** Gastos ÷ lucro das vendas do mês (saudável: até 50%). null sem lucro. */
  pesoDosGastos: number | null
  /** Quanto dá para você tirar agora sem apertar a loja. */
  podeTirar: number
  retiradasDoMes: number
  /** % do lucro que é seu pela divisão do lucro (Ajustes); null sem divisão. */
  pctPessoal: number | null
  /** Limite pelo caixa, quando informado. */
  caixa: number | null
}

function periodoDoMes(m: MesRef): PeriodoFiltro {
  const fim = new Date(Date.UTC(m.ano, m.mes, 0)).getUTCDate()
  return { inicio: `${chaveMes(m)}-01`, fim: `${chaveMes(m)}-${String(fim).padStart(2, '0')}` }
}

function diaDoMes(iso: string): number {
  return Number(iso.slice(8, 10))
}

export function mesSaudavel(e: EntradaFinanceiro, m: MesRef, hoje: string, lucroMinimo: number | null = null): MesSaudavel {
  const periodo = periodoDoMes(m)
  const emAndamento = noMes(hoje, m)
  const passado = periodo.fim < hoje

  // Gastos
  const gastosPagosC = e.contasPagar.filter((g) => ehGasto(g) && noMes(g.data_pagamento, m)).reduce((t, g) => t + c(g.valor), 0)
  const aPagarC = passado ? 0 : e.contasPagar.filter((g) => g.status === 'pendente' && g.data_vencimento <= periodo.fim).reduce((t, g) => t + c(g.valor), 0)
  const anteriores: number[] = []
  let ant = mesAnterior(m)
  for (let i = 0; i < 3; i++) {
    const total = e.contasPagar.filter((g) => ehGasto(g) && noMes(g.data_pagamento, ant)).reduce((t, g) => t + c(g.valor), 0)
    if (total > 0) anteriores.push(total)
    ant = mesAnterior(ant)
  }
  const mediaC = anteriores.length ? Math.round(anteriores.reduce((a, b) => a + b, 0) / anteriores.length) : null
  const lancadoC = gastosPagosC + aPagarC
  const usouMedia = !passado && mediaC !== null && mediaC > lancadoC
  const gastoC = passado ? gastosPagosC : Math.max(lancadoC, mediaC ?? 0)

  // Lucro que deve sobrar
  const metaC = c(e.config.meta_mensal_lucro ?? 0)
  const usouMeta = metaC > 0
  const desejadoC = usouMeta ? metaC : gastoC
  const precisaC = gastoC + desejadoC

  // Lucro por aparelho: margem média dos últimos 90 dias (ou do mês fechado), menos a reserva de garantia
  const fim90 = passado ? periodo.fim : hoje
  const ini90 = new Date(Date.UTC(Number(fim90.slice(0, 4)), Number(fim90.slice(5, 7)) - 1, diaDoMes(fim90) - 89)).toISOString().slice(0, 10)
  const janela = { inicio: ini90, fim: fim90 }
  const vendidos90 = vendasNoPeriodo(e.vendas, janela).reduce((n, v) => n + v.itens.filter((i) => i.aparelho_id).length, 0)
  let margemC: number | null = null
  let fonte: FonteMargem = 'nenhuma'
  if (vendidos90 > 0) {
    margemC = Math.round(c(kpiLucro(e.vendas, janela)) / vendidos90)
    fonte = 'vendas'
  } else if (lucroMinimo && lucroMinimo > 0) {
    margemC = c(lucroMinimo)
    fonte = 'lucro_minimo'
  }
  const pctReserva = Number(e.config.reserva_garantia_pct ?? 0)
  const reservaC = pctReserva > 0 ? (margemC !== null ? Math.round((margemC * pctReserva) / 100) : 0) : c(e.config.reserva_garantia_por_aparelho ?? 0)
  const porAparelhoC = margemC !== null && margemC - reservaC > 0 ? margemC - reservaC : null
  const quantos = (valorC: number) => (porAparelhoC ? Math.ceil(valorC / porAparelhoC) : null)

  // Já feito
  const feitoC = c(kpiLucro(e.vendas, periodo))
  const vendidosMes = vendasNoPeriodo(e.vendas, periodo).reduce((n, v) => n + v.itens.filter((i) => i.aparelho_id).length, 0)
  const faltaC = Math.max(0, precisaC - feitoC)
  const diasNoMes = diaDoMes(periodo.fim)
  const diasRestantes = emAndamento ? diasNoMes - diaDoMes(hoje) + 1 : passado ? 0 : diasNoMes
  const diasPassados = emAndamento ? diaDoMes(hoje) : 0
  const projecaoC = emAndamento && diasPassados >= 3 ? Math.round((feitoC / diasPassados) * diasNoMes) : null

  const situacao: SituacaoMes = feitoC >= precisaC ? 'saudavel' : feitoC >= gastoC && gastoC > 0 ? 'contas_pagas' : 'abaixo'

  // Quanto dá para tirar: o lucro que já sobrou depois de todos os gastos do mês, pela sua parte da divisão,
  // menos o que você já tirou, e nunca mais do que tem no caixa.
  const livreC = Math.max(0, feitoC - gastoC)
  const pcts = pctsDivisao(e.config)
  const pctPessoal = pcts ? pcts.pessoal : null
  const retiradasC = e.retiradas.filter((x) => noMes(x.data, m)).reduce((t, x) => t + c(x.valor), 0)
  let podeC = Math.max(0, Math.round((livreC * (pctPessoal ?? 100)) / 100) - retiradasC)
  const cx = caixaAtual(e, hoje)
  const caixaC = cx ? c(cx.saldo) : null
  if (caixaC !== null) podeC = Math.max(0, Math.min(podeC, caixaC))

  return {
    mes: m,
    periodo,
    emAndamento,
    gastosPagos: r(gastosPagosC),
    aPagar: r(aPagarC),
    mediaAnterior: mediaC !== null ? r(mediaC) : null,
    gastoDoMes: r(gastoC),
    usouMedia,
    lucroDesejado: r(desejadoC),
    usouMeta,
    precisaLucrar: r(precisaC),
    lucroPorAparelho: porAparelhoC !== null ? r(porAparelhoC) : null,
    margemMedia: margemC !== null ? r(margemC) : null,
    fonteMargem: fonte,
    reservaPorAparelho: r(reservaC),
    aparelhosParaMeta: quantos(precisaC),
    aparelhosEmpate: quantos(gastoC),
    lucroFeito: r(feitoC),
    aparelhosVendidos: vendidosMes,
    falta: r(faltaC),
    faltaAparelhos: faltaC > 0 ? quantos(faltaC) : 0,
    diasRestantes,
    projecao: projecaoC !== null ? r(projecaoC) : null,
    situacao,
    pesoDosGastos: feitoC > 0 ? gastoC / feitoC : null,
    podeTirar: r(podeC),
    retiradasDoMes: r(retiradasC),
    pctPessoal,
    caixa: caixaC !== null ? r(caixaC) : null,
  }
}
