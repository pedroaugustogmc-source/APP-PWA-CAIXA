/**
 * Conta ou recebimento: "Mensal (fixa)" ou "Avulsa (só uma vez)" (pedido do Pedro, 24/12/2026).
 * A fixa cria sozinha a do mês seguinte quando é paga/recebida (ou 10 dias antes de vencer).
 */
export function TipoRepeticao({ fixa, onChange, tipo }: { fixa: boolean; onChange: (fixa: boolean) => void; tipo: 'pagar' | 'receber' }) {
  const opcoes = [
    { valor: true, titulo: 'Mensal (fixa)', detalhe: tipo === 'pagar' ? 'Repete todo mês' : 'Recebe todo mês' },
    { valor: false, titulo: 'Avulsa', detalhe: tipo === 'pagar' ? 'Paga só uma vez' : 'Recebe só uma vez' },
  ]
  return (
    <fieldset>
      <legend className="mb-1.5 block text-[14px] font-medium text-grafite">Tipo</legend>
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Tipo">
        {opcoes.map((o) => {
          const ativo = o.valor === fixa
          return (
            <button
              key={o.titulo}
              type="button"
              role="radio"
              aria-checked={ativo}
              onClick={() => onChange(o.valor)}
              className={`min-h-14 rounded-2xl border px-3.5 py-2.5 text-left transition-colors ${
                ativo ? 'border-grafite bg-grafite text-creme' : 'border-linha-forte bg-papel text-grafite hover:border-grafite'
              }`}
            >
              <span className="block text-[14.5px] font-medium">{o.titulo}</span>
              <span className={`block text-[12.5px] ${ativo ? 'text-creme/80' : 'text-suave'}`}>{o.detalhe}</span>
            </button>
          )
        })}
      </div>
      {fixa && (
        <p className="mt-1.5 text-[12.5px] text-suave">
          {tipo === 'pagar'
            ? 'Quando você pagar, a do mês seguinte aparece sozinha em A pagar.'
            : 'Quando você receber, a do mês seguinte aparece sozinha em A receber.'}
        </p>
      )}
    </fieldset>
  )
}

export function EtiquetaRepeticao({ fixa }: { fixa: boolean }) {
  return fixa ? (
    <span className="inline-flex items-center rounded-full border border-linha-forte px-2 py-0.5 text-[11.5px] font-medium text-grafite">Mensal</span>
  ) : (
    <span className="inline-flex items-center rounded-full border border-linha px-2 py-0.5 text-[11.5px] text-suave">Avulsa</span>
  )
}
