import { NavLink } from 'react-router-dom'
import { CASHBACK_LIGADO } from '../lib/recursos'

const ABAS = [
  { to: '/financeiro/resumo', label: 'Resumo' },
  { to: '/financeiro/pagar', label: 'A pagar' },
  { to: '/financeiro/receber', label: 'A receber' },
  ...(CASHBACK_LIGADO ? [{ to: '/financeiro/cashback', label: 'Cashback' }] : []),
  { to: '/financeiro/clientes', label: 'Clientes' },
]

export function FinanceiroSubNav() {
  return (
    <div className="mb-4 flex rounded-full border border-linha bg-papel p-1 text-[14px] font-medium">
      {ABAS.map((aba) => (
        <NavLink
          key={aba.to}
          to={aba.to}
          className={({ isActive }) =>
            `flex-1 rounded-full py-2 text-center transition-colors ${
              isActive ? 'bg-grafite text-creme' : 'text-suave hover:text-grafite'
            }`
          }
        >
          {aba.label}
        </NavLink>
      ))}
    </div>
  )
}
