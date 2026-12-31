// Leitura e gravação da vitrine pelo painel. Toda consulta filtra pela loja atual:
// as regras do banco deixam qualquer pessoa ver o que está publicado em lojas no ar,
// então sem o filtro o painel mostraria aparelhos de outras lojas.

import type { AjusteFoto } from './padronizarFoto'
import { supabase } from './supabase'
import { mensagemErroAmigavel } from './erros'
import { prepararFoto, type Marca } from './fotosVitrine'
import { lerFaltaDoBanco } from './vitrine'
import type { EventoLoja } from './numerosLoja'
import type { Database } from '../types/database'

type Tabelas = Database['public']['Tables']
export type VitrineLoja = Tabelas['vitrine_lojas']['Row']
export type VitrineLojaPrivado = Tabelas['vitrine_lojas_privado']['Row']
export type VitrineAparelho = Tabelas['vitrine_aparelhos']['Row']
export type VitrineFoto = Tabelas['vitrine_fotos']['Row']
export type VitrineAviso = Tabelas['vitrine_avisos']['Row']
export type VitrinePendencia = Tabelas['vitrine_pendencias']['Row']
export type VitrineModelo = Tabelas['vitrine_modelos']['Row']
export type AtualizacaoAparelho = Tabelas['vitrine_aparelhos']['Update']

/** O que o painel precisa do estoque para cada aparelho da vitrine (custo fica só aqui, nunca vai para o site). */
export interface EstoqueResumo {
  id: string
  nome: string
  status: string
  custo_compra: number
  custos_extras: { label: string; valor: number }[]
  preco_sugerido: number | null
  data_compra: string
  /** Vendas registradas deste aparelho (preço e custo do momento da venda): o lucro de verdade do vendido. */
  venda_itens?: { preco_unitario: number; custo_unitario_snapshot: number | null; created_at: string }[] | null
}

export interface Resultado {
  erro: string | null
  falta?: string[]
}

const BUCKET = 'vitrine'

function erro(e: { message: string; code?: string } | null): Resultado {
  if (!e) return { erro: null }
  const falta = lerFaltaDoBanco(e.message)
  if (falta) return { erro: 'Falta preencher antes de publicar.', falta }
  return { erro: mensagemErroAmigavel(e) }
}

export function urlFoto(caminho: string): string {
  return supabase.storage.from(BUCKET).getPublicUrl(caminho).data.publicUrl
}

export async function lerLojaAtual(): Promise<{ lojaId: string | null; dono: boolean; nomeLoja: string | null }> {
  const { data: lojaId, error } = await supabase.rpc('phoneitz_current_loja_id')
  if (error || !lojaId) return { lojaId: null, dono: false, nomeLoja: null }
  // Sessão deste aparelho (não precisa de internet): o banco continua conferindo tudo pela própria regra de acesso.
  const [{ data: sessao }, { data: loja }] = await Promise.all([
    supabase.auth.getSession(),
    supabase.from('lojas').select('user_id, nome').eq('id', lojaId).maybeSingle(),
  ])
  return { lojaId, dono: !!loja && loja.user_id === sessao.session?.user.id, nomeLoja: loja?.nome ?? null }
}

export async function lerConfigVitrine(lojaId: string) {
  const [loja, privado] = await Promise.all([
    supabase.from('vitrine_lojas').select('*').eq('loja_id', lojaId).maybeSingle(),
    supabase.from('vitrine_lojas_privado').select('*').eq('loja_id', lojaId).maybeSingle(),
  ])
  return {
    config: loja.data,
    privado: privado.data,
    erro: mensagemErroAmigavel(loja.error ?? privado.error),
  }
}

export async function ligarVitrine(slug: string, nomePublico: string, cidade: string): Promise<Resultado> {
  const { error } = await supabase.rpc('vitrine_ligar', { p_slug: slug, p_nome_publico: nomePublico, p_cidade: cidade || null })
  return erro(error)
}

export async function salvarConfig(
  lojaId: string,
  config: Tabelas['vitrine_lojas']['Update'],
  privado: Tabelas['vitrine_lojas_privado']['Update'],
): Promise<Resultado> {
  const r1 = await supabase.from('vitrine_lojas').update(config).eq('loja_id', lojaId)
  if (r1.error) return erro(r1.error)
  const r2 = await supabase.from('vitrine_lojas_privado').update(privado).eq('loja_id', lojaId)
  return erro(r2.error)
}

