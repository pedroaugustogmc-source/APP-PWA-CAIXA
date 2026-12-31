import { useAoMudarDados } from '../lib/sincronia'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { mensagemErroAmigavel } from '../lib/erros'
import { lerLojaAtual } from '../lib/vitrineApi'
import { prepararFotoProva } from '../lib/fotosVitrine'
import { faltaDoErro, type ItemConferencia } from '../lib/conferenciaCompra'

// Conferência de compra com prova (migração 0053). Só o DONO da loja lê e mexe: o banco garante.
// As fotos ficam no cofre privado "conferencias" e só abrem por link assinado de poucos minutos.
const db = supabase as unknown as SupabaseClient
const COFRE = 'conferencias'
const VALIDADE_LINK_S = 600

export interface FotoConferencia {
  id: string
  item: ItemConferencia
  caminho: string
  criado_em: string
  url: string | null
}

export interface Conferencia {
  id: string
  loja_id: string
  aparelho_id: string | null
  itens: Partial<Record<ItemConferencia, boolean>>
  lido: Record<string, unknown>
  vendedor: string | null
  origem_link: string | null
  observacoes: string | null
  concluida_em: string | null
  criado_em: string
}

export interface AparelhoDaConferencia {
  id: string
  nome: string | null
  modelo: string | null
  cor: string | null
  capacidade_gb: number | null
  bateria_saude: number | null
  imei: string | null
  imei2: string | null
  data_compra: string | null
}

export interface VitrineDoAparelho {
  id: string
  codigo: string
  status: string
  imei_consultado: boolean
  imei_consultado_em: string | null
}

type Resultado = { error: string | null }

function erroDe(e: unknown): string {
  const x = e as { message?: string; code?: string } | null
  return mensagemErroAmigavel(x ? { message: x.message ?? '', code: x.code } : null) ?? 'Não deu certo. Tente de novo.'
}

