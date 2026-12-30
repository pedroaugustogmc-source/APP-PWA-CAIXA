// Fotos de entrada do consignado (aprovado pelo Pedro, 25/12/2026, noite): obrigatórias e com data.
// Ficam num cofre privado (só o dono vê), não se trocam e não se apagam: são a prova do estado em que o aparelho chegou.
import { supabase } from './supabase'
import { prepararFotoProva } from './fotosVitrine'

export const COFRE_CONSIGNACOES = 'consignacoes'

export const LADOS_ENTRADA = [
  { id: 'frente', titulo: 'Frente', dica: 'Tela desligada, sem reflexo' },
  { id: 'verso', titulo: 'Verso', dica: 'Traseira e câmeras' },
  { id: 'tela', titulo: 'Tela ligada', dica: 'Fundo branco, sem mancha' },
  { id: 'sobre', titulo: 'Tela Sobre', dica: 'Ajustes › Geral › Sobre (IMEI)' },
] as const
export type LadoEntrada = (typeof LADOS_ENTRADA)[number]['id']

export interface FotoConsignacao {
  id: string
  lado: string
  caminho: string
  tirada_em: string
}

export function ladosFaltando(fotos: Pick<FotoConsignacao, 'lado'>[]): LadoEntrada[] {
  return LADOS_ENTRADA.map((l) => l.id).filter((id) => !fotos.some((f) => f.lado === id))
}

const db = supabase as unknown as {
  from: (t: string) => {
    select: (c: string) => { eq: (k: string, v: string) => { order: (c: string) => PromiseLike<{ data: FotoConsignacao[] | null; error: unknown }> } }
    insert: (v: Record<string, unknown>) => PromiseLike<{ error: { message: string } | null }>
  }
}

export async function lerFotosConsignacao(consignacaoId: string): Promise<{ fotos: FotoConsignacao[]; urls: Record<string, string> }> {
  const urls: Record<string, string> = {}
  try {
    const { data } = await db.from('consignacao_fotos').select('id, lado, caminho, tirada_em').eq('consignacao_id', consignacaoId).order('tirada_em')
    const fotos = Array.isArray(data) ? data : []
    if (fotos.length) {
      try {
        const { data: assinadas } = await supabase.storage.from(COFRE_CONSIGNACOES).createSignedUrls(
          fotos.map((f) => f.caminho),
          3600,
        )
        for (const a of Array.isArray(assinadas) ? assinadas : []) if (a.path && a.signedUrl) urls[a.path] = a.signedUrl
      } catch {
        /* sem internet ou cofre fora do ar: mostra as fotos registradas sem a miniatura */
      }
    }
    return { fotos, urls }
  } catch {
    return { fotos: [], urls }
  }
}

export async function enviarFotoConsignacao(lojaId: string, consignacaoId: string, lado: LadoEntrada, arquivo: File): Promise<{ error: string | null }> {
  try {
    const foto = await prepararFotoProva(arquivo)
    const caminho = `${lojaId}/${consignacaoId}/${lado}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${foto.extensao}`
    const up = await supabase.storage.from(COFRE_CONSIGNACOES).upload(caminho, foto.blob, { contentType: foto.tipo, upsert: false, cacheControl: '3600' })
    if (up.error) return { error: 'Não consegui enviar a foto. Confira a internet e tente de novo.' }
    const reg = await db.from('consignacao_fotos').insert({ consignacao_id: consignacaoId, lado, caminho })
    if (reg.error) return { error: 'A foto subiu, mas não consegui registrar. Tente de novo.' }
    return { error: null }
  } catch {
    return { error: 'Não consegui preparar a foto. Tente outra.' }
  }
}

export function linkAcompanhamento(token: string, origem = typeof window !== 'undefined' ? window.location.origin : ''): string {
  return `${origem}/loja/consignado/${token}`
}
