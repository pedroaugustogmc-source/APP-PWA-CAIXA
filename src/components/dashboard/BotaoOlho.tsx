import { useValoresOcultos } from '../../hooks/useValoresOcultos'

/** O olho do Início: esconde e mostra os valores. */
export function BotaoOlho() {
  const { ocultos, alternar } = useValoresOcultos()
  return (
    <button
      type="button"
      onClick={alternar}
      aria-pressed={ocultos}
      aria-label={ocultos ? 'Mostrar os valores' : 'Esconder os valores'}
      title={ocultos ? 'Mostrar os valores' : 'Esconder os valores'}
      data-botao-olho={ocultos ? 'oculto' : 'visivel'}
      className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-linha bg-papel text-grafite shadow-[0_2px_8px_-4px_rgba(44,45,43,0.25)] transition-colors hover:bg-creme"
    >
      {ocultos ? (
        <svg viewBox="0 0 24 24" className="h-[21px] w-[21px]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 3l18 18" />
          <path d="M10.6 5.1A10.6 10.6 0 0 1 12 5c6 0 9.5 7 9.5 7a17.6 17.6 0 0 1-3.2 4.1M6.6 6.6A17.4 17.4 0 0 0 2.5 12s3.5 7 9.5 7a9.8 9.8 0 0 0 5.4-1.6" />
          <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" className="h-[21px] w-[21px]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7Z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      )}
    </button>
  )
}