export function useConferenciaCompra(aparelhoId: string | undefined) {
  const [dono, setDono] = useState<boolean | null>(null)
  const [lojaId, setLojaId] = useState<string | null>(null)
  const [aparelho, setAparelho] = useState<AparelhoDaConferencia | null>(null)
  const [vitrine, setVitrine] = useState<VitrineDoAparelho | null>(null)
  const [conferencia, setConferenciaEstado] = useState<Conferencia | null>(null)
  // A conferência atual também num ref: duas ações seguidas (ex.: dois prints) veem a recém-criada
  // na hora, sem esperar a tela atualizar, e nunca tentam criar outra.
  const atual = useRef<Conferencia | null>(null)
  const criando = useRef<Promise<Conferencia> | null>(null)
  const setConferencia = useCallback((c: Conferencia | null) => {
    atual.current = c
    setConferenciaEstado(c)
  }, [])
  const [fotos, setFotos] = useState<FotoConferencia[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)

  const recarregar = useCallback(async () => {
    if (!aparelhoId) return
    try {
      const atual = await lerLojaAtual()
      setDono(atual.dono)
      setLojaId(atual.lojaId)
      if (!atual.lojaId || !atual.dono) return
      const [a, c, v] = await Promise.all([
        supabase
          .from('aparelhos')
          .select('id, nome, modelo, cor, capacidade_gb, bateria_saude, imei, imei2, data_compra')
          .eq('id', aparelhoId)
          .maybeSingle(),
        db.from('conferencias_compra').select('*').eq('aparelho_id', aparelhoId).maybeSingle(),
        supabase
          .from('vitrine_aparelhos')
          .select('id, codigo, status, imei_consultado, imei_consultado_em')
          .eq('aparelho_id', aparelhoId)
          .is('excluido_em', null)
          .maybeSingle(),
      ])
      if (a.error) throw a.error
      setAparelho((a.data as AparelhoDaConferencia | null) ?? null)
      setVitrine((v.data as VitrineDoAparelho | null) ?? null)
      if (c.error) throw c.error
      const conf = (c.data as Conferencia | null) ?? null
      setConferencia(conf)
      if (conf) {
        const f = await db.from('conferencia_fotos').select('id, item, caminho, criado_em').eq('conferencia_id', conf.id).order('criado_em')
        if (f.error) throw f.error
        const linhas = (f.data ?? []) as Omit<FotoConferencia, 'url'>[]
        let urls = new Map<string, string>()
        if (linhas.length) {
          const s = await supabase.storage.from(COFRE).createSignedUrls(
            linhas.map((l) => l.caminho),
            VALIDADE_LINK_S,
          )
          urls = new Map((s.data ?? []).filter((x) => x.signedUrl && x.path).map((x) => [x.path as string, x.signedUrl as string]))
        }
        setFotos(linhas.map((l) => ({ ...l, url: urls.get(l.caminho) ?? null })))
      } else {
        setFotos([])
      }
      setErro(null)
    } catch (e) {
      setErro(erroDe(e))
    } finally {
      setCarregando(false)
    }
  }, [aparelhoId, setConferencia])
  useAoMudarDados(recarregar)

  useEffect(() => {
    void recarregar()
  }, [recarregar])

  /** Cria a conferência na primeira mudança (não cria nada só por abrir a tela). */
  const garantir = useCallback(async (): Promise<Conferencia> => {
    if (atual.current) return atual.current
    if (!criando.current) {
      criando.current = (async () => {
        const { data, error } = await db.from('conferencias_compra').insert({ aparelho_id: aparelhoId }).select('*').single()
        if (error) throw error
        const nova = data as Conferencia
        setConferencia(nova)
        return nova
      })().finally(() => {
        criando.current = null
      })
    }
    return criando.current
  }, [aparelhoId, setConferencia])

  const salvar = useCallback(
    async (mudanca: Partial<Pick<Conferencia, 'itens' | 'lido' | 'vendedor' | 'origem_link' | 'observacoes'>>): Promise<Resultado> => {
      try {
        const c = await garantir()
        const { data, error } = await db.from('conferencias_compra').update(mudanca).eq('id', c.id).select('*').single()
        if (error) throw error
        setConferencia(data as Conferencia)
        return { error: null }
      } catch (e) {
        return { error: erroDe(e) }
      }
    },
    [garantir, setConferencia],
  )

  const enviarFotos = useCallback(
    async (item: ItemConferencia, arquivos: File[], aoAvancar?: (feitas: number) => void): Promise<Resultado> => {
      try {
        if (!lojaId) throw new Error('Loja não encontrada.')
        const c = await garantir()
        let feitas = 0
        for (const arquivo of arquivos) {
          const foto = await prepararFotoProva(arquivo)
          const caminho = `${lojaId}/${c.id}/${item}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${foto.extensao}`
          const up = await supabase.storage.from(COFRE).upload(caminho, foto.blob, { contentType: foto.tipo, upsert: false, cacheControl: '3600' })
          if (up.error) throw up.error
          const reg = await db.from('conferencia_fotos').insert({ conferencia_id: c.id, loja_id: lojaId, item, caminho })
          if (reg.error) {
            // O registro falhou: tira o arquivo do cofre para não sobrar foto solta.
            await supabase.storage.from(COFRE).remove([caminho])
            throw reg.error
          }
          feitas += 1
          aoAvancar?.(feitas)
        }
        await recarregar()
        return { error: null }
      } catch (e) {
        await recarregar()
        return { error: erroDe(e) }
      }
    },
    [lojaId, garantir, recarregar],
  )

  const apagarFoto = useCallback(
    async (foto: FotoConferencia): Promise<Resultado> => {
      try {
        const { error } = await db.from('conferencia_fotos').delete().eq('id', foto.id)
        if (error) throw error
        await supabase.storage.from(COFRE).remove([foto.caminho])
        setFotos((f) => f.filter((x) => x.id !== foto.id))
        return { error: null }
      } catch (e) {
        return { error: erroDe(e) }
      }
    },
    [],
  )

  const concluir = useCallback(async (): Promise<Resultado & { falta?: string[] }> => {
    try {
      const c = await garantir()
      const { data, error } = await db.from('conferencias_compra').update({ concluida_em: new Date().toISOString() }).eq('id', c.id).select('*').single()
      if (error) {
        const falta = faltaDoErro(error.message)
        if (falta.length) return { error: `Falta: ${falta.join(', ')}.`, falta }
        throw error
      }
      setConferencia(data as Conferencia)
      return { error: null }
    } catch (e) {
      return { error: erroDe(e) }
    }
  }, [garantir, setConferencia])

  /** Corrige o cadastro do aparelho com o que o print mostrou (o Pedro escolhe o que corrigir). */
  const corrigirCadastro = useCallback(
    async (mudanca: { modelo?: string; capacidade_gb?: number; bateria_saude?: number; imei?: string; imei2?: string }): Promise<Resultado> => {
      if (!aparelhoId) return { error: 'Aparelho não encontrado.' }
      const { error } = await supabase.from('aparelhos').update(mudanca).eq('id', aparelhoId)
      if (error) return { error: erroDe(error) }
      await recarregar()
      return { error: null }
    },
    [aparelhoId, recarregar],
  )

  /** Leva para a Loja só o que o cliente pode ver: "IMEI consultado na Anatel em DD/MM/AAAA". */
  const marcarAnatelNaLoja = useCallback(
    async (data: string): Promise<Resultado> => {
      if (!vitrine) return { error: 'Esse aparelho não está na Loja.' }
      const { error } = await supabase.from('vitrine_aparelhos').update({ imei_consultado: true, imei_consultado_em: data }).eq('id', vitrine.id)
      if (error) return { error: erroDe(error) }
      await recarregar()
      return { error: null }
    },
    [vitrine, recarregar],
  )

  return {
    dono,
    aparelho,
    vitrine,
    conferencia,
    fotos,
    carregando,
    erro,
    recarregar,
    salvar,
    enviarFotos,
    apagarFoto,
    concluir,
    corrigirCadastro,
    marcarAnatelNaLoja,
  }
}

/** Situação da conferência de cada aparelho (só o dono recebe dados; para a equipe volta vazio). */
export async function lerSituacaoConferencias(): Promise<Map<string, 'concluida' | 'aberta'>> {
  const { data, error } = await db.from('conferencias_compra').select('aparelho_id, concluida_em').not('aparelho_id', 'is', null)
  if (error || !Array.isArray(data)) return new Map()
  return new Map((data as { aparelho_id: string; concluida_em: string | null }[]).map((c) => [c.aparelho_id, c.concluida_em ? 'concluida' : 'aberta']))
}
