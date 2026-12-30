import { useCallback, useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { mensagemErroAmigavel } from '../lib/erros'
import { lerLojaAtual } from '../lib/vitrineApi'
import { REGRAS_PADRAO, type Procedencia, type RegraComissao, type RegrasConsignacao, type StatusConsignacao } from '../lib/consignacao'
import { INTERVALO_PAINEL, useAtualizacaoAutomatica } from '../lib/sincronia'

// Consignações (tabela consignacoes, migração 0052). Só o DONO da loja lê e mexe: o banco garante.
// Os tipos gerados do banco ainda não têm a tabela nova: acesso sem tipo só aqui.
const db = supabase as unknown as SupabaseClient

export interface Consignacao {
  id: string
  loja_id: string
  numero: number
  aparelho_id: string | null
  status: StatusConsignacao
  dono_nome: string
  dono_cpf: string | null
  dono_telefone: string | null
  dono_endereco: string | null
  preco_anuncio: number
  preco_minimo: number
  comissao_pct: number
  comissao_minima: number
  prazo_dias: number
  entrada_em: string
  vence_em: string
  exclusividade: boolean
  procedencia: Procedencia
  estado: string | null
  acompanha: string | null
  observacoes: string | null
  venda_id: string | null
  valor_venda: number | null
  comissao: number | null
  repasse: number | null
  repasse_ate: string | null
  repassado_em: string | null
  devolvido_em: string | null
  criado_em: string
  /** Link só de leitura para acompanhar (0059). */
  token_publico?: string | null
  aparelho: { id: string; nome: string; modelo: string; cor: string | null; capacidade_gb: number | null; bateria_saude: number | null; imei: string | null; imei2: string | null; status: string } | null
  /** Ficha do aparelho na Loja (se tiver). */
  vitrine: { id: string; codigo: string; status: string; preco_centavos: number | null } | null
}

export interface NovaConsignacao {
  nome: string
  modelo: string
  cor: string | null
  capacidade_gb: number | null
  bateria_saude: number | null
  imei: string
  imei2: string | null
  dono_nome: string
  dono_cpf: string
  dono_telefone: string
  dono_endereco: string | null
  preco_anuncio: number
  preco_minimo: number
  comissao_pct: number
  comissao_minima: number
  prazo_dias: number
  exclusividade: boolean
  procedencia: Procedencia
  estado: string | null
  acompanha: string | null
  observacoes: string | null
}

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v))

function normalizar(l: Record<string, unknown>): Omit<Consignacao, 'vitrine'> {
  return {
    ...(l as unknown as Consignacao),
    preco_anuncio: Number(l.preco_anuncio),
    preco_minimo: Number(l.preco_minimo),
    comissao_pct: Number(l.comissao_pct),
    comissao_minima: Number(l.comissao_minima),
    valor_venda: num(l.valor_venda),
    comissao: num(l.comissao),
    repasse: num(l.repasse),
  }
}

/** Mensagens do banco vêm como "CODIGO: texto": mostra só o texto. */
function erroLegivel(e: { message: string; code?: string } | null): string | null {
  if (!e) return null
  const m = mensagemErroAmigavel(e)
  return m ? m.replace(/^[A-Z_]+:\s*/, '') : null
}

