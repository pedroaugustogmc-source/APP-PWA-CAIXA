/**
 * Endereço da loja para mandar ao cliente (bio, WhatsApp, QR do laudo).
 * Pedido do Pedro (30/12/2026): o link não pode mudar a cada atualização. Na prévia
 * (phoneitz-git-...vercel.app) e no computador de teste, usa sempre o endereço oficial.
 */
export const ENDERECO_OFICIAL = 'https://phoneitz-pedrocastro.vercel.app'

export function enderecoPublico(origem: string = typeof window === 'undefined' ? '' : window.location.origin): string {
  if (!origem) return ENDERECO_OFICIAL
  let host = ''
  try {
    host = new URL(origem).hostname
  } catch {
    return ENDERECO_OFICIAL
  }
  if (host === 'localhost' || host === '127.0.0.1' || /-git-|-[a-z0-9]{9}-/.test(host) || (host.endsWith('.vercel.app') && host !== new URL(ENDERECO_OFICIAL).hostname)) return ENDERECO_OFICIAL
  return origem
}
