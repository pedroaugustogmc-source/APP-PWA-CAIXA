// Identidade visual da loja: logo + cores (pedido do Pedro, 24/12/2026).
// Guarda no banco (tabela identidade_visual, ver 0050) e aplica no painel e na loja dos clientes.
// Uma cópia fica no aparelho para a tela já abrir com as cores certas, sem piscar.
import { useSyncExternalStore } from 'react'
import { supabase } from './supabase'
import { aplicarTema, coresDaLogo, temaDasCores, temaSeguro, type Tema } from './temaDaLogo'

export interface Identidade {
  lojaId: string
  logo: string | null
  tema: Tema | null
}

const CHAVE = 'phoneitz-identidade'
const LOGO_OK = /^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/
const LIMITE_LOGO = 380_000

// As consultas usam uma tabela nova, ainda fora dos tipos gerados.
type Consulta = {
  from: (t: string) => {
    select: (c: string) => { eq: (k: string, v: string) => { maybeSingle: () => Promise<{ data: unknown; error: { message: string } | null }> } }
    upsert: (v: Record<string, unknown>, o?: { onConflict?: string }) => Promise<{ error: { message: string } | null }>
    delete: () => { eq: (k: string, v: string) => Promise<{ error: { message: string } | null }> }
  }
}
const db = supabase as unknown as Consulta

let atual: Identidade | null = lerCopia()
const ouvintes = new Set<() => void>()

function avisar() {
  for (const o of ouvintes) o()
}

function lerCopia(): Identidade | null {
  try {
    const bruto = JSON.parse(localStorage.getItem(CHAVE) ?? 'null') as Partial<Identidade> | null
    if (!bruto || typeof bruto.lojaId !== 'string') return null
    return { lojaId: bruto.lojaId, logo: typeof bruto.logo === 'string' && LOGO_OK.test(bruto.logo) ? bruto.logo : null, tema: temaSeguro(bruto.tema) }
  } catch {
    return null
  }
}

function guardarCopia(i: Identidade | null) {
  try {
    if (i && (i.logo || i.tema)) localStorage.setItem(CHAVE, JSON.stringify(i))
    else localStorage.removeItem(CHAVE)
  } catch {
    /* sem espaço no aparelho: segue sem cópia */
  }
}

/** Aplica a identidade no app inteiro e guarda a cópia no aparelho. null = cores padrão. */
export function usarIdentidade(i: Identidade | null, guardar = true): void {
  atual = i && (i.logo || i.tema) ? i : null
  aplicarTema(atual?.tema ?? null)
  if (guardar) guardarCopia(atual)
  avisar()
}

/** Na abertura do app: aplica a cópia do aparelho antes da primeira tela. */
export function aplicarIdentidadeSalva(): void {
  aplicarTema(atual?.tema ?? null)
}

export function useIdentidade(): Identidade | null {
  return useSyncExternalStore(
    (o) => {
      ouvintes.add(o)
      return () => ouvintes.delete(o)
    },
    () => atual,
    () => null,
  )
}

/** Lê do banco a identidade da loja (o banco só devolve se a pessoa pode ver). */
export async function carregarIdentidade(lojaId: string): Promise<Identidade | null> {
  const { data, error } = await db.from('identidade_visual').select('logo_dados, tema').eq('loja_id', lojaId).maybeSingle()
  if (error) throw new Error(error.message)
  const linha = data as { logo_dados?: unknown; tema?: unknown } | null
  if (!linha) return null
  const logo = typeof linha.logo_dados === 'string' && LOGO_OK.test(linha.logo_dados) ? linha.logo_dados : null
  return { lojaId, logo, tema: temaSeguro(linha.tema) }
}

/** Busca e aplica. Se a loja não tiver identidade, volta às cores padrão. Erro de rede: mantém o que já está. */
export async function sincronizarIdentidade(lojaId: string): Promise<void> {
  try {
    const i = await carregarIdentidade(lojaId)
    usarIdentidade(i)
  } catch {
    /* sem conexão: fica com a cópia do aparelho */
  }
}

export async function salvarIdentidade(i: Identidade): Promise<{ error: string | null }> {
  const { error } = await db.from('identidade_visual').upsert({
    loja_id: i.lojaId,
    logo_dados: i.logo,
    tema: i.tema,
    atualizado_em: new Date().toISOString(),
  }, { onConflict: 'loja_id' })
  if (error) return { error: 'Não consegui salvar a identidade visual. Confira a conexão e tente de novo.' }
  usarIdentidade(i)
  return { error: null }
}

export async function voltarAoPadrao(lojaId: string): Promise<{ error: string | null }> {
  const { error } = await db.from('identidade_visual').delete().eq('loja_id', lojaId)
  if (error) return { error: 'Não consegui voltar às cores padrão agora. Tente de novo.' }
  usarIdentidade(null)
  return { error: null }
}

export class ErroLogo extends Error {}

function carregarImagem(arquivo: File): Promise<HTMLImageElement> {
  return new Promise((ok, falha) => {
    const url = URL.createObjectURL(arquivo)
    const img = new Image()
    img.onload = () => ok(img)
    img.onerror = () => falha(new ErroLogo('Não consegui abrir essa imagem. Use PNG, JPG ou WebP.'))
    img.src = url
  })
}

function desenhar(img: HTMLImageElement, maximo: number): HTMLCanvasElement {
  const escala = Math.min(1, maximo / Math.max(img.naturalWidth, img.naturalHeight))
  const tela = document.createElement('canvas')
  tela.width = Math.max(1, Math.round(img.naturalWidth * escala))
  tela.height = Math.max(1, Math.round(img.naturalHeight * escala))
  const ctx = tela.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new ErroLogo('Este aparelho não conseguiu ler a imagem.')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, 0, 0, tela.width, tela.height)
  return tela
}

/**
 * Prepara a logo escolhida: confere o tipo, diminui, tira as cores e devolve a imagem pronta para guardar.
 * SVG não é aceito (pode carregar código).
 */
export async function prepararLogo(arquivo: File): Promise<{ logo: string; tema: Tema }> {
  if (!/^image\/(png|jpeg|webp)$/.test(arquivo.type)) throw new ErroLogo('Use uma imagem PNG, JPG ou WebP (de preferência PNG com fundo transparente).')
  if (arquivo.size > 15 * 1024 * 1024) throw new ErroLogo('Essa imagem é grande demais (mais de 15 MB).')
  const img = await carregarImagem(arquivo)
  try {
    const amostra = desenhar(img, 120)
    const pixels = amostra.getContext('2d')!.getImageData(0, 0, amostra.width, amostra.height).data
    const tema = temaDasCores(coresDaLogo(pixels))
    if (!tema) throw new ErroLogo('Não achei cor nessa imagem (está toda branca ou transparente). Tente outra versão da logo.')
    for (const maximo of [480, 360, 240, 160]) {
      const tela = desenhar(img, maximo)
      for (const tipo of ['image/webp', 'image/png']) {
        const dados = tela.toDataURL(tipo, 0.9)
        if (dados.startsWith(`data:${tipo}`) && dados.length <= LIMITE_LOGO && LOGO_OK.test(dados)) return { logo: dados, tema }
      }
    }
    throw new ErroLogo('Não consegui deixar a logo leve o bastante. Tente uma versão mais simples.')
  } finally {
    URL.revokeObjectURL(img.src)
  }
}
