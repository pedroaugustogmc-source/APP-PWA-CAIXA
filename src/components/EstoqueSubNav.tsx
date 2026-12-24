import { NavLink } from 'react-router-dom'

const ABAS = [
  { to: '/estoque/aparelhos', label: 'Aparelhos' },
  { to: '/estoque/lacrados', label: 'Lacrados' },
  { to: '/estoque/seminovos', label: 'Seminovos' },
  { to: '/estoque/acessorios', label: 'Acessórios' },
]

export function EstoqueSubNav() {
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
