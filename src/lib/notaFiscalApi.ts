import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { gerarPdfNota, impressaoDigital } from './notaFiscalPdf'
import { nomeDoArquivo, type DadosNota } from './notaFiscal'

// Banco da nota fiscal (0057): o número e o código saem do banco; o PDF vai para o cofre privado
// "comprovantes" (<loja_id>/<numero>.pdf), sem sobrescrever; a impressão digital fica registrada.

const COFRE = 'comprovantes'
const db = () => supabase as unknown as SupabaseClient

export interface ComprovanteRegistro {
  id: string
  loja_id: string
  numero: string
  venda_id: string | null
  dados: DadosNota
  codigo: string
  sha256: string | null
  arquivo_path: string | null
  situacao: 'emitido' | 'cancelado'
  cancelado_motivo: string | null
  cancelado_em: string | null
  criado_em: string
}

export interface NotaEmitida {
  registro: { id: string; numero: string; codigo: string; dados: DadosNota }
  blob: Blob
  sha256: string | null
  arquivoSalvo: boolean
  nomeArquivo: string
}

/** Mensagem do banco sem o prefixo técnico. */
function limparErro(msg: string): string {
  return msg.replace(/^.*?Não emitido\. Corrija: /, 'Corrija: ').replace(/^ERROR:\s*/, '')
}

/** Emite: número e código no banco, PDF no celular, cofre e impressão digital. */
export async function emitirNota(vendaId: string | null, dados: Omit<DadosNota, 'numero'>): Promise<NotaEmitida> {
  const { data, error } = await db().rpc('phoneitz_emitir_comprovante', { p_venda_id: vendaId, p_dados: dados })
  if (error) throw new Error(limparErro(error.message))
  const registro = data as NotaEmitida['registro']
  return gerarESalvar(registro)
}

/** Gera o PDF de um comprovante já emitido e guarda no cofre (quando o arquivo ainda não foi salvo). */
export async function gerarESalvar(registro: { id: string; numero: string; codigo: string; dados: DadosNota; loja_id?: string }): Promise<NotaEmitida> {
  const blob = await gerarPdfNota({ dados: registro.dados, codigo: registro.codigo })
  const sha256 = await impressaoDigital(blob)
  const nomeArquivo = nomeDoArquivo(registro.dados)
  let arquivoSalvo = false
  try {
    const loja = registro.loja_id ?? ((await supabase.rpc('phoneitz_current_loja_id')).data as string | null)
    if (loja) {
      const caminho = `${loja}/${registro.numero}.pdf`
      const up = await supabase.storage.from(COFRE).upload(caminho, blob, { contentType: 'application/pdf', upsert: false })
      if (!up.error) {
        const r = await db().rpc('phoneitz_registrar_arquivo_comprovante', { p_id: registro.id, p_sha256: sha256, p_caminho: caminho })
        arquivoSalvo = !r.error
      }
    }
  } catch {
    arquivoSalvo = false
  }
  return { registro, blob, sha256, arquivoSalvo, nomeArquivo }
}

export async function listarNotas(): Promise<ComprovanteRegistro[]> {
  const { data, error } = await db().from('comprovantes_venda').select('*').order('criado_em', { ascending: false }).limit(200)
  if (error) {
    // Antes da migração 0057 a tabela não existe: o histórico fica vazio, o resto da tela funciona.
    if (/does not exist|schema cache|relation/i.test(error.message)) return []
    throw new Error(error.message)
  }
  return (data ?? []) as ComprovanteRegistro[]
}

/** Baixa o PDF guardado no cofre. */
export async function baixarArquivoNota(c: ComprovanteRegistro): Promise<Blob> {
  if (!c.arquivo_path) throw new Error('Este comprovante ainda não tem arquivo salvo.')
  const { data, error } = await supabase.storage.from(COFRE).download(c.arquivo_path)
  if (error || !data) throw new Error('Não consegui abrir o arquivo agora. Confira a internet.')
  return data
}

export async function cancelarNota(id: string, motivo: string): Promise<void> {
  const { error } = await db().rpc('phoneitz_cancelar_comprovante', { p_id: id, p_motivo: motivo })
  if (error) throw new Error(limparErro(error.message))
}

/** Conferir um PDF apresentado: a impressão digital tem que bater com a de um comprovante registrado. */
export async function conferirArquivo(arquivo: Blob): Promise<{ sha256: string; registro: ComprovanteRegistro | null }> {
  const sha256 = await impressaoDigital(arquivo)
  const { data } = await db().from('comprovantes_venda').select('*').eq('sha256', sha256).maybeSingle()
  return { sha256, registro: (data as ComprovanteRegistro | null) ?? null }
}

/** Abre o PDF numa aba nova (ou baixa, se o navegador bloquear). */
export function abrirPdf(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob)
  const aba = window.open(url, '_blank', 'noopener')
  if (!aba) baixarPdf(blob, nome)
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export function baixarPdf(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Manda o PDF como ARQUIVO (WhatsApp e outros) pelo compartilhar do celular; sem isso, baixa. */
export async function compartilharPdf(blob: Blob, nome: string): Promise<'compartilhado' | 'baixado'> {
  try {
    const arquivo = new File([blob], nome, { type: 'application/pdf' })
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
    if (nav.share && nav.canShare?.({ files: [arquivo] })) {
      await nav.share({ files: [arquivo], title: nome })
      return 'compartilhado'
    }
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') return 'compartilhado'
  }
  baixarPdf(blob, nome)
  return 'baixado'
}
