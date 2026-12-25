import { supabase } from '../lib/supabase'
import { mensagemErroAmigavel, mensagemErroExclusao } from '../lib/erros'
import type { ContaReceber } from '../types/domain'
import { useSupabaseList } from './useSupabaseList'

export interface ContaReceberInput {
  venda_id: string | null
  cliente_nome: string | null
  cliente_contato: string | null
  descricao: string
  valor: number
  data_vencimento: string
  /** Mensal (fixa) ou avulsa. */
  recorrente?: boolean
  observacoes: string | null
  valor_variavel?: boolean
  avisar?: ('7_dias' | '1_dia' | 'no_dia' | 'atrasado')[]
  /** Parcelada: as parcelas da mesma venda dividem a série. */
  serie_id?: string | null
  parcela?: number | null
  parcelas?: number | null
}

export function useContasReceber() {
  const { data, loading, error, refetch } = useSupabaseList<ContaReceber>(async () =>
    supabase.from('contas_receber').select('*').order('data_vencimento'),
  )

  /** Uma entrada ou várias de uma vez (as parcelas de uma parcelada entram juntas ou nenhuma entra). */
  async function criar(input: ContaReceberInput | ContaReceberInput[]) {
    const { error } = await supabase.from('contas_receber').insert(input)
    if (!error) await refetch()
    return { error: mensagemErroAmigavel(error) }
  }

  async function editar(id: string, input: ContaReceberInput) {
    const { error } = await supabase.from('contas_receber').update(input).eq('id', id)
    if (!error) await refetch()
    return { error: mensagemErroAmigavel(error) }
  }

  /** data_recebimento sempre acompanha a mudança de status — o CHECK no banco exige: quitada <-> tem data, senão null. */
  async function marcarRecebida(id: string, dataRecebimentoISO: string) {
    const { error } = await supabase
      .from('contas_receber')
      .update({ status: 'quitada', data_recebimento: dataRecebimentoISO })
      .eq('id', id)
    if (!error) await refetch()
    return { error: mensagemErroAmigavel(error) }
  }

  async function reabrir(id: string) {
    const { error } = await supabase.from('contas_receber').update({ status: 'pendente', data_recebimento: null }).eq('id', id)
    if (!error) await refetch()
    return { error: mensagemErroAmigavel(error) }
  }

  async function cancelar(id: string) {
    const { error } = await supabase.from('contas_receber').update({ status: 'cancelada', data_recebimento: null }).eq('id', id)
    if (!error) await refetch()
    return { error: mensagemErroAmigavel(error) }
  }

  async function remover(id: string) {
    const { error } = await supabase.from('contas_receber').delete().eq('id', id)
    if (!error) await refetch()
    return { error: mensagemErroExclusao(error) }
  }

  return { contas: data, loading, error, criar, editar, marcarRecebida, reabrir, cancelar, remover, refetch }
}
