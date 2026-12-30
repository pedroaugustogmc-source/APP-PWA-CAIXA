import { definirPreferenciaTema, usePreferenciaTema, type PreferenciaTema } from '../lib/modoEscuro'

// Aparência do painel (modo escuro, fila aprovada pelo Pedro, 25/12/2026). Fica guardada em cada aparelho.

const OPCOES: { id: PreferenciaTema; titulo: string; texto: string }[] = [
  { id: 'claro', titulo: 'Claro', texto: 'Fundo creme, igual à loja' },
  { id: 'escuro', titulo: 'Escuro', texto: 'Descansa a vista à noite' },
  { id: 'auto', titulo: 'Igual ao celular', texto: 'Troca junto com o celular' },
]

// Miniaturas fixas (são uma amostra de cada modo, não seguem o modo atual).
const CLARO = { fundo: '#f9f7f2', cartao: '#fffefb', borda: '#e3dfd6', texto: '#2c2d2b', destaque: '#ad5c30' }
const ESCURO = { fundo: '#151614', cartao: '#1e1f1d', borda: '#33342f', texto: '#ebe8e1', destaque: '#d27c4a' }

function Miniatura({ c }: { c: typeof CLARO }) {
  return (
    <div className="h-full w-full p-2" style={{ background: c.fundo }}>
      <div className="h-full rounded-lg border p-1.5" style={{ background: c.cartao, borderColor: c.borda }}>
        <div className="h-1.5 w-8 rounded-full" style={{ background: c.texto }} />
        <div className="mt-1.5 h-1.5 w-12 rounded-full opacity-40" style={{ background: c.texto }} />
        <div className="mt-2 h-1.5 w-6 rounded-full" style={{ background: c.destaque }} />
      </div>
    </div>
  )
}

export function AparenciaCard() {
  const atual = usePreferenciaTema()
  return (
    <section className="rounded-3xl border border-linha bg-papel p-5" aria-labelledby="titulo-aparencia" data-aparencia-card>
      <h3 id="titulo-aparencia" className="text-[16px] font-semibold text-grafite">
        Aparência
      </h3>
      <p className="mt-0.5 text-[13px] text-suave">Vale só para o painel e fica guardada neste aparelho. A loja do cliente continua clara.</p>
      <div role="radiogroup" aria-labelledby="titulo-aparencia" className="mt-4 grid grid-cols-3 gap-2.5">
        {OPCOES.map((o) => {
          const marcado = atual === o.id
          return (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={marcado}
              onClick={() => definirPreferenciaTema(o.id)}
              className={`flex flex-col overflow-hidden rounded-2xl border text-left transition-colors ${marcado ? 'border-grafite ring-1 ring-grafite' : 'border-linha hover:border-linha-forte'}`}
              data-aparencia={o.id}
            >
              <div className="relative h-16 w-full overflow-hidden" aria-hidden="true">
                {o.id === 'auto' ? (
                  <div className="grid h-full grid-cols-2">
                    <Miniatura c={CLARO} />
                    <Miniatura c={ESCURO} />
                  </div>
                ) : (
                  <Miniatura c={o.id === 'escuro' ? ESCURO : CLARO} />
                )}
              </div>
              <div className="flex-1 px-2.5 py-2">
                <p className="text-[13.5px] font-medium leading-tight text-grafite">{o.titulo}</p>
                <p className="mt-0.5 text-[11.5px] leading-snug text-suave">{o.texto}</p>
              </div>
            </button>
          )
        })}
      </div>
    </section>
  )
}
