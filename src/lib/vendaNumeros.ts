import { calcularMargemVenda } from './calculations'
import { toMoney } from './money'
import type { VendaCompleta } from '../types/domain'

export function margemDaVenda(venda: VendaCompleta) {
  return calcularMargemVenda({
    itens: venda.itens.map((item) => ({
      precoUnitario: item.preco_unitario,
      custoUnitario: item.custo_unitario_snapshot,
      quantidade: item.quantidade,
    })),
    pagamentos: venda.pagamentos.map((p) => ({ valor: p.valor, taxaPct: p.taxa_pct })),
    tradeIns: venda.tradeIn ? [{ valorAvaliacao: venda.tradeIn.valor_avaliacao }] : [],
    comissaoVendedorValor: venda.comissao_vendedor_valor,
  })
}

/** Lucro da venda (o mesmo número que aparece no cartão). */
export function lucroDaVenda(venda: VendaCompleta): number {
  return margemDaVenda(venda).margemVenda.toNumber()
}

/** Quanto a venda somou nos itens. */
export function totalDaVenda(venda: VendaCompleta): number {
  return venda.itens.reduce((t, i) => t.plus(toMoney(i.preco_unitario).times(i.quantidade)), toMoney(0)).toNumber()
}

