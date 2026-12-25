import { useSyncExternalStore } from 'react'

// O olho do Início (pedido do Pedro, 25/12/2026): um toque esconde os valores ("R$ ••••••"), outro mostra.
// A escolha fica guardada neste aparelho e vale para todos os cartões ao mesmo tempo.
const CHAVE = 'phoneitz.valoresOcultos'
export const MASCARA_VALOR = 'R$ ••••••'

function ler(): boolean {
  try {
    return localStorage.getItem(CHAVE) === '1'
  } catch {
    return false
  }
}

let atual = typeof window !== 'undefined' ? ler() : false
const ouvintes = new Set<() => void>()

export function definirValoresOcultos(ocultos: boolean) {
  atual = ocultos
  try {
    if (ocultos) localStorage.setItem(CHAVE, '1')
    else localStorage.removeItem(CHAVE)
  } catch {
    /* sem armazenamento: vale só nesta visita */
  }
  ouvintes.forEach((f) => f())
}

function assinar(f: () => void) {
  ouvintes.add(f)
  return () => {
    ouvintes.delete(f)
  }
}

export function useValoresOcultos() {
  const ocultos = useSyncExternalStore(assinar, () => atual, () => false)
  return {
    ocultos,
    alternar: () => definirValoresOcultos(!atual),
    /** O valor já formatado, ou a máscara quando os valores estão escondidos. */
    moeda: (texto: string) => (ocultos ? MASCARA_VALOR : texto),
  }
}
