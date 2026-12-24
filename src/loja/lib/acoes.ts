import { supabase } from '../../lib/supabase'
import { lerEscolhaModelo } from './avisos'
import { CAPACIDADES_TODAS, modeloApple } from './catalogo-apple'
import { normalizarWhatsapp } from './whatsapp'

export type EstadoAviso = { ok: boolean; mensagem?: string; enviado?: boolean }

/** De qual loja é o pedido e se é prévia (quem está vendo é da equipe). Preenchido pela página da loja. */
export const lojaDoAviso: { lojaId: string | null; previa: boolean; equipe: boolean } = { lojaId: null, previa: false, equipe: false }

/** "Me avise quando chegar": o cliente deixa nome e WhatsApp para o modelo que procura. */
export async function pedirAviso(_anterior: EstadoAviso, f: FormData): Promise<EstadoAviso> {
  // Campo escondido: só robô preenche. Responde como se tivesse dado certo e não grava nada.
  if (String(f.get('site') ?? '').trim()) return { ok: true, enviado: true, mensagem: 'Pronto!' }

  const escolha = lerEscolhaModelo(String(f.get('modelo') ?? ''))
  if (!escolha) return { ok: false, mensagem: 'Escolha o modelo que você procura.' }

  const capTexto = String(f.get('capacidade') ?? '')
  const capacidade = capTexto ? Number(capTexto) : null
  if (capacidade !== null) {
    const validas: readonly number[] = escolha.modelo_slug ? (modeloApple(escolha.modelo_slug)?.capacidades ?? []) : CAPACIDADES_TODAS
    if (!validas.includes(capacidade)) return { ok: false, mensagem: 'Essa capacidade não existe para esse modelo.' }
  }

  const nome = String(f.get('nome') ?? '').trim().replace(/\s+/g, ' ')
  if (nome.length < 2 || nome.length > 60) return { ok: false, mensagem: 'Escreva seu nome.' }

  const whatsapp = normalizarWhatsapp(String(f.get('whatsapp') ?? ''))
  if (!whatsapp) return { ok: false, mensagem: 'Confira o WhatsApp: DDD e número, por exemplo (99) 99123-4567.' }

  if (f.get('aceito') !== 'on') return { ok: false, mensagem: 'Marque que aceita receber o aviso no WhatsApp.' }

  const primeiroNome = nome.split(' ')[0]
  const sucesso: EstadoAviso = {
    ok: true,
    enviado: true,
    mensagem: `Pronto, ${primeiroNome}! Assim que chegar, a gente te chama no WhatsApp.`,
  }

  // Quem está logado no app (equipe) só testa o formulário: não grava pedido de mentira na lista.
  if (lojaDoAviso.equipe) return { ...sucesso, mensagem: 'Prévia: o formulário funcionou, mas pedido feito por quem está logado no painel não é gravado.' }
  if (!lojaDoAviso.lojaId) return { ok: false, mensagem: 'Não deu para registrar agora. Tente de novo em instantes.' }

  const { error } = await supabase
    .from('vitrine_avisos')
    .insert({ ...escolha, loja_id: lojaDoAviso.lojaId, capacidade_gb: capacidade, nome, whatsapp } as never)
  if (error) {
    if (error.code === '23505') return { ...sucesso, mensagem: `Você já está na lista, ${primeiroNome}. Assim que chegar, a gente te chama.` }
    return { ok: false, mensagem: 'Não deu para registrar agora. Tente de novo em instantes.' }
  }
  return sucesso
}
