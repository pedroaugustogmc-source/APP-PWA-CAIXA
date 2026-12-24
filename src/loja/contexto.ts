import { createContext, useContext } from 'react'
import type { LojaCarregada } from './lib/dados'

export const LojaContexto = createContext<LojaCarregada | null>(null)

export function useLoja(): LojaCarregada {
  const v = useContext(LojaContexto)
  if (!v) throw new Error('useLoja fora da loja')
  return v
}
