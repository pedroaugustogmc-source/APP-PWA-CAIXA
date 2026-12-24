import { supabase } from '../lib/supabase'
import { mensagemErroAmigavel, mensagemErroExclusao } from '../lib/erros'
import type { Categoria } from '../types/domain'
import { useSupabaseList } from './useSupabaseList'

export function useCategorias() {
  const { data, loading, error, refetch } = useSupabaseList<Categoria>(async () =>
    supabase.from('categorias').select('*').order('nome'),
  )

  async function criar(nome: string) {
    const { data, error } = await supabase.from('categorias').insert({ nome }).select().single()
    if (!error) await refetch()
    return { error: mensagemErroAmigavel(error), categoria: (data as Categoria | null) ?? undefined }
  }

  async function editar(id: string, nome: string) {
    const { error } = await supabase.from('categorias').update({ nome }).eq('id', id)
    if (!error) await refetch()
    return { error: mensagemErroAmigavel(error) }
  }

  /** Quantos aparelhos e acessórios usam a categoria (para avisar antes de excluir). */
  async function contarUso(id: string): Promise<number> {
    const [ap, ac] = await Promise.all([
      supabase.from('aparelhos').select('id', { count: 'exact', head: true }).eq('categoria_id', id),
      supabase.from('acessorios').select('id', { count: 'exact', head: true }).eq('categoria_id', id),
    ])
    return (ap.count ?? 0) + (ac.count ?? 0)
  }

  /**
   * Exclui mesmo em uso (pedido do Pedro, 24/12): os aparelhos e acessórios dela ficam sem categoria,
   * tudo de uma vez no banco (função excluir_categoria, migração 0046).
   */
  async function remover(id: string) {
    const { error } = await supabase.rpc('excluir_categoria', { p_id: id })
    if (!error) await refetch()
    return { error: error ? (mensagemErroAmigavel(error) ?? mensagemErroExclusao(error)) : null }
  }

  return { categorias: data, loading, error, criar, editar, remover, contarUso, refetch }
}
