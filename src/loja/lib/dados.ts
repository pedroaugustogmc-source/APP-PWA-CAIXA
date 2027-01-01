// Leitura da loja do cliente, direto do banco do app (mesma conexão do painel).
// Para o público, as regras do banco só deixam ver aparelho publicado de loja com a vitrine ligada.
// Quem é da equipe da loja e está logado vê também os rascunhos, numa prévia (o cliente nunca vê).
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import { aparelhoDaVitrine, aparelhosDaVitrine, CAMPOS_VITRINE, configDaLoja, type LojaVitrine } from './dados-sistema'
import { LOJA_SLUG } from './supabase/config'
import type { AparelhoCompleto, Configuracoes } from './tipos'

// As consultas usam relações (modelo e fotos) montadas em texto; sem o tipo gerado para não travar a conta do TypeScript.
const db = supabase as unknown as SupabaseClient

const CAMPOS_LOJA =
  'loja_id, slug, nome_publico, cidade, ativa, whatsapp, mensagem_padrao, instagram, taxas_bp, garantia_padrao, texto_como_comprar, texto_garantia_trocas, mostrar_vendidos, aviso_topo, marca_nas_fotos'

export interface LojaCarregada {
  loja: LojaVitrine | null
  config: Configuracoes
  /** Prévia: a loja ainda está fora do ar e quem está vendo é da equipe (logado). */
  previa: boolean
  /** Alguém logado no app está vendo (não conta visita nem clique). */
  equipe: boolean
}

export async function buscarLoja(slug: string = LOJA_SLUG): Promise<LojaCarregada> {
  const [{ data, error }, { data: sessao }] = await Promise.all([
    db.from('vitrine_lojas').select(CAMPOS_LOJA).eq('slug', slug).maybeSingle(),
    supabase.auth.getSession(),
  ])
  if (error) throw new Error(`Não foi possível ler a loja: ${error.message}`)
  const loja = (data as LojaVitrine | null) ?? null
  const equipe = !!sessao.session
  const config = configDaLoja(loja)
  if (loja) {
    // Dados do vendedor para o rodapé (só aparece o que o lojista preencheu). Se falhar, o site segue sem eles.
    const { data: v } = await db.rpc('vitrine_vendedor', { p_slug: slug })
    const linha = (Array.isArray(v) ? v[0] : v) as Partial<Configuracoes> | null | undefined
    if (linha) {
      config.vendedor_nome = linha.vendedor_nome ?? null
      config.vendedor_documento = linha.vendedor_documento ?? null
      config.vendedor_endereco = linha.vendedor_endereco ?? null
      config.vendedor_email = linha.vendedor_email ?? null
    }
  }
  return { loja, config, previa: !!loja && !loja.ativa && equipe, equipe }
}

/** Aparelhos à venda (reservado fica fora), mais recentes primeiro. Na prévia entram também os rascunhos. */
export async function buscarCatalogo(loja: LojaVitrine, previa: boolean): Promise<AparelhoCompleto[]> {
  const status = previa ? ['disponivel', 'rascunho'] : ['disponivel']
  const { data, error } = await db
    .from('vitrine_aparelhos')
    .select(CAMPOS_VITRINE)
    .eq('loja_id', loja.loja_id)
    .in('status', status)
    .is('excluido_em', null)
    .order('publicado_em', { ascending: false, nullsFirst: false })
    .order('criado_em', { ascending: false })
  if (error) throw new Error(`Não foi possível ler o estoque: ${error.message}`)
  const lista = aparelhosDaVitrine(data as unknown as Record<string, unknown>[])
  // Publicados primeiro, rascunhos depois (só na prévia).
  return [...lista.filter((a) => a.status === 'disponivel'), ...lista.filter((a) => a.status !== 'disponivel')]
}

export async function buscarVendidosRecentes(loja: LojaVitrine, limite = 500): Promise<AparelhoCompleto[]> {
  const { data, error } = await db
    .from('vitrine_aparelhos')
    .select(CAMPOS_VITRINE)
    .eq('loja_id', loja.loja_id)
    .eq('status', 'vendido')
    .is('excluido_em', null)
    .order('vendido_em', { ascending: false })
    .limit(limite)
  if (error) throw new Error(`Não foi possível ler os vendidos: ${error.message}`)
  return aparelhosDaVitrine(data as unknown as Record<string, unknown>[])
}

/** Tira um vendido da lista da loja (vai para a lixeira do painel; a venda e o estoque não mudam). Só funciona logado. */
export async function tirarVendidoDaLoja(id: string): Promise<void> {
  const { error } = await db.from('vitrine_aparelhos').update({ excluido_em: new Date().toISOString() }).eq('id', id).eq('status', 'vendido')
  if (error) throw new Error('Não deu para tirar agora. Tente de novo.')
}

/** Um aparelho pelo endereço. Reservado não abre para o cliente; rascunho só abre na prévia. */
export async function buscarAparelhoPorSlug(loja: LojaVitrine, slug: string, previa: boolean): Promise<AparelhoCompleto | null> {
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) return null
  const { data, error } = await db
    .from('vitrine_aparelhos')
    .select(CAMPOS_VITRINE)
    .eq('loja_id', loja.loja_id)
    .eq('slug', slug)
    .is('excluido_em', null)
    .maybeSingle()
  if (error) throw new Error(`Não foi possível ler o aparelho: ${error.message}`)
  if (!data) return null
  const status = (data as { status?: string }).status
  if (status === 'reservado') return null
  if (status === 'rascunho' && !previa) return null
  return aparelhoDaVitrine(data as unknown as Record<string, unknown>)
}