export function useConsignacoes() {
  const [lista, setLista] = useState<Consignacao[]>([])
  const [regras, setRegras] = useState<RegrasConsignacao>(REGRAS_PADRAO)
  const [dono, setDono] = useState<boolean | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)

  const recarregar = useCallback(async () => {
    try {
      const atual = await lerLojaAtual()
      setDono(atual.dono)
      if (!atual.lojaId || !atual.dono) return
      const [c, cfg, va] = await Promise.all([
        db
          .from('consignacoes')
          .select('*, aparelho:aparelhos(id, nome, modelo, cor, capacidade_gb, bateria_saude, imei, imei2, status)')
          .eq('loja_id', atual.lojaId)
          .order('numero', { ascending: false }),
        db
          .from('configuracoes')
          .select('consignacao_comissao_pct, consignacao_comissao_minima, consignacao_prazo_dias, consignacao_max_aparelhos, consignacao_max_valor')
          .eq('loja_id', atual.lojaId)
          .maybeSingle(),
        supabase.from('vitrine_aparelhos').select('id, aparelho_id, codigo, status, preco_centavos').eq('loja_id', atual.lojaId).is('excluido_em', null),
      ])
      if (c.error) throw new Error(c.error.message)
      const porAparelho = new Map((va.data ?? []).map((v) => [v.aparelho_id as string, v]))
      setLista(
        (c.data ?? []).map((l) => {
          const n = normalizar(l as Record<string, unknown>)
          const v = n.aparelho_id ? porAparelho.get(n.aparelho_id) : undefined
          return { ...n, vitrine: v ? { id: v.id, codigo: v.codigo, status: v.status, preco_centavos: v.preco_centavos } : null }
        }),
      )
      if (cfg.data) {
        const d = cfg.data as Record<string, unknown>
        setRegras({
          comissao_pct: Number(d.consignacao_comissao_pct ?? REGRAS_PADRAO.comissao_pct),
          comissao_minima: Number(d.consignacao_comissao_minima ?? REGRAS_PADRAO.comissao_minima),
          prazo_dias: Number(d.consignacao_prazo_dias ?? REGRAS_PADRAO.prazo_dias),
          max_aparelhos: Number(d.consignacao_max_aparelhos ?? REGRAS_PADRAO.max_aparelhos),
          max_valor: Number(d.consignacao_max_valor ?? REGRAS_PADRAO.max_valor),
        })
      }
      setErro(null)
    } catch {
      setErro('Não consegui carregar as consignações agora. Confira a internet e tente de novo.')
    } finally {
      setCarregando(false)
    }
  }, [])

  useEffect(() => {
    void recarregar()
  }, [recarregar])
  useAtualizacaoAutomatica(recarregar, INTERVALO_PAINEL)

  const criar = useCallback(
    async (n: NovaConsignacao): Promise<{ error: string | null; id?: string }> => {
      const { data, error } = await db.rpc('phoneitz_criar_consignacao', { p: n })
      if (error) return { error: erroLegivel(error) }
      await recarregar()
      return { error: null, id: data as string }
    },
    [recarregar],
  )

  const atualizar = useCallback(
    async (id: string, mudanca: Partial<Pick<Consignacao, 'status' | 'repassado_em' | 'vence_em' | 'prazo_dias' | 'preco_anuncio' | 'preco_minimo' | 'dono_endereco' | 'dono_telefone' | 'observacoes'>>) => {
      const { error } = await db.from('consignacoes').update(mudanca).eq('id', id)
      if (error) return { error: erroLegivel(error) }
      await recarregar()
      return { error: null }
    },
    [recarregar],
  )

  const registrarRepasse = useCallback((id: string, data: string) => atualizar(id, { status: 'repassado', repassado_em: data }), [atualizar])
  const desfazerRepasse = useCallback((id: string) => atualizar(id, { status: 'vendido', repassado_em: null }), [atualizar])

  const devolver = useCallback(
    async (id: string) => {
      const { error } = await db.rpc('phoneitz_devolver_consignacao', { p_id: id })
      if (error) return { error: erroLegivel(error) }
      await recarregar()
      return { error: null }
    },
    [recarregar],
  )

  const salvarRegras = useCallback(
    async (r: RegrasConsignacao) => {
      const { lojaId } = await lerLojaAtual()
      if (!lojaId) return { error: 'Loja não encontrada.' }
      const { error } = await db
        .from('configuracoes')
        .update({
          consignacao_comissao_pct: r.comissao_pct,
          consignacao_comissao_minima: r.comissao_minima,
          consignacao_prazo_dias: r.prazo_dias,
          consignacao_max_aparelhos: r.max_aparelhos,
          consignacao_max_valor: r.max_valor,
        })
        .eq('loja_id', lojaId)
      if (error) return { error: erroLegivel(error) ?? 'Não consegui salvar as regras.' }
      await recarregar()
      return { error: null }
    },
    [recarregar],
  )

  return { lista, regras, dono, carregando, erro, recarregar, criar, atualizar, registrarRepasse, desfazerRepasse, devolver, salvarRegras }
}

/** Quais aparelhos são consignados e o mínimo do dono (sem dados pessoais). Funciona para o dono e para a equipe. */
export interface RegraDoConsignado extends RegraComissao {
  numero: number
  preco_minimo: number
  vence_em: string
}

export async function lerConsignadosNaLoja(): Promise<Map<string, RegraDoConsignado>> {
  const { data, error } = await db.rpc('phoneitz_consignados_na_loja')
  if (error || !Array.isArray(data)) return new Map()
  return new Map(
    (data as Record<string, unknown>[]).map((d) => [
      d.aparelho_id as string,
      { numero: Number(d.numero), preco_minimo: Number(d.preco_minimo), comissao_pct: Number(d.comissao_pct), comissao_minima: Number(d.comissao_minima), vence_em: String(d.vence_em) },
    ]),
  )
}

export function useConsignadosNaLoja() {
  const [mapa, setMapa] = useState<Map<string, RegraDoConsignado>>(new Map())
  const ler = useCallback(async () => setMapa(await lerConsignadosNaLoja()), [])
  useEffect(() => {
    void ler()
  }, [ler])
  useAtualizacaoAutomatica(ler, INTERVALO_PAINEL)
  return mapa
}
