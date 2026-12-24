// A loja do cliente mora dentro do app PHONEITZ: lê o mesmo banco, tabelas vitrine_*.
export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL ?? ''
export const SUPABASE_CHAVE_PUBLICA: string = import.meta.env.VITE_SUPABASE_ANON_KEY ?? ''

/** Sempre o banco do sistema (plataforma unida). */
export const FONTE_SISTEMA = true

/** Qual loja o endereço /loja mostra. Cada lojista terá o seu endereço quando a plataforma for vendida. */
export const LOJA_SLUG: string = import.meta.env.VITE_LOJA_PADRAO ?? 'phoneitz'

/** Prefixo das páginas da loja dentro do app. */
export const BASE_LOJA = '/loja'

export function siteUrl(): string {
  return typeof window === 'undefined' ? '' : window.location.origin
}

export function urlFoto(caminho: string): string {
  if (caminho.startsWith('/')) return caminho
  return `${SUPABASE_URL}/storage/v1/object/public/vitrine/${caminho}`
}

export function urlVideo(caminho: string): string {
  if (caminho.startsWith('/')) return caminho
  return `${SUPABASE_URL}/storage/v1/object/public/vitrine/${caminho}`
}