export interface PainelVitrine {
  aparelhos: VitrineAparelho[]
  fotos: VitrineFoto[]
  estoque: Map<string, EstoqueResumo>
  pendencias: VitrinePendencia[]
  avisos: VitrineAviso[]
  modelos: Map<string, VitrineModelo>
  numeros: { visitas7: number; whatsapp7: number; visitas30: number; whatsapp30: number }
  erro: string | null
}

async function contar(lojaId: string, tipo: 'visita' | 'whatsapp', dias: number): Promise<number> {
  const desde = new Date(Date.now() - dias * 86_400_000).toISOString()
  const { count } = await supabase
    .from('vitrine_eventos')
    .select('id', { count: 'exact', head: true })
    .eq('loja_id', lojaId)
    .eq('tipo', tipo)
    .gte('criado_em', desde)
  return count ?? 0
}

export async function lerPainelVitrine(lojaId: string): Promise<PainelVitrine> {
  const [ap, fotos, pend, avisos, modelos, v7, w7, v30, w30] = await Promise.all([
    supabase.from('vitrine_aparelhos').select('*').eq('loja_id', lojaId).is('excluido_em', null),
    supabase.from('vitrine_fotos').select('*').eq('loja_id', lojaId).order('ordem'),
    supabase.from('vitrine_pendencias').select('*').eq('loja_id', lojaId).order('criado_em', { ascending: false }),
    supabase.from('vitrine_avisos').select('*').eq('loja_id', lojaId).order('criado_em', { ascending: false }).limit(200),
    supabase.from('vitrine_modelos').select('*').order('ordem'),
    contar(lojaId, 'visita', 7),
    contar(lojaId, 'whatsapp', 7),
    contar(lojaId, 'visita', 30),
    contar(lojaId, 'whatsapp', 30),
  ])
  const aparelhos = ap.data ?? []
  const estoque = new Map<string, EstoqueResumo>()
  if (aparelhos.length) {
    const { data } = await supabase
      .from('aparelhos')
      .select('id, nome, status, custo_compra, custos_extras, preco_sugerido, data_compra, venda_itens(preco_unitario, custo_unitario_snapshot, created_at)')
      .in(
        'id',
        aparelhos.map((a) => a.aparelho_id),
      )
    for (const e of data ?? []) estoque.set(e.id, e as EstoqueResumo)
  }
  return {
    aparelhos,
    fotos: fotos.data ?? [],
    estoque,
    pendencias: pend.data ?? [],
    avisos: avisos.data ?? [],
    modelos: new Map((modelos.data ?? []).map((m) => [m.slug, m])),
    numeros: { visitas7: v7, whatsapp7: w7, visitas30: v30, whatsapp30: w30 },
    erro: mensagemErroAmigavel(ap.error ?? fotos.error ?? pend.error ?? avisos.error ?? modelos.error),
  }
}

export async function salvarAparelhoVitrine(id: string, dados: AtualizacaoAparelho): Promise<Resultado> {
  const { error } = await supabase.from('vitrine_aparelhos').update(dados).eq('id', id)
  return erro(error)
}

export async function marcarAvisado(id: string, avisado: boolean): Promise<Resultado> {
  const { error } = await supabase
    .from('vitrine_avisos')
    .update({ avisado_em: avisado ? new Date().toISOString() : null })
    .eq('id', id)
  return erro(error)
}

