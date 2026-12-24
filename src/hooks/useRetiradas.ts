import { supabase } from '../lib/supabase'
import { mensagemErroAmigavel, mensagemErroExclusao } from '../lib/erros'
import type { Retirada } from '../types/domain'
import { useSupabaseList } from './useSupabaseList'

/** O que o Pedro tira da loja para ele (só o dono vê e mexe). */
export function useRetiradas() {
  const { data, loading, error, refetch } = useSupabaseList<Retirada>(async () =>
    supabase.from('retiradas').select('*').order('data', { ascending: false }).order('created_at', { ascending: false }),
  )

  async function criar(input: { valor: number; data: string; descricao: string | null }) {
    const { error } = await supabase.from('retiradas').insert(input)
    if (!error) await refetch()
    return { error: mensagemErroAmigavel(error) }
  }

  async function remover(id: string) {
    const { error } = await supabase.from('retiradas').delete().eq('id', id)
    if (!error) await refetch()
    return { error: mensagemErroExclusao(error) }
  }

  return { retiradas: data, loading, error, criar, remover, refetch }
}
