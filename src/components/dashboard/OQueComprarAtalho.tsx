import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { souDonoDaLoja } from '../../lib/donoDaLoja'

// Atalho no Início para "O que comprar agora" (pedido do Pedro, 24/12/2026). Só o dono vê.
export function OQueComprarAtalho() {
  const [dono, setDono] = useState(false)
  useEffect(() => {
    let vivo = true
    void souDonoDaLoja().then((d) => vivo && setDono(d))
    return () => {
      vivo = false
    }
  }, [])
  if (!dono) return null
  return (
    <Link
      to="/financeiro/investimentos"
      data-atalho-comprar
      className="flex items-center justify-between gap-3 rounded-3xl border border-linha bg-papel p-4 transition-colors hover:border-grafite"
    >
      <span className="min-w-0">
        <span className="block text-[15.5px] font-semibold text-grafite">O que comprar agora</span>
        <span className="mt-0.5 block text-[13px] leading-snug text-suave">Os modelos que mais devolvem o capital por mês, já com o risco.</span>
      </span>
      <span aria-hidden className="shrink-0 text-[18px] text-suave">→</span>
    </Link>
  )
}
