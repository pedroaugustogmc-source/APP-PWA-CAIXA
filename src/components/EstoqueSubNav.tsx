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
  // Organizado (pedido do Pedro, 30/12/2026: "tá feio, sem ocultar nada"): as 4 abas em cima e, logo abaixo,
  // uma linha discreta com Consignados e as ferramentas, tudo visível, no mesmo estilo.
  const ferramentas = [
    { to: '/estoque/consignados', rotulo: 'Consignados', extra: { 'data-aba-consignados': true } },
    { to: '/estoque/saude', rotulo: 'Saúde' },
    { to: '/estoque/inventario', rotulo: 'Inventário' },
    { to: '/estoque/vendedores', rotulo: 'Quem vendeu' },
  ]
  return (
    <div className="mb-4 rounded-3xl border border-linha bg-papel p-1.5" data-menu-estoque>
      <div className="flex rounded-full bg-vitrine/70 p-1 text-[14px] font-medium">
        {ABAS.map((aba) => (
          <NavLink
            key={aba.to}
            to={aba.to}
            className={({ isActive }) =>
              `min-w-0 flex-1 truncate rounded-full px-1 py-2 text-center transition-colors ${
                isActive ? 'bg-grafite text-creme shadow-sm' : 'text-suave hover:text-grafite'
              }`
            }
          >
            {aba.label}
          </NavLink>
        ))}
      </div>
      {/* Consignação e ferramentas do estoque: só o dono vê. */}
      {dono && (
        <div className="grid grid-cols-[1.3fr_0.8fr_1fr_1.25fr] gap-1.5 px-1 pb-0.5 pt-1.5" data-ferramentas-estoque>
          {ferramentas.map((f) => (
            <NavLink
              key={f.to}
              to={f.to}
              {...(f.extra ?? {})}
              className={({ isActive }) =>
                `flex min-h-9 min-w-0 items-center justify-center truncate rounded-full border px-1 text-center text-[12.5px] font-medium transition-colors sm:text-[13px] ${
                  isActive ? 'border-grafite bg-grafite text-creme' : 'border-linha text-grafite hover:border-grafite'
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
