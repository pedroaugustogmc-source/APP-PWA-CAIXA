import { useEffect, useState } from 'react'
import { NavLink } from 'react-router-dom'
import { souDonoDaLoja } from '../lib/donoDaLoja'

const ABAS = [
  { to: '/estoque/aparelhos', label: 'Aparelhos' },
  { to: '/estoque/lacrados', label: 'Lacrados' },
  { to: '/estoque/seminovos', label: 'Seminovos' },
  { to: '/estoque/acessorios', label: 'Acessórios' },
]

export function EstoqueSubNav() {
  const [dono, setDono] = useState(false)
  useEffect(() => {
    let vivo = true
    void souDonoDaLoja().then((d) => vivo && setDono(d))
    return () => {
      vivo = false
    }
  }, [])
  return (
    <div className="mb-4 space-y-2">
      <div className="flex rounded-full border border-linha bg-papel p-1 text-[14px] font-medium">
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
      {/* Consignação (pedido do Pedro, 24/12/2026): só o dono vê. Linha própria para não espremer as abas no celular. */}
      {dono && (
        <NavLink
          to="/estoque/consignados"
          data-aba-consignados
          className={({ isActive }) =>
            `flex min-h-10 items-center justify-between rounded-full border px-4 text-[14px] font-medium transition-colors ${
              isActive ? 'border-grafite bg-grafite text-creme' : 'border-linha bg-papel text-grafite hover:border-grafite'
            }`
          }
        >
          {({ isActive }) => (
            <>
              <span>Consignados</span>
              <span className={`text-[12.5px] font-normal ${isActive ? 'text-creme/80' : 'text-suave'}`}>aparelhos de terceiros →</span>
            </>
          )}
        </NavLink>
      )}
      {/* Ferramentas do estoque (aprovadas pelo Pedro em 25/12/2026, noite): só o dono vê. */}
      {dono && (
        <div className="grid grid-cols-3 gap-2" data-ferramentas-estoque>
          {[
            { to: '/estoque/saude', rotulo: 'Saúde' },
            { to: '/estoque/inventario', rotulo: 'Inventário' },
            { to: '/estoque/vendedores', rotulo: 'Quem vendeu' },
          ].map((f) => (
            <NavLink
              key={f.to}
              to={f.to}
              className={({ isActive }) =>
                `flex min-h-10 items-center justify-center rounded-full border px-2 text-center text-[13.5px] font-medium transition-colors ${
                  isActive ? 'border-grafite bg-grafite text-creme' : 'border-linha bg-papel text-grafite hover:border-grafite'
                }`
              }
            >
              {f.rotulo}
            </NavLink>
          ))}
        </div>
      )}
    </div>
  )
}

