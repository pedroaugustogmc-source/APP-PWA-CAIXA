// Versão para computador (pedido do Pedro, 30/12/2026): nos Ajustes a pessoa escolhe se usa pelo
// celular ou pelo computador. "Automático" decide pela largura da tela. Fica guardado em cada aparelho.
import { useSyncExternalStore } from 'react'

export type PreferenciaModoTela = 'auto' | 'celular' | 'computador'
export type ModoTela = 'celular' | 'computador'

const CHAVE = 'phoneitz-modo-tela'
const LARGURA_COMPUTADOR = 1024
const ouvintes = new Set<() => void>()
const midia: MediaQueryList | null =
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(`(min-width: ${LARGURA_COMPUTADOR}px)`) : null

function ler(): PreferenciaModoTela {
  try {
    const v = localStorage.getItem(CHAVE)
    return v === 'celular' || v === 'computador' ? v : 'auto'
  } catch {
    return 'auto'
  }
}

let preferencia: PreferenciaModoTela = ler()
const avisar = () => ouvintes.forEach((f) => f())
midia?.addEventListener?.('change', avisar)

export function definirModoTela(p: PreferenciaModoTela) {
  preferencia = p
  try {
    localStorage.setItem(CHAVE, p)
  } catch {
    /* sem espaço: vale só agora */
  }
  avisar()
}

export function modoTelaAgora(): ModoTela {
  if (preferencia === 'celular' || preferencia === 'computador') return preferencia
  return midia?.matches ? 'computador' : 'celular'
}

function assinar(f: () => void) {
  ouvintes.add(f)
  return () => {
    ouvintes.delete(f)
  }
}

export function usePreferenciaModoTela(): PreferenciaModoTela {
  return useSyncExternalStore(assinar, () => preferencia, () => 'auto')
}

export function useModoTela(): ModoTela {
  return useSyncExternalStore(assinar, modoTelaAgora, () => 'celular')
}
