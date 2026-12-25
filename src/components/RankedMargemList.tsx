import { useState } from 'react'
import { formatPercent } from '../lib/format'

interface RankedItem {
  key: string
  nome: string
  margem_media: number
  quantidade: number
  ultima_venda?: string
}

/** Quantos modelos aparecem antes do "Ver todos" (pedido do Pedro, 24/12/2026: a lista estava grande). */
export const MODELOS_VISIVEIS = 5

function diaCurto(iso: string): string {
  const [ano, mes, dia] = iso.split('-')
  if (!ano || !mes || !dia) return iso
  return `${dia}/${mes}`
}

export function RankedMargemList({ itens }: { itens: RankedItem[] }) {
  const [todos, setTodos] = useState(false)
  if (itens.length === 0) return <p className="text-[14px] text-suave">Sem vendas registradas ainda.</p>

  const visiveis = todos ? itens : itens.slice(0, MODELOS_VISIVEIS)
  const escondidos = itens.length - MODELOS_VISIVEIS

  return (
    <div>
      <ul className="divide-y divide-linha" data-margem-modelos>
        {visiveis.map((item) => (
          <li key={item.key} className="flex items-center gap-3 py-2 text-[14px]">
            <span className="min-w-0 flex-1 truncate text-grafite">
              {item.nome} <span className="text-suave">({item.quantidade})</span>
            </span>
            {item.ultima_venda && (
              <span className="shrink-0 text-[12.5px] tabular-nums text-suave" title="Última venda">
                {diaCurto(item.ultima_venda)}
              </span>
            )}
            <span className={`w-12 shrink-0 text-right font-semibold tabular-nums ${item.margem_media < 0 ? 'text-loss' : 'text-profit'}`}>
              {formatPercent(item.margem_media)}
            </span>
          </li>
        ))}
      </ul>
      {escondidos > 0 && (
        <button
          type="button"
          onClick={() => setTodos((v) => !v)}
          className="mt-2 text-[13.5px] font-medium text-grafite underline decoration-linha-forte underline-offset-4 hover:decoration-grafite"
        >
          {todos ? 'Mostrar menos' : `Ver todos (${itens.length})`}
        </button>
      )}
    </div>
  )
}
