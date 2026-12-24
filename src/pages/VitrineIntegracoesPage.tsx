import { Link } from 'react-router-dom'
import { IntegracoesPanel } from '../components/IntegracoesPanel'

/** Integrações extras, dentro de Loja › Mais (pedido do Pedro, 24/12/2026). */
export function VitrineIntegracoesPage() {
  return (
    <div className="space-y-4 pb-6">
      <Link to="/estoque/vitrine" className="-ml-1 inline-flex min-h-11 items-center rounded-lg px-1 text-[17px] font-semibold text-slate-700 hover:text-slate-900">
        ← Loja
      </Link>
      <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-slate-900">Integrações extras</h2>
      <IntegracoesPanel />
    </div>
  )
}
