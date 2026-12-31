import { supabase } from '../lib/supabase'
import { mensagemErroAmigavel, mensagemErroExclusao } from '../lib/erros'
import type { ContaPagar, Fornecedor } from '../types/domain'
import { useSupabaseList } from './useSupabaseList'

type ContaPagarRow = ContaPagar & { fornecedor: Fornecedor | null }

export interface ContaPagarInput {
  fornecedor_id: string | null
  descricao: string
  categoria: string | null
  valor: number
  /** null = sem data (0063). */
  data_vencimento: string | null
  recorrente: boolean
  observacoes: string | null
}

export function useContasPagar() {
  const { data: todas, loading, error, refetch } = useSupabaseList<ContaPagarRow | (Omit<ContaPagarRow, 'data_vencimento'> & { data_vencimento: null })>(async () =>
    supabase.from('contas_pagar').select('*, fornecedor:fornecedores(*)').order('data_vencimento', { nullsFirst: false }) as never,
  )
  // Conta sem data (pedido do Pedro, 30/12/2026): fica à parte; o resto do app só vê contas com dia.
  const data = todas.filter((c): c is ContaPagarRow => !!c.data_vencimento)
  const semData = todas.filter((c) => !c.data_vencimento) as (Omit<ContaPagarRow, 'data_vencimento'> & { data_vencimento: null })[]

  async function criar(input: ContaPagarInput) {
    const { error } = await supabase.from('contas_pagar').insert(input)
    if (!error) await refetch()
    return { error: mensagemErroAmigavel(error) }
  }

  async function editar(id: string, input: ContaPagarInput) {
    const { error } = await supabase.from('contas_pagar').update(input).eq('id', id)
    if (!error) await refetch()
    return { error: mensagemErroAmigavel(error) }
  }

  /** data_pagamento sempre acompanha a mudança de status — o CHECK no banco exige: quitada <-> tem data, senão null. */
  async function marcarQuitada(id: string, dataPagamentoISO: string) {
    const { error } = await supabase
      .from('contas_pagar')
      .update({ status: 'quitada', data_pagamento: dataPagamentoISO })
      .eq('id', id)
    if (!error) await refetch()
    return { error: mensagemErroAmigavel(error) }
  }

  async function reabrir(id: string) {
    const { error } = await supabase.from('contas_pagar').update({ status: 'pendente', data_pagamento: null }).eq('id', id)
    if (!error) await refetch()
    return { error: mensagemErroAmigavel(error) }
  }

  async function cancelar(id: string) {
    const { error } = await supabase.from('contas_pagar').update({ status: 'cancelada', data_pagamento: null }).eq('id', id)
    if (!error) await refetch()
    return { error: mensagemErroAmigavel(error) }
  }

  async function remover(id: string) {
    const { error } = await supabase.from('contas_pagar').delete().eq('id', id)
    if (!error) await refetch()
    return { error: mensagemErroExclusao(error) }
  }

  return { contas: data, semData, loading, error, criar, editar, marcarQuitada, reabrir, cancelar, remover, refetch }
}
