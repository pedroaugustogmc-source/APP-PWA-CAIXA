import { enderecoPublico } from '../lib/enderecoPublico'
import { useState } from 'react'
import { Card, CardLabel } from './Card'
import { IconShare } from './icons'
import { copiarTexto } from '../lib/copiar'

export function CatalogoPublicoLink() {
  const [copiado, setCopiado] = useState(false)

  // A loja do cliente mora no mesmo app. ?ref=bio conta de onde veio a visita (Vitrine › números).
  const link = `${enderecoPublico()}/loja?ref=bio`

  async function copiarLink() {
    if (await copiarTexto(link)) {
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2000)
    } else setCopiado(false)
  }

  return (
    <Card as="section">
      <CardLabel>
        <IconShare className="h-4 w-4" /> Link da loja para a bio
      </CardLabel>
      <p className="mb-3 text-xs text-slate-500">
        Coloque este link na bio do Instagram. O cliente vê só a loja: os aparelhos publicados na Loja, sem custo, IMEI ou qualquer dado do painel.
      </p>
      <div className="flex gap-2">
        <input readOnly value={link} className="min-w-0 flex-1 truncate rounded-2xl border border-linha bg-slate-50 px-3 py-2 text-xs text-slate-600" />
        <button
          type="button"
          onClick={copiarLink}
          className="shrink-0 rounded-full bg-brand px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-brand-hover"
        >
          {copiado ? 'Copiado!' : 'Copiar'}
        </button>
      </div>
    </Card>
  )
}
