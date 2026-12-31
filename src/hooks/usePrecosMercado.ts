import { useAoMudarDados } from '../lib/sincronia'
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { lerLojaAtual } from '../lib/vitrineApi'
import type { PrecoMercado } from '../lib/precoInteligente'
import { seriesDeMercado, type PontoHistorico, type SerieMercado } from '../lib/mercadoHistorico'

// Preços de mercado (tabela precos_mercado_modelos, migração 0051) e o lucro mínimo da loja.
// Só o painel lê; o banco não deixa o cliente ver nada disso.

export interface LinhaPrecoMercado extends PrecoMercado {
  id: string
  loja_id: string
}

type Resposta<T> = Promise<{ data: T | null; error: { message: string } | null }>
type Tabela = {
  select: (c: string) => { eq: (k: string, v: string) => { order: (c: string) => Resposta<LinhaPrecoMercado[]> } }
  upsert: (v: Record<string, unknown>, o?: { onConflict?: string }) => Resposta<unknown>
  delete: () => { eq: (k: string, v: string) => Resposta<unknown> }
}
const tabela = () => (supabase as unknown as { from: (t: string) => Tabela }).from('precos_mercado_modelos')

type TabelaHistorico = {
  select: (c: string) => {
    eq: (k: string, v: string) => { order: (c: string, o: { ascending: boolean }) => { limit: (n: number) => Resposta<PontoHistorico[]> } }
  }
}
// Histórico semana a semana (0055). Se a migração ainda não foi aplicada, fica sem histórico e o resto funciona.
const historico = () => (supabase as unknown as { from: (t: string) => TabelaHistorico }).from('precos_mercado_historico')

export const LUCRO_MINIMO_PADRAO = 25_000

export function usePrecosMercado() {
  const [precos, setPrecos] = useState<LinhaPrecoMercado[]>([])
  const [lucroMinimo, setLucroMinimo] = useState(LUCRO_MINIMO_PADRAO)
  const [series, setSeries] = useState<Map<string, SerieMercado>>(new Map())
  const [loja, setLoja] = useState<{ lojaId: string | null; dono: boolean }>({ lojaId: null, dono: false })
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)

  const recarregar = useCallback(async () => {
    try {
      const atual = await lerLojaAtual()
      setLoja({ lojaId: atual.lojaId, dono: atual.dono })
      if (!atual.lojaId) return
      const [p, priv, h] = await Promise.all([
        tabela().select('*').eq('loja_id', atual.lojaId).order('modelo_slug'),
        supabase.from('vitrine_lojas_privado').select('lucro_minimo_centavos').eq('loja_id', atual.lojaId).maybeSingle(),
        historico().select('modelo_slug, capacidade_gb, mediana_centavos, amostras, lido_em').eq('loja_id', atual.lojaId).order('lido_em', { ascending: false }).limit(3000),
      ])
      if (p.error) throw new Error(p.error.message)
      setPrecos(p.data ?? [])
      setSeries(h.error ? new Map() : seriesDeMercado(h.data ?? []))
      setLucroMinimo(priv.data?.lucro_minimo_centavos ?? LUCRO_MINIMO_PADRAO)
      setErro(null)
    } catch {
      setErro('Não consegui carregar os preços de mercado agora.')
    } finally {
      setCarregando(false)
    }
  }, [])
  useAoMudarDados(recarregar)

  useEffect(() => {
    void recarregar()
  }, [recarregar])

  const salvar = useCallback(
    async (linha: Omit<PrecoMercado, 'amostras' | 'referencia_loja_centavos'> & { amostras?: number | null; referencia_loja_centavos?: number | null }) => {
      if (!loja.lojaId) return { error: 'Loja não encontrada.' }
      const { error } = await tabela().upsert(
        { loja_id: loja.lojaId, ...linha, fonte: linha.fonte ?? 'Informado no painel', atualizado_em: new Date().toISOString() },
        { onConflict: 'loja_id,modelo_slug,capacidade_gb' },
      )
      if (error) return { error: 'Não consegui salvar. Confira os valores e a conexão.' }
      await recarregar()
      return { error: null }
    },
    [loja.lojaId, recarregar],
  )

  const apagar = useCallback(
    async (id: string) => {
      const { error } = await tabela().delete().eq('id', id)
      if (error) return { error: 'Não consegui apagar agora.' }
      await recarregar()
      return { error: null }
    },
    [recarregar],
  )

  return { precos, series, lucroMinimo, dono: loja.dono, carregando, erro, recarregar, salvar, apagar }
}
