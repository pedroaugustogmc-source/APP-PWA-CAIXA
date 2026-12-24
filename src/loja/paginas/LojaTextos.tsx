import { useEffect } from 'react'
import { PaginaTexto } from '../components/loja/PaginaTexto'
import Link from '../nav'
import { textoComoComprar } from '../lib/textos'
import { useLoja } from '../contexto'
import { definirTitulo } from './LojaLayout'

export function LojaComoComprar() {
  const { config } = useLoja()
  useEffect(() => definirTitulo('Como comprar'), [])
  return <PaginaTexto titulo="Como comprar" texto={textoComoComprar(config)} passos />
}

export function LojaNaoEncontrada() {
  useEffect(() => definirTitulo('Página não encontrada'), [])
  return (
    <div className="mx-auto flex min-h-[60dvh] max-w-md flex-col items-center justify-center px-5 text-center">
      <p className="text-[13px] font-medium uppercase tracking-[0.06em] text-suave">PhoneItz</p>
      <h1 className="mt-3 text-[24px] font-semibold">Essa página não existe.</h1>
      <Link href="/" className="mt-6 inline-flex h-12 items-center rounded-full bg-grafite px-6 text-[15px] font-medium text-creme hover:bg-black">
        Ver os aparelhos
      </Link>
    </div>
  )
}
