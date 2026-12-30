import type Decimal from 'decimal.js'
import { dentroDoPeriodo, vendasNoPeriodo, type PeriodoFiltro } from './dashboard'
import { somar, toMoney } from './money'
import { todayISO } from './calculations'
import type { Aparelho, ContaPagar, ContaReceber, StatusConta, VendaCompleta } from '../types/domain'

/**
 * Fase 3 (financeiro). "Atrasada" NUNCA é lido de uma coluna — é sempre
 * derivado aqui (pendente + vencimento no passado), espelhando a decisão já
 * tomada no schema (migrations 0022/0023): evita um status que precisa de
 * job pra ficar em dia e pode dessincronizar.
 */
export function isContaAtrasada(
  conta: { status: StatusConta; data_vencimento: string },
  hojeISO = todayISO(),
): boolean {
  return conta.status === 'pendente' && conta.data_vencimento < hojeISO
}

export interface ResumoContas {
  totalPendente: Decimal
  totalAtrasado: Decimal
  quantidadeAtrasada: number
}

export function resumoContas<T extends { status: StatusConta; valor: number; data_vencimento: string }>(
  contas: T[],
  hojeISO = todayISO(),
): ResumoContas {
  const pendentes = contas.filter((c) => c.status === 'pendente')
  const atrasadas = pendentes.filter((c) => isContaAtrasada(c, hojeISO))
  return {
    totalPendente: somar(pendentes.map((c) => c.valor)),
    totalAtrasado: somar(atrasadas.map((c) => c.valor)),
    quantidadeAtrasada: atrasadas.length,
  }
}

export interface FluxoCaixa {
  entrou: Decimal
  saiu: Decimal
  saldo: Decimal
  /** De onde veio e para onde foi, para a tela mostrar linha por linha. */
  detalhe: {
    vendas: Decimal
    recebimentos: Decimal
    compras: Decimal
    contasPagas: Decimal
    comissoes: Decimal
  }
}

/**
 * Fluxo de caixa real: dinheiro que de fato entrou e saiu do caixa no período.
 *
 * Entrou:
 * - pagamentos das vendas concluídas, já sem a taxa da maquininha (a taxa fica
 *   com a operadora, não chega no caixa). Se parte da venda foi lançada em
 *   "A receber" (venda_id preenchido), essa parte só entra quando for recebida;
 * - contas a receber quitadas no período, pela data do recebimento.
 *
 * Saiu:
 * - compra de aparelhos pela data da compra: custo + custos extras (frete etc.).
 *   Aparelho que veio na troca não conta: foi troca de mercadoria, não dinheiro;
 * - contas a pagar quitadas no período, pela data do pagamento;
 * - comissão de vendedor das vendas do período.
 *
 * Acessórios não entram porque o sistema não guarda a data de cada compra deles.
 * (Revisado em 23/12/2026: antes a compra de aparelhos ficava de fora e o saldo
 * aparecia bem maior do que o dinheiro que sobrou de verdade.)
 */
export function kpiFluxoCaixa(
  vendas: VendaCompleta[],
  contasReceber: ContaReceber[],
  contasPagar: ContaPagar[],
  periodo?: PeriodoFiltro,
  aparelhos: Aparelho[] = [],
): FluxoCaixa {
  const lancadoEmAReceber = new Map<string, number>()
  for (const c of contasReceber) {
    if (c.venda_id) lancadoEmAReceber.set(c.venda_id, (lancadoEmAReceber.get(c.venda_id) ?? 0) + Number(c.valor))
  }

  const doPeriodo = vendasNoPeriodo(vendas, periodo)
  const vendasEntrada = somar(
    doPeriodo.map((v) => {
      const liquido = somar(v.pagamentos.map((p) => toMoney(p.valor).minus(p.taxa_valor ?? 0)))
      const restante = liquido.minus(lancadoEmAReceber.get(v.id) ?? 0)
      return restante.isNegative() ? 0 : restante
    }),
  )
  const recebimentos = somar(
    contasReceber
      .filter((c) => c.status === 'quitada' && c.data_recebimento && dentroDoPeriodo(c.data_recebimento, periodo))
      .map((c) => c.valor),
  )

  const vieramNaTroca = new Set(vendas.map((v) => v.tradeIn?.aparelho_recebido_id).filter((id): id is string => !!id))
  const compras = somar(
    aparelhos
      .filter((a) => !vieramNaTroca.has(a.id) && a.data_compra && dentroDoPeriodo(a.data_compra, periodo))
      .flatMap((a) => [a.custo_compra, ...(a.custos_extras ?? []).map((x) => x.valor)]),
  )
  // Compra no cartão da loja (0062): o dinheiro sai do caixa no dia da fatura (caixa_em), não no dia da compra.
  const contasPagas = somar(
    contasPagar
      .filter((c) => c.status === 'quitada' && c.data_pagamento && dentroDoPeriodo(c.caixa_em ?? c.data_pagamento, periodo))
      .map((c) => c.valor),
  )
  const comissoes = somar(doPeriodo.map((v) => v.comissao_vendedor_valor ?? 0))

  const entrou = vendasEntrada.plus(recebimentos)
  const saiu = compras.plus(contasPagas).plus(comissoes)
  return {
    entrou,
    saiu,
    saldo: entrou.minus(saiu),
    detalhe: { vendas: vendasEntrada, recebimentos, compras, contasPagas, comissoes },
  }
}