/** Prepara a foto no celular (tamanhos, marca, sem GPS), envia os três arquivos e registra. Se o registro falhar, apaga os arquivos. */
export async function enviarFoto(
  aparelho: Pick<VitrineAparelho, 'id' | 'loja_id'>,
  arquivo: File,
  ordem: number,
  marca: Marca | null,
  ajuste?: AjusteFoto,
): Promise<Resultado> {
  let preparada
  try {
    preparada = await prepararFoto(arquivo, marca, ajuste)
  } catch (e) {
    return {
      erro: e instanceof Error && /grande|HEIC/.test(e.message) ? e.message : 'Não consegui abrir essa foto. Tente outra.',
    }
  }
  const base = `${aparelho.loja_id}/${aparelho.id}/${crypto.randomUUID()}`
  const caminhos = {
    miniatura: `${base}-p.${preparada.extensao}`,
    media: `${base}-m.${preparada.extensao}`,
    grande: `${base}-g.${preparada.extensao}`,
  }
  const armazem = supabase.storage.from(BUCKET)
  const envios = await Promise.all(
    (['miniatura', 'media', 'grande'] as const).map((t) =>
      armazem.upload(caminhos[t], preparada[t], { contentType: preparada.tipo, cacheControl: '31536000', upsert: false }),
    ),
  )
  const falhou = envios.find((r) => r.error)
  if (falhou) {
    await armazem.remove(Object.values(caminhos))
    return { erro: 'A foto não subiu. Confira a internet e tente de novo.' }
  }
  const { error } = await supabase.from('vitrine_fotos').insert({
    vitrine_aparelho_id: aparelho.id,
    ordem,
    caminho_miniatura: caminhos.miniatura,
    caminho_media: caminhos.media,
    caminho_grande: caminhos.grande,
    largura: preparada.largura,
    altura: preparada.altura,
  })
  if (error) {
    await armazem.remove(Object.values(caminhos))
    return erro(error)
  }
  return { erro: null }
}

export async function apagarFoto(foto: VitrineFoto): Promise<Resultado> {
  const { error } = await supabase.from('vitrine_fotos').delete().eq('id', foto.id)
  if (error) return erro(error)
  await supabase.storage.from(BUCKET).remove([foto.caminho_miniatura, foto.caminho_media, foto.caminho_grande])
  return { erro: null }
}

/** Grava a nova ordem das fotos (0, 1, 2…). */
export async function reordenarFotos(fotos: VitrineFoto[]): Promise<Resultado> {
  for (const [i, f] of fotos.entries()) {
    if (f.ordem === i) continue
    const { error } = await supabase.from('vitrine_fotos').update({ ordem: i }).eq('id', f.id)
    if (error) return erro(error)
  }
  return { erro: null }
}

// ---------- Ações rápidas da lista (as mesmas do painel antigo do site) ----------

const agoraISO = () => new Date().toISOString()

/** "Continua comigo": o aparelho ainda está na mão, zera a contagem de dias sem conferir. */
export function confirmarQueContinua(id: string): Promise<Resultado> {
  return salvarAparelhoVitrine(id, { conferido_em: agoraISO() })
}

/** "Manter reservado": renova a reserva por mais 24 horas (o prazo mínimo) sem mudar nada no site. */
export function manterReserva(id: string): Promise<Resultado> {
  return salvarAparelhoVitrine(id, { reservado_em: agoraISO(), reserva_ate: new Date(Date.now() + 24 * 3_600_000 + 60_000).toISOString() })
}

/** Troca o preço (o banco guarda o preço antigo riscado quando é uma baixa de verdade). */
export function mudarPreco(id: string, centavos: number): Promise<Resultado> {
  return salvarAparelhoVitrine(id, { preco_centavos: centavos })
}

/** Tira da vitrine e manda para a lixeira (o aparelho continua no estoque; dá para restaurar por 30 dias). */
export function mandarParaLixeira(id: string, vendido = false): Promise<Resultado> {
  // Vendido continua vendido (só some da loja): a venda e o estoque não mudam.
  return salvarAparelhoVitrine(id, vendido ? { excluido_em: agoraISO() } : { excluido_em: agoraISO(), status: 'rascunho' })
}

/** Volta da lixeira como rascunho, com fotos e dados como estavam. */
export function restaurarDaLixeira(id: string, vendido = false): Promise<Resultado> {
  // Vendido volta para a lista de vendidos da loja do jeito que estava.
  return salvarAparelhoVitrine(id, vendido ? { excluido_em: null } : { excluido_em: null, status: 'rascunho' })
}

export const DIAS_NA_LIXEIRA = 30

export interface ItemLixeira {
  aparelho: VitrineAparelho
  /** false quando o aparelho também foi apagado do estoque: aí não tem o que restaurar. */
  noEstoque: boolean
}

