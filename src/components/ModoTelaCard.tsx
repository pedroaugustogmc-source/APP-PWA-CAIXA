import { definirModoTela, usePreferenciaModoTela, type PreferenciaModoTela } from '../lib/modoTela'

// Celular ou computador (pedido do Pedro, 30/12/2026). Fica guardado neste aparelho.
const OPCOES: { id: PreferenciaModoTela; titulo: string; texto: string }[] = [
  { id: 'celular', titulo: 'Celular', texto: 'Menu embaixo, tudo em uma coluna' },
  { id: 'computador', titulo: 'Computador', texto: 'Menu na lateral, tela larga' },
  { id: 'auto', titulo: 'Automático', texto: 'Escolhe pelo tamanho da tela' },
]

function Desenho({ id }: { id: PreferenciaModoTela }) {
  if (id === 'celular')
    return (
      <div className="mx-auto flex h-full w-9 flex-col rounded-md border border-linha-forte bg-papel p-1">
        <div className="h-1 w-4 rounded-full bg-grafite/70" />
        <div className="mt-1 h-1 w-6 rounded-full bg-grafite/25" />
        <div className="mt-1 h-1 w-5 rounded-full bg-grafite/25" />
        <div className="mt-auto h-1.5 w-full rounded-sm bg-grafite/15" />
      </div>
    )
  if (id === 'computador')
    return (
      <div className="flex h-full w-full overflow-hidden rounded-md border border-linha-forte bg-papel">
        <div className="w-4 bg-grafite/15" />
        <div className="flex-1 p-1">
          <div className="h-1 w-6 rounded-full bg-grafite/70" />
          <div className="mt-1 grid grid-cols-2 gap-1">
            <div className="h-3 rounded-sm bg-grafite/20" />
            <div className="h-3 rounded-sm bg-grafite/20" />
          </div>
        </div>
      </div>
    )
  return (
    <div className="flex h-full items-end justify-center gap-1.5">
      <div className="h-[85%] w-6 rounded-md border border-linha-forte bg-papel" />
      <div className="h-[70%] w-12 rounded-md border border-linha-forte bg-papel" />
    </div>
  )
}

export function ModoTelaCard() {
  const atual = usePreferenciaModoTela()
  return (
    <section className="rounded-3xl border border-linha bg-papel p-5" aria-labelledby="titulo-modo-tela" data-modo-tela-card>
      <h3 id="titulo-modo-tela" className="text-[16px] font-semibold text-grafite">
        Onde você usa
      </h3>
      <p className="mt-0.5 text-[13px] text-suave">Cada aparelho guarda a sua escolha. Dá para trocar quando quiser.</p>
      <div role="radiogroup" aria-labelledby="titulo-modo-tela" className="mt-4 grid grid-cols-3 gap-2.5">
        {OPCOES.map((o) => {
          const marcado = atual === o.id
          return (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={marcado}
              onClick={() => definirModoTela(o.id)}
              className={`flex flex-col overflow-hidden rounded-2xl border text-left transition-colors ${marcado ? 'border-grafite ring-1 ring-grafite' : 'border-linha hover:border-linha-forte'}`}
              data-modo-tela={o.id}
            >
              <div className="h-16 w-full bg-vitrine px-3 py-2" aria-hidden="true">
                <Desenho id={o.id} />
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
