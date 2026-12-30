import { todayISO } from '../lib/calculations'
import { mensagemErroAmigavel } from '../lib/erros'
import { toMoney, type MoneyInput } from '../lib/money'
import { supabase } from '../lib/supabase'
import type {
  Aparelho,
  Acessorio,
  CondicaoAparelho,
  FormaPagamento,
  Venda,
  VendaCompleta,
  VendaItem,
  VendaPagamento,
  VendaTradeIn,
} from '../types/domain'
import { useSupabaseList } from './useSupabaseList'

type VendaItemRow = VendaItem & { aparelho: Aparelho | null; acessorio: Acessorio | null }
type VendaTradeInRow = VendaTradeIn & { aparelho_recebido: Aparelho | null }

type VendaRow = Venda & {
  itens: VendaItemRow[]
  pagamentos: VendaPagamento[]
  // PostgREST detecta a relação 1:1 pelo unique(venda_id) de 0018 e devolve
  // objeto único — mas normaliza pra array defensivamente (`normalizarTradeIn`).
  trade_in: VendaTradeInRow | VendaTradeInRow[] | null
}

function normalizarTradeIn(tradeIn: VendaRow['trade_in']): VendaTradeInRow | null {
  if (Array.isArray(tradeIn)) return tradeIn[0] ?? null
  return tradeIn
}

export interface NovaVendaItemInput {
  aparelhoId?: string
  acessorioId?: string
  quantidade: number
  precoUnitario: MoneyInput
}

export interface NovaVendaPagamentoInput {
  forma: FormaPagamento
  valor: MoneyInput
  parcelas?: number
  taxaPct?: MoneyInput
}

export interface NovaVendaTradeInInput {
  valorAvaliacao: MoneyInput
  aparelhoRecebido: {
    nome: string
    modelo: string
    cor?: string | null
    capacidadeGb?: number | null
    bateriaSaude?: number | null
    imei: string
    imei2?: string | null
    categoriaId?: string | null
    condicao: CondicaoAparelho
  }
}

export interface NovaVendaInput {
  clienteNome?: string | null
  clienteContato?: string | null
  observacoes?: string | null
  dataVenda?: string
  comissaoVendedorPct?: MoneyInput | null
  comissaoVendedorValor?: MoneyInput
  /** Só credita cashback (ver 0025) se clienteContato também for informado. */
  cashbackPct?: MoneyInput | null
  itens: NovaVendaItemInput[]
  pagamentos: NovaVendaPagamentoInput[]
  tradeIn?: NovaVendaTradeInInput | null
}

/**
 * Histórico de vendas (leitura) + `concluirVenda` (escrita via RPC atômico
 * `concluir_venda`, ver supabase/migrations/0019). Venda nunca é um insert
 * direto nas tabelas — sempre passa pelo RPC, que é quem garante a
 * atomicidade cabeçalho+itens+pagamentos+trade-in e a trava de concorrência
 * no IMEI (ver plano da Fase 1).
 */
export function useVendas() {
  const { data, loading, error, refetch } = useSupabaseList<VendaRow>(async () =>
    supabase
      .from('vendas')
      .select(
        '*, itens:venda_itens(*, aparelho:aparelhos(*), acessorio:acessorios(*)), pagamentos:venda_pagamentos(*), trade_in:venda_trade_ins(*, aparelho_recebido:aparelhos(*))',
      )
      .order('data_venda', { ascending: false })
      .order('created_at', { ascending: false }),
  )

  const todas: VendaCompleta[] = data.map(({ trade_in, ...venda }) => ({
    ...venda,
    tradeIn: normalizarTradeIn(trade_in),
  }))
  // Venda devolvida (0060) fica no histórico, mas sai de todas as contas: `vendas` é só o que foi concluído.
  const vendas = todas.filter((v) => v.status === 'concluida')
  const devolvidas = todas.filter((v) => v.status !== 'concluida')

  async function concluirVenda(input: NovaVendaInput) {
    const payload = {
      cliente_nome: input.clienteNome ?? null,
      cliente_contato: input.clienteContato ?? null,
      observacoes: input.observacoes ?? null,
      data_venda: input.dataVenda ?? todayISO(),
      comissao_vendedor_pct:
        input.comissaoVendedorPct != null ? toMoney(input.comissaoVendedorPct).toFixed(4) : null,
      comissao_vendedor_valor: toMoney(input.comissaoVendedorValor ?? 0).toFixed(2),
      cashback_pct: input.cashbackPct != null ? toMoney(input.cashbackPct).toFixed(4) : null,
      itens: input.itens.map((item) => ({
        aparelho_id: item.aparelhoId ?? null,
        acessorio_id: item.acessorioId ?? null,
        quantidade: item.quantidade,
        preco_unitario: toMoney(item.precoUnitario).toFixed(2),
      })),
      pagamentos: input.pagamentos.map((pagamento) => ({
        forma: pagamento.forma,
        valor: toMoney(pagamento.valor).toFixed(2),
        parcelas: pagamento.parcelas ?? 1,
        taxa_pct: toMoney(pagamento.taxaPct ?? 0).toFixed(4),
      })),
      trade_in: input.tradeIn
        ? {
            valor_avaliacao: toMoney(input.tradeIn.valorAvaliacao).toFixed(2),
            aparelho_recebido: {
              nome: input.tradeIn.aparelhoRecebido.nome,
              modelo: input.tradeIn.aparelhoRecebido.modelo,
              cor: input.tradeIn.aparelhoRecebido.cor ?? null,
              capacidade_gb: input.tradeIn.aparelhoRecebido.capacidadeGb ?? null,
              bateria_saude: input.tradeIn.aparelhoRecebido.bateriaSaude ?? null,
              imei: input.tradeIn.aparelhoRecebido.imei,
              imei2: input.tradeIn.aparelhoRecebido.imei2 ?? null,
              categoria_id: input.tradeIn.aparelhoRecebido.categoriaId ?? null,
              condicao: input.tradeIn.aparelhoRecebido.condicao,
            },
          }
        : null,
    }

    const { data, error } = await supabase.rpc('phoneitz_concluir_venda', { p_venda: payload })
    if (!error) await refetch()
    return { error: mensagemErroAmigavel(error), vendaId: (data as string | null) ?? undefined }
  }

  /**
   * Cancela uma venda já concluída: devolve aparelho(s) pro estoque, devolve
   * quantidade de acessório(s), reverte cashback automático e apaga o
   * registro — tudo atômico via RPC (ver supabase/migrations/0036). Só o
   * dono consegue (checado dentro do RPC, com mensagem clara).
   */
  async function cancelarVenda(vendaId: string) {
    const { error } = await supabase.rpc('phoneitz_cancelar_venda', { p_venda_id: vendaId })
    if (!error) await refetch()
    return { error: mensagemErroAmigavel(error) }
  }

  /** Devolução sem apagar (0060): a venda fica no histórico como devolvida e o aparelho volta ao estoque. Só o dono. */
  async function devolverVenda(vendaId: string, e: { motivo: string; valor: number; destino: 'estoque' | 'separado' }) {
    const { error } = await supabase.rpc('phoneitz_devolver_venda', { p_venda_id: vendaId, p_motivo: e.motivo, p_valor: Math.round(e.valor * 100) / 100, p_destino: e.destino })
    if (!error) await refetch()
    return { error: error ? (mensagemErroAmigavel(error) ?? 'Não consegui registrar a devolução.') : null }
  }

  return { vendas, devolvidas, loading, error, concluirVenda, cancelarVenda, devolverVenda, refetch }
}
