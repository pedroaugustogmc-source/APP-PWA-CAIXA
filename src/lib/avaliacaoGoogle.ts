// Avaliação da loja no Google (fila aprovada pelo Pedro, 25/12/2026).
// O link fica em Ajustes; depois da venda, um toque abre o WhatsApp do cliente com a mensagem pronta.
import { linkWhatsapp } from './jarvisMensagens'

/** Mesma regra do banco (0058): https, domínio do Google, sem espaço, até 500 caracteres. */
const LINK = /^https:\/\/([a-z0-9-]+\.)*(google\.com|google\.com\.br|g\.page|goo\.gl)(\/|$)/i

export function linkAvaliacaoValido(link: string): boolean {
  const l = link.trim()
  return l.length >= 12 && l.length <= 500 && !/\s/.test(l) && LINK.test(l)
}

/** "IPHONE 14 PRO MAX" → "iPhone 14 Pro Max" (como o cliente escreve). */
export function nomeDoAparelhoParaCliente(nome: string): string {
  return nome
    .trim()
    .split(/\s+/)
    .map((p) => {
      const baixo = p.toLowerCase()
      if (baixo === 'iphone') return 'iPhone'
      if (/^\d+(gb|tb)$/i.test(p)) return p.toUpperCase()
      if (/^[a-záéíóúâêôãõç]+$/i.test(p) && p === p.toUpperCase()) return baixo.charAt(0).toUpperCase() + baixo.slice(1)
      return p
    })
    .join(' ')
}

/** Mensagem curta, no jeito do Pedro falar com cliente (sem cara de anúncio). */
export function mensagemPedirAvaliacao(e: { cliente?: string | null; aparelho?: string | null; link: string }): string {
  const nome = e.cliente?.trim().split(/\s+/)[0]
  const oi = nome ? `Oi, ${nome}!` : 'Oi!'
  const aparelho = e.aparelho ? `o ${nomeDoAparelhoParaCliente(e.aparelho)}` : 'o aparelho'
  return `${oi} Tá tudo certo com ${aparelho}? Se puder, deixa uma avaliação da loja no Google, me ajuda muito: ${e.link.trim()}`
}

/** Link do WhatsApp: com o número do cliente quando tem; sem número, a pessoa escolhe o contato. */
export function linkPedirAvaliacao(e: { cliente?: string | null; contato?: string | null; aparelho?: string | null; link: string }): string {
  const numero = (e.contato ?? '').replace(/\D/g, '')
  return linkWhatsapp(mensagemPedirAvaliacao(e), numero.length >= 10 ? numero : null)
}
