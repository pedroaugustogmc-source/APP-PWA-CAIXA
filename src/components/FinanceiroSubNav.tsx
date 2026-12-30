import { useEffect, useRef, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { CASHBACK_LIGADO } from '../lib/recursos'
import { souDonoDaLoja } from '../lib/donoDaLoja'

// Abas do Financeiro. Clientes saiu das abas (pedido do Pedro, 30/12/2026: já tem Vendas); a tela continua pela busca e pelo JARVIS.
// "Investimentos" (pedido do Pedro, 25/12/2026) e "Gastos" (26/12/2026) só aparecem para o dono.
const ABAS = [
  { to: '/financeiro/resumo', label: 'Resumo' },
  { to: '/financeiro/gastos', label: 'Gastos', soDono: true },
  { to: '/financeiro/pagar', label: 'A pagar' },
  { to: '/financeiro/receber', label: 'A receber' },
  { to: '/financeiro/investimentos', label: 'Investimentos', soDono: true },
  ...(CASHBACK_LIGADO ? [{ to: '/financeiro/cashback', label: 'Cashback' }] : []),
]

export function FinanceiroSubNav() {
  const [dono, setDono] = useState(false)
  const { pathname } = useLocation()
  const trilho = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let vivo = true
    void souDonoDaLoja().then((d) => vivo && setDono(d))
    return () => {
      vivo = false
    }
  }, [])
  // No celular as abas deslizam: a aba aberta fica sempre à vista.
  useEffect(() => {
    const ativa = trilho.current?.querySelector<HTMLElement>('[aria-current="page"]')
    if (ativa && trilho.current) {
      const t = trilho.current
      const esq = ativa.offsetLeft - (t.clientWidth - ativa.clientWidth) / 2
      t.scrollTo({ left: Math.max(0, esq) })
    }
  }, [pathname, dono])
  const abas = ABAS.filter((a) => !a.soDono || dono)
  return (
    <div ref={trilho} className="mb-4 overflow-x-auto rounded-full border border-linha bg-papel p-1 text-[14px] font-medium [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" data-financeiro-abas>
      <div className="flex min-w-max gap-0.5 sm:min-w-0">
        {abas.map((aba) => (
          <NavLink
            key={aba.to}
            to={aba.to}
            data-aba-financeiro={aba.label}
            className={({ isActive }) =>
              `shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-center transition-colors sm:flex-1 ${isActive ? 'bg-grafite text-creme' : 'text-suave hover:text-grafite'}`
            }
          >
            {aba.label}
          </NavLink>
        ))}
      </div>
    </div>
  )
}
