// WhatsApp e Instagram da loja, do jeito que a pessoa digita para o formato que o banco aceita.
import { normalizarWhatsapp } from '../loja/lib/whatsapp'

/** Aceita "@loja", "loja" ou o link do perfil. Vazio vira null; inválido vira undefined. */
export function normalizarInstagram(texto: string): string | null | undefined {
  const limpo = texto
    .trim()
    .replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, '')
    .replace(/[/?#].*$/, '')
    .replace(/^@+/, '')
  if (!limpo) return texto.trim() ? undefined : null
  return /^[A-Za-z0-9._]{1,30}$/.test(limpo) ? limpo : undefined
}

/** Vazio vira null; número que não é de celular ou fixo brasileiro vira undefined. */
export function lerWhatsappDigitado(texto: string): string | null | undefined {
  if (!texto.trim()) return null
  return normalizarWhatsapp(texto) ?? undefined
}
