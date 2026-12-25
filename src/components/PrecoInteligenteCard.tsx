import { Link } from 'react-router-dom'
import { precoInteligente, type PrecoMercado } from '../lib/precoInteligente'
import { hojeNoBrasil } from '../lib/vitrine'

const reais = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })
const dataCurta = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

/**
 * Preço inteligente (só o painel vê): mercado de Imperatriz + o que você pagou → preço com lucro saudável.
 * aoUsar recebe o preço sugerido em centavos.
 */
export function PrecoInteligenteCard({
  modeloSlug,
  nomeModelo,
  capacidadeGb,
  condicao,
  custoCentavos,
  precos,
  lucroMinimoCentavos,
  precoAtualCentavos,
  aoUsar,
}: {
  modeloSlug: string | null
  nomeModelo?: string | null
  capacidadeGb: number | null
  condicao: string | null
  custoCentavos: number | null
  precos: PrecoMercado[]
  lucroMinimoCentavos: number
  precoAtualCentavos?: number | null
  aoUsar?: (centavos: number) => void
}) {
  const r = precoInteligente({ modeloSlug, capacidadeGb, condicao, custoCentavos, lucroMinimoCentavos, precos, hoje: hojeNoBrasil() })
  if (r.situacao === 'sem_dados') return null
  const jaUsando = precoAtualCentavos != null && r.sugerido !== null && precoAtualCentavos === r.sugerido

  return (
    <div className="space-y-3 rounded-2xl border border-linha bg-vitrine/50 p-3.5" data-preco-inteligente={r.situacao}>
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-[12.5px] font-semibold uppercase tracking-[0.08em] text-suave">Preço inteligente</p>
        <p className="text-[11.5px] text-suave">só você vê</p>
      </div>

      <dl className="space-y-1.5 text-[13.5px]">
        {r.precoMercado !== null && r.mercado && (
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-suave">
              Mercado em Imperatriz
              <span className="block text-[12px]">
                mediana{r.mercado.amostras ? ` de ${r.mercado.amostras} anúncios` : ''} · {dataCurta(r.mercado.lido_em)}
              </span>
            </dt>
            <dd className="shrink-0 font-medium tabular-nums text-grafite">{reais(r.precoMercado)}</dd>
          </div>
        )}
        {r.minimo !== null && custoCentavos !== null && (
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-suave">
              Mínimo com lucro saudável
              <span className="block text-[12px]">
                você pagou {reais(custoCentavos)} + lucro mínimo {reais(lucroMinimoCentavos)}
              </span>
            </dt>
            <dd className="shrink-0 font-medium tabular-nums text-grafite">{reais(r.minimo)}</dd>
          </div>
        )}
        {r.tetoLojaNacional !== null && (
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-suave">Loja nacional (recondicionado)</dt>
            <dd className="shrink-0 tabular-nums text-suave">{reais(r.tetoLojaNacional)}</dd>
          </div>
        )}
      </dl>

      {r.sugerido !== null && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-papel px-3 py-2.5" data-preco-sugerido={r.sugerido}>
          <p className="text-[14px] text-grafite">
            Sugerido: <strong className="tabular-nums">{reais(r.sugerido)}</strong>
            {r.lucroNoSugerido !== null && <span className="text-suave"> · lucro {reais(r.lucroNoSugerido)}</span>}
          </p>
          {aoUsar &&
            (jaUsando ? (
              <span className="text-[13px] font-medium text-ok">Em uso</span>
            ) : (
              <button
                type="button"
                onClick={() => aoUsar(r.sugerido!)}
                className="min-h-9 rounded-full bg-grafite px-3.5 text-[13px] font-medium text-creme hover:bg-brand-hover"
              >
                Usar {reais(r.sugerido)}
              </button>
            ))}
        </div>
      )}

      {r.situacao === 'acima_do_mercado' && r.precoMercado !== null && r.minimo !== null && (
        <p className="text-[13px] leading-snug text-alerta">
          Para ter o lucro mínimo, o preço fica {reais(r.minimo - r.precoMercado)} acima do mercado e tende a demorar para vender.
          {r.lucroNoMercado !== null &&
            (r.lucroNoMercado < 0
              ? ` No preço de mercado, você teria prejuízo de ${reais(-r.lucroNoMercado)}.`
              : ` No preço de mercado, o lucro seria ${reais(r.lucroNoMercado)}.`)}
        </p>
      )}
      {r.situacao === 'sem_custo' && <p className="text-[13px] text-suave">Falta o custo deste aparelho no estoque para conferir o lucro.</p>}
      {r.situacao === 'lacrado' && <p className="text-[13px] text-suave">Lacrado: a referência de mercado é de seminovo, então aqui vale só o mínimo. Compare com lojas.</p>}
      {r.situacao === 'com_defeito' && <p className="text-[13px] text-suave">Com defeito: a referência de mercado é de aparelho bom, então aqui vale só o mínimo.</p>}
      {r.situacao === 'sem_mercado' && (
        <p className="text-[13px] text-suave">
          Ainda sem preço de mercado para {nomeModelo ?? 'este modelo'}
          {capacidadeGb ? ` ${capacidadeGb >= 1024 ? `${capacidadeGb / 1024} TB` : `${capacidadeGb} GB`}` : ''}.{' '}
          <Link to="/estoque/vitrine/ajustes#precos-mercado" className="font-medium text-terracota underline underline-offset-2">
            Adicionar
          </Link>
        </p>
      )}
      {r.leituraAntiga && r.diasDaLeitura !== null && (
        <p className="text-[12.5px] leading-snug text-alerta" data-leitura-antiga>
          Referência de {r.diasDaLeitura} dias atrás. Confira 2 ou 3 anúncios de Imperatriz antes de fechar o preço.
        </p>
      )}
    </div>
  )
}
