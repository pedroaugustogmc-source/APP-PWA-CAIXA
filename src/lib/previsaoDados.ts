// Dados da previsão de caixa que não estão nas telas do Financeiro: repasses de consignado que ainda vão sair
// e o preço anunciado de cada aparelho na Loja. E o alerta de caixa negativo para a aba Avisos.
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { codigoConsignacao } from './consignacao'
import { custoTotalAparelho } from './calculations'
import { previsaoCaixa, type AparelhoPrevisto, type PontoSaldo, type RepassePendente } from './previsaoCaixa'
import { caixaAtual, reservaGarantia, type EntradaFinanceiro } from './resumoFinanceiro'
import type { Aparelho, Configuracoes, ContaPagar, ContaReceber, Retirada, VendaCompleta } from '../types/domain'

const db = () => supabase as unknown as SupabaseClient

export async function lerExtrasPrevisao(): Promise<{ repasses: RepassePendente[]; precoLoja: Map<string, number> }> {
  const { data: lojaId } = await supabase.rpc('phoneitz_current_loja_id')
  const [c, v] = await Promise.all([
    db().from('consignacoes').select('numero, dono_nome, repasse, repasse_ate').eq('status', 'vendido'),
    // Toda leitura da Loja filtra a loja (regra de segurança do painel). Sem loja: sem preço anunciado.
    lojaId
      ? db()
          .from('vitrine_aparelhos')
          .select('aparelho_id, preco_centavos, status')
          .eq('loja_id', lojaId as string)
          .is('excluido_em', null)
          .in('status', ['rascunho', 'disponivel', 'reservado'])
      : Promise.resolve({ data: [] as unknown[] }),
  ])
  return {
    repasses: ((c.data ?? []) as { numero: number; dono_nome: string; repasse: number | string | null; repasse_ate: string | null }[])
      .filter((x) => x.repasse !== null && x.repasse_ate)
      .map((x) => ({ codigo: codigoConsignacao(x.numero), dono: x.dono_nome, valor: Number(x.repasse), ate: x.repasse_ate! })),
    precoLoja: new Map(
      ((v.data ?? []) as { aparelho_id: string; preco_centavos: number | null }[])
        .filter((x) => x.preco_centavos !== null && x.preco_centavos > 0)
        .map((x) => [x.aparelho_id, x.preco_centavos! / 100]),
    ),
  }
}

/** Estoque para a previsão: preço da Loja, senão o sugerido do Estoque. */
export function estoqueParaPrevisao(aparelhos: Aparelho[], precoLoja: Map<string, number>): AparelhoPrevisto[] {
  return aparelhos.map((a) => ({
    id: a.id,
    nome: (a.nome || a.modelo || 'Aparelho').trim(),
    status: a.status,
    data_compra: a.data_compra,
    custo: custoTotalAparelho(a).toNumber(),
    preco: precoLoja.get(a.id) ?? (a.preco_sugerido && Number(a.preco_sugerido) > 0 ? Number(a.preco_sugerido) : null),
  }))
}

let cache: { hoje: string; em: number; valor: PontoSaldo | null } | null = null
const CACHE_MS = 2 * 60_000

/** Esquece o alerta guardado (depois de pagar, receber ou vender, a próxima leitura recalcula). */
export function esquecerAlertaCaixa() {
  cache = null
}

/**
 * Tudo que o Financeiro usa para as contas (vendas, estoque, contas, retiradas, ajustes, repasses pagos)
 * e os extras da previsão. Usado pelo alerta de caixa e pelo JARVIS, com os mesmos números das telas.
 */
export async function lerEntradaFinanceira(): Promise<{ entrada: EntradaFinanceiro; extras: Awaited<ReturnType<typeof lerExtrasPrevisao>> }> {
  const [vendas, aparelhos, pagar, receber, retiradas, config, repassados, extras] = await Promise.all([
    supabase
      .from('vendas')
      .select('*, itens:venda_itens(*, aparelho:aparelhos(*), acessorio:acessorios(*)), pagamentos:venda_pagamentos(*), trade_in:venda_trade_ins(*, aparelho_recebido:aparelhos(*))'),
    supabase.from('aparelhos').select('*'),
    // Conta sem data (0063) não entra na previsão nem nas contas por dia: não tem dia.
    supabase.from('contas_pagar').select('*').not('data_vencimento', 'is', null),
    supabase.from('contas_receber').select('*').not('data_vencimento', 'is', null),
    supabase.from('retiradas').select('*'),
    supabase.from('configuracoes').select('*').maybeSingle(),
    db().from('consignacoes').select('repasse, repassado_em').eq('status', 'repassado'),
    lerExtrasPrevisao(),
  ])
  if (vendas.error || aparelhos.error || pagar.error || receber.error || config.error) throw new Error('leitura')
  const entrada: EntradaFinanceiro = {
    // Venda devolvida (0060) fica no histórico, mas fora das contas.
    vendas: ((vendas.data ?? []) as unknown as (VendaCompleta & { trade_in?: unknown })[]).filter((v) => v.status === 'concluida').map(({ trade_in, ...v }) => ({
      ...v,
      tradeIn: (Array.isArray(trade_in) ? (trade_in[0] ?? null) : (trade_in ?? null)) as VendaCompleta['tradeIn'],
    })),
    aparelhos: (aparelhos.data ?? []) as unknown as Aparelho[],
    contasPagar: (pagar.data ?? []) as unknown as ContaPagar[],
    contasReceber: (receber.data ?? []) as unknown as ContaReceber[],
    retiradas: (retiradas.data ?? []) as unknown as Retirada[],
    config: (config.data ?? {}) as Partial<Configuracoes>,
    repasses: ((repassados.data ?? []) as { repasse: number | string; repassado_em: string }[]).map((r) => ({ valor: Number(r.repasse), data: r.repassado_em })),
  }
  return { entrada, extras }
}

/**
 * Menor saldo dos próximos 30 dias sem vender nada, quando fica negativo; null quando não fica
 * (ou quando o caixa não foi informado). Guarda por 2 minutos: os Avisos releem a cada 30 segundos.
 */
export async function lerAlertaCaixa(hoje: string, agora = Date.now()): Promise<PontoSaldo | null> {
  if (cache && cache.hoje === hoje && agora - cache.em < CACHE_MS) return cache.valor
  try {
    const { entrada, extras } = await lerEntradaFinanceira()
    const caixa = caixaAtual(entrada, hoje)
    let valor: PontoSaldo | null = null
    if (caixa) {
      const garantia = reservaGarantia(entrada, { inicio: `${hoje.slice(0, 7)}-01`, fim: hoje }, hoje)
      const p = previsaoCaixa({
        hoje,
        saldoHoje: caixa.saldo.toNumber(),
        contasPagar: entrada.contasPagar,
        contasReceber: entrada.contasReceber,
        repasses: extras.repasses,
        reserva: garantia && garantia.saldo.greaterThan(0) ? garantia.saldo.toNumber() : 0,
        vendas: entrada.vendas,
        estoque: estoqueParaPrevisao(entrada.aparelhos, extras.precoLoja),
      })
      valor = p.menorSemVender.saldo < 0 ? p.menorSemVender : null
    }
    cache = { hoje, em: agora, valor }
    return valor
  } catch {
    return null
  }
}
