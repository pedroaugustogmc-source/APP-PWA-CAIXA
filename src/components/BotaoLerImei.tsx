import { lazy, Suspense, useCallback, useState } from 'react'

const LeitorImei = lazy(() => import('./LeitorImei'))

function IconeCamera() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 8h3l2-2.5h6L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z" />
      <circle cx="12" cy="13" r="3.5" />
    </svg>
  )
}

/**
 * Botão que abre a câmera para ler o IMEI (número ou código de barras).
 * largo: botão inteiro embaixo do campo (pedido do Pedro, 24/12/2026); senão, botão pequeno ao lado.
 */
export function BotaoLerImei({ titulo = 'Ler o IMEI', aoLer, largo = false, rotulo }: { titulo?: string; aoLer: (imei: string) => void; largo?: boolean; rotulo?: string }) {
  const [aberto, setAberto] = useState(false)
  const lido = useCallback(
    (imei: string) => {
      setAberto(false)
      aoLer(imei)
    },
    [aoLer],
  )
  return (
    <>
      <button
        type="button"
        onClick={() => setAberto(true)}
        data-botao-camera={largo ? 'largo' : 'pequeno'}
        className={
          largo
            ? 'flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-linha-forte bg-vitrine/60 px-4 text-[14.5px] font-medium text-grafite transition-colors hover:border-grafite hover:bg-vitrine'
            : 'inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-linha-forte bg-papel px-3 text-[13px] font-medium text-grafite hover:border-grafite'
        }
      >
        <IconeCamera /> {rotulo ?? (largo ? 'Ler o IMEI pela câmera' : 'Ler pela câmera')}
      </button>
      {aberto && (
        <Suspense fallback={null}>
          <LeitorImei titulo={titulo} aoLer={lido} aoFechar={() => setAberto(false)} />
        </Suspense>
      )}
    </>
  )
}