export async function listarLixeira(lojaId: string): Promise<{ itens: ItemLixeira[]; erro: string | null }> {
  const desde = new Date(Date.now() - DIAS_NA_LIXEIRA * 86_400_000).toISOString()
  const { data, error } = await supabase
    .from('vitrine_aparelhos')
    .select('*')
    .eq('loja_id', lojaId)
    .not('excluido_em', 'is', null)
    .gte('excluido_em', desde)
    .order('excluido_em', { ascending: false })
  if (error) return { itens: [], erro: mensagemErroAmigavel(error) }
  const lista = data ?? []
  const ids = lista.map((a) => a.aparelho_id)
  const noEstoque = new Set<string>()
  if (ids.length) {
    const { data: est } = await supabase.from('aparelhos').select('id').in('id', ids)
    for (const e of est ?? []) noEstoque.add(e.id)
  }
  return { itens: lista.map((a) => ({ aparelho: a, noEstoque: noEstoque.has(a.aparelho_id) })), erro: null }
}

export interface NumerosAparelho {
  visitas: number
  whatsapp: number
}

/** Visitas e toques no WhatsApp por aparelho, nos últimos `dias` dias. */
export async function numerosPorAparelho(lojaId: string, dias: number): Promise<{ porAparelho: Map<string, NumerosAparelho>; erro: string | null }> {
  const desde = new Date(Date.now() - dias * 86_400_000).toISOString()
  const porAparelho = new Map<string, NumerosAparelho>()
  const PAGINA = 1000
  for (let inicio = 0; inicio < 20_000; inicio += PAGINA) {
    const { data, error } = await supabase
      .from('vitrine_eventos')
      .select('vitrine_aparelho_id, tipo')
      .eq('loja_id', lojaId)
      .not('vitrine_aparelho_id', 'is', null)
      .gte('criado_em', desde)
      .order('id')
      .range(inicio, inicio + PAGINA - 1)
    if (error) return { porAparelho, erro: mensagemErroAmigavel(error) }
    for (const e of data ?? []) {
      const id = e.vitrine_aparelho_id as string
      const n = porAparelho.get(id) ?? { visitas: 0, whatsapp: 0 }
      if (e.tipo === 'visita') n.visitas++
      else n.whatsapp++
      porAparelho.set(id, n)
    }
    if (!data || data.length < PAGINA) break
  }
  return { porAparelho, erro: null }
}

// ---------- Vídeo do aparelho (como no painel antigo do site) ----------

export interface EtapaVideo {
  texto: string
  fracao: number | null
}

export interface VideoEnviado {
  erro: string | null
  notas?: string
}

/**
 * Prepara o vídeo no celular (sem perder qualidade quando já está em H.264 até Full HD), tira a capa com a marca,
 * envia tudo para a pasta da loja e registra no aparelho. Se algo falhar no meio, apaga o que subiu.
 * O vídeo antigo, se havia, é apagado só depois que o novo foi salvo.
 */
