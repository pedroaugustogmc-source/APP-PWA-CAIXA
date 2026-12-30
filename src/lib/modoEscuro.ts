// Modo escuro do painel (fila aprovada pelo Pedro, 25/12/2026).
// Vale só dentro do painel admin: a loja do cliente, o laudo, o login e o "Mostrar ao cliente" continuam claros.
// A escolha fica guardada no aparelho (cada celular escolhe o seu): Claro, Escuro ou Igual ao celular.
import { useSyncExternalStore } from 'react'
import { definirEscuro } from './temaDaLogo'

export type PreferenciaTema = 'claro' | 'escuro' | 'auto'

const CHAVE = 'phoneitz-aparencia'
const ouvintes = new Set<() => void>()
const midia: MediaQueryList | null = typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null

function ler(): PreferenciaTema {
  try {
    const v = localStorage.getItem(CHAVE)
    return v === 'escuro' || v === 'auto' ? v : 'claro'
  } catch {
    return 'claro'
  }
}

let preferencia: PreferenciaTema = ler()
let painelAberto = false

/** true quando a tela do painel deve ficar escura agora. */
export function escuroAgora(): boolean {
  if (!painelAberto) return false
  return preferencia === 'escuro' || (preferencia === 'auto' && !!midia?.matches)
}

function atualizar() {
  definirEscuro(escuroAgora())
  for (const o of ouvintes) o()
}

midia?.addEventListener?.('change', () => {
  if (preferencia === 'auto') atualizar()
})

export function preferenciaTema(): PreferenciaTema {
  return preferencia
}

export function definirPreferenciaTema(p: PreferenciaTema): void {
  preferencia = p
  try {
    localStorage.setItem(CHAVE, p)
  } catch {
    /* sem espaço no aparelho: vale até fechar o app */
  }
  atualizar()
}

/** O painel avisa quando abre e quando fecha (a loja do cliente nunca fica escura). */
export function marcarPainelAberto(aberto: boolean): void {
  painelAberto = aberto
  atualizar()
}

/** Rotas que nunca ficam escuras: loja do cliente, catálogo antigo, login e troca de senha. */
export function rotaSempreClara(caminho: string): boolean {
  return /^\/(loja|catalogo|paineladmin|painel-admin|login|nova-senha)(\/|$)/.test(caminho)
}

/** Na abertura: já escurece antes da primeira tela (sem piscar claro) quando é o painel de quem está logado. */
export function prepararModoNaAbertura(caminho: string): void {
  let logado = false
  try {
    logado = Object.keys(localStorage).some((k) => /^sb-.+-auth-token$/.test(k))
  } catch {
    /* sem acesso ao armazenamento: abre claro */
  }
  if (logado && !rotaSempreClara(caminho)) marcarPainelAberto(true)
}

export function usePreferenciaTema(): PreferenciaTema {
  return useSyncExternalStore(
    (o) => {
      ouvintes.add(o)
      return () => ouvintes.delete(o)
    },
    () => preferencia,
    () => 'claro' as PreferenciaTema,
  )
}

/** Para testes: relê a preferência guardada. */
export function _recarregarPreferencia(): void {
  preferencia = ler()
}
