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

/** Botão "Ler pela câmera" ao lado do campo de IMEI. */
export function BotaoLerImei({ titulo = 'Ler o IMEI', aoLer }: { titulo?: string; aoLer: (imei: string) => void }) {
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
        className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-linha-forte bg-papel px-3 text-[13px] font-medium text-grafite hover:border-grafite"
      >
        <IconeCamera /> Ler pela câmera
      </button>
      {aberto && (
        <Suspense fallback={null}>
          <LeitorImei titulo={titulo} aoLer={lido} aoFechar={() => setAberto(false)} />
        </Suspense>
      )}
    </>
  )
}
