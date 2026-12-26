import { useMemo, useState } from 'react'
import { assistenteDesconto, reais, type FatosDoAparelho } from '../lib/desconto'
import { lerReais } from '../lib/vitrine'
import { copiarTexto } from '../lib/copiar'

// Assistente de desconto (pedido do Pedro, 24/12/2026). Fica na ficha do aparelho, dentro do painel.
// O cliente nunca vê. As respostas são para o Pedro copiar e mandar no WhatsApp (ele decide).

interface Props {
  precoCentavos: number
  custoCentavos: number | null
  lucroMinimoCentavos: number
  consignado: { precoMinimoCentavos: number; lucroCentavos: (precoCentavos: number) => number } | null
  fatos: FatosDoAparelho
}

export function AssistenteDescontoCard({ precoCentavos, custoCentavos, lucroMinimoCentavos, consignado, fatos }: Props) {
  const [ofertaTexto, setOfertaTexto] = useState('')
  const [copiado, setCopiado] = useState<string | null>(null)
  const oferta = ofertaTexto.trim() ? lerReais(ofertaTexto) : null
  const r = useMemo(
    () => assistenteDesconto({ precoCentavos, custoCentavos, lucroMinimoCentavos, consignado, ofertaCentavos: oferta, fatos }),
    [precoCentavos, custoCentavos, lucroMinimoCentavos, consignado, oferta, fatos],
  )
  const lucroTxt = (l: number | null) => (l === null ? '' : l < 0 ? `prejuízo de ${reais(-l)}` : `${consignado ? 'comissão' : 'lucro'} ${reais(l)}`)

  async function copiar(texto: string) {
    if (await copiarTexto(texto)) {
      setCopiado(texto)
      window.setTimeout(() => setCopiado((c) => (c === texto ? null : c)), 2000)
    } else setCopiado(null)
  }

  return (
    <details className="group rounded-2xl border border-linha bg-papel" data-assistente-desconto>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3.5 py-3 text-[14px]">
        <span className="min-w-0">
          <span className="block font-medium text-grafite">Cliente pediu desconto?</span>
          <span className="block text-[12.5px] text-suave" data-resumo-desconto>
            {r.semCusto
              ? 'Cadastre o custo no estoque para eu calcular até onde dá para baixar.'
              : r.folga !== null && r.folga > 0
                ? `Dá para baixar até ${reais(r.folga)} (último preço ${reais(r.piso!)}).`
                : 'Esse preço já está no seu mínimo: segure o valor.'}
          </span>
        </span>
        <span aria-hidden className="shrink-0 text-suave transition-transform group-open:rotate-180">⌄</span>
      </summary>
      <div className="space-y-3 border-t border-linha px-3.5 py-3">
        {r.passos.length > 0 && (
          <ol className="space-y-1 text-[13.5px]" data-passos-desconto>
            {r.passos.map((p) => (
              <li key={p.rotulo} className="flex items-baseline justify-between gap-3">
                <span className="text-suave">{p.rotulo}</span>
                <span className="tabular-nums text-grafite">
                  {reais(p.preco)} <span className="text-[12px] text-suave">· {lucroTxt(p.lucro)}</span>
                </span>
              </li>
            ))}
          </ol>
        )}

        {!r.semCusto && (
          <label className="block space-y-1">
            <span className="text-[13px] font-medium text-grafite">Quanto o cliente ofereceu? (R$, no Pix)</span>
            <input
              inputMode="decimal"
              placeholder="Ex.: 2.200"
              value={ofertaTexto}
              onChange={(e) => setOfertaTexto(e.target.value)}
              className="w-full rounded-xl border border-linha-forte bg-papel px-3 py-2 text-[15px] text-grafite outline-none focus:border-grafite"
              aria-label="Quanto o cliente ofereceu"
            />
          </label>
        )}
        {r.avaliacao && (
          <div
            data-avaliacao={r.avaliacao.tipo}
            className={`space-y-2 rounded-xl px-3 py-2.5 text-[13.5px] ${r.avaliacao.tipo === 'contraproposta' ? 'border border-alerta/30 bg-alerta/5' : 'bg-ok/10'}`}
          >
            <p className={r.avaliacao.tipo === 'contraproposta' ? 'text-alerta' : 'text-ok'}>
              {r.avaliacao.tipo === 'contraproposta'
                ? `Abaixo do seu mínimo (${lucroTxt(r.avaliacao.lucro)}). Contraproposta: ${reais(r.avaliacao.contraproposta!)}, ${lucroTxt(r.avaliacao.lucroContraproposta)}.`
                : r.avaliacao.tipo === 'aceita'
                  ? `Pode aceitar: ${lucroTxt(r.avaliacao.lucro)}.`
                  : 'Ele ofereceu o preço cheio: pode fechar.'}
            </p>
            <Resposta texto={r.avaliacao.frase} copiado={copiado === r.avaliacao.frase} aoCopiar={copiar} />
          </div>
        )}

        <div className="space-y-2" data-respostas-desconto>
          <p className="text-[12.5px] font-semibold uppercase tracking-[0.08em] text-suave">Respostas prontas</p>
          {r.respostas.map((x) => (
            <div key={x.titulo} className="space-y-1">
              <p className="text-[12.5px] text-suave">{x.titulo}</p>
              <Resposta texto={x.texto} copiado={copiado === x.texto} aoCopiar={copiar} />
            </div>
          ))}
          <p className="text-[12px] text-suave">Desconto só no Pix à vista. Brinde, prazo ou garantia fora do combinado, só se você decidir.</p>
        </div>
      </div>
    </details>
  )
}

function Resposta({ texto, copiado, aoCopiar }: { texto: string; copiado: boolean; aoCopiar: (t: string) => void }) {
  return (
    <div className="flex items-start justify-between gap-2 rounded-xl bg-vitrine px-3 py-2">
      <p className="min-w-0 text-[13.5px] leading-snug text-grafite">{texto}</p>
      <button type="button" onClick={() => aoCopiar(texto)} className="shrink-0 rounded-full border border-linha-forte bg-papel px-2.5 py-1 text-[12px] font-medium text-grafite hover:border-grafite">
        {copiado ? 'Copiado' : 'Copiar'}
      </button>
    </div>
  )
}