export async function enviarVideo(
  aparelho: Pick<VitrineAparelho, 'id' | 'loja_id' | 'video_caminho' | 'video_capa' | 'video_miniatura'>,
  arquivo: File,
  marca: Marca | null,
  aoMudarEtapa: (e: EtapaVideo) => void,
  sinal: AbortSignal,
): Promise<VideoEnviado> {
  const armazem = supabase.storage.from(BUCKET)
  const enviados: string[] = []
  try {
    aoMudarEtapa({ texto: 'Abrindo o vídeo', fracao: null })
    const { prepararVideo, enviarComProgresso } = await import('./videoVitrine')
    const v = await prepararVideo(arquivo, (f) => aoMudarEtapa({ texto: 'Preparando o vídeo', fracao: f }), sinal)

    aoMudarEtapa({ texto: 'Preparando a capa', fracao: null })
    const capa = await prepararFoto(v.quadroCapa, marca)

    const { data } = await supabase.auth.getSession()
    const token = data.session?.access_token
    if (!token) throw new Error('Sua sessão expirou. Entre de novo e tente outra vez.')

    const base = `${aparelho.loja_id}/${aparelho.id}/${crypto.randomUUID()}`
    const caminhos = {
      video: `${base}.mp4`,
      capa: `${base}-video-capa.${capa.extensao}`,
      miniatura: `${base}-video-miniatura.${capa.extensao}`,
    }
    const url = (import.meta.env.VITE_SUPABASE_URL as string) ?? ''
    const chave = (import.meta.env.VITE_SUPABASE_ANON_KEY as string) ?? ''
    aoMudarEtapa({ texto: 'Enviando', fracao: 0 })
    enviados.push(caminhos.video)
    await enviarComProgresso(
      `${url}/storage/v1/object/${BUCKET}/${caminhos.video}`,
      v.video,
      { Authorization: `Bearer ${token}`, apikey: chave, 'Content-Type': 'video/mp4', 'cache-control': 'max-age=31536000', 'x-upsert': 'false' },
      (f) => aoMudarEtapa({ texto: 'Enviando', fracao: f }),
      sinal,
    )
    aoMudarEtapa({ texto: 'Enviando a capa', fracao: null })
    for (const [caminho, blob] of [
      [caminhos.capa, capa.media],
      [caminhos.miniatura, capa.miniatura],
    ] as const) {
      enviados.push(caminho)
      const { error } = await armazem.upload(caminho, blob, { contentType: capa.tipo, cacheControl: '31536000', upsert: false })
      if (error) throw new Error('A capa do vídeo não subiu. Confira a internet e tente de novo.')
    }

    aoMudarEtapa({ texto: 'Salvando', fracao: null })
    const { error } = await supabase
      .from('vitrine_aparelhos')
      .update({
        video_caminho: caminhos.video,
        video_capa: caminhos.capa,
        video_miniatura: caminhos.miniatura,
        video_largura: v.largura,
        video_altura: v.altura,
        video_duracao: Math.round(v.duracao * 10) / 10,
      })
      .eq('id', aparelho.id)
    if (error) throw new Error(mensagemErroAmigavel(error) ?? 'Não consegui salvar o vídeo.')

    const antigos = [aparelho.video_caminho, aparelho.video_capa, aparelho.video_miniatura].filter((c): c is string => !!c)
    if (antigos.length) await armazem.remove(antigos)
    const notas = [
      v.semRecompressao ? 'Enviado com a qualidade original, sem recomprimir.' : 'Convertido para Full HD em qualidade alta, para tocar em qualquer celular.',
      v.semSom ? 'O vídeo ficou sem som.' : null,
    ]
      .filter(Boolean)
      .join(' ')
    return { erro: null, notas }
  } catch (e) {
    if (enviados.length) await armazem.remove(enviados).catch(() => undefined)
    return { erro: (e as Error).message || 'Não deu certo. Tente de novo.' }
  }
}

export async function apagarVideo(aparelho: Pick<VitrineAparelho, 'id' | 'video_caminho' | 'video_capa' | 'video_miniatura'>): Promise<Resultado> {
  const { error } = await supabase
    .from('vitrine_aparelhos')
    .update({ video_caminho: null, video_capa: null, video_miniatura: null, video_largura: null, video_altura: null, video_duracao: null })
    .eq('id', aparelho.id)
  if (error) return erro(error)
  const arquivos = [aparelho.video_caminho, aparelho.video_capa, aparelho.video_miniatura].filter((c): c is string => !!c)
  if (arquivos.length) await supabase.storage.from(BUCKET).remove(arquivos)
  return { erro: null }
}

/** Todos os eventos da loja no período (visitas e toques no WhatsApp), para a tela Números da loja. */
export async function lerEventosLoja(lojaId: string, dias: number): Promise<{ eventos: EventoLoja[]; erro: string | null }> {
  const desde = new Date(Date.now() - dias * 86_400_000).toISOString()
  const eventos: EventoLoja[] = []
  const PAGINA = 1000
  for (let inicio = 0; inicio < 50_000; inicio += PAGINA) {
    const { data, error } = await supabase
      .from('vitrine_eventos')
      .select('vitrine_aparelho_id, tipo, origem, criado_em')
      .eq('loja_id', lojaId)
      .gte('criado_em', desde)
      .order('id')
      .range(inicio, inicio + PAGINA - 1)
    if (error) return { eventos, erro: mensagemErroAmigavel(error) }
    eventos.push(...((data ?? []) as EventoLoja[]))
    if (!data || data.length < PAGINA) break
  }
  return { eventos, erro: null }
}

