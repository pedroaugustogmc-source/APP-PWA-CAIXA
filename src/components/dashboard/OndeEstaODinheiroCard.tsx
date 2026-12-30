import { Link } from 'react-router-dom'
import { useCaixaDaLoja } from '../../hooks/useCaixaDaLoja'
import { ondeEstaODinheiro, reaisCompacto, type ChaveFatia } from '../../lib/ondeEstaODinheiro'
import { formatBRL } from '../../lib/format'
import { useValoresOcultos } from '../../hooks/useValoresOcultos'
import type { Acessorio, Aparelho, ContaPagar, ContaReceber } from '../../types/domain'

const COR: Record<ChaveFatia, string> = {
  // Variáveis do tema: no modo escuro as fatias acompanham (ver index.css e temaDaLogo.ts).
  caixa: 'var(--color-profit)',
  aparelhos: 'var(--color-grafite)',
  acessorios: 'var(--fatia-acessorios)',
  receber: 'var(--color-terracota)',
}

const pct = (v: number) => `${v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`

interface Props {
  aparelhos: Aparelho[]
  acessorios: Acessorio[]
  contasReceber: ContaReceber[]
  contasPagar: ContaPagar[]
}

/** O capital da loja numa rosca: caixa, aparelhos no estoque, acessórios e o que falta receber. */
export function OndeEstaODinheiroCard({ aparelhos, acessorios, contasReceber, contasPagar }: Props) {
  const { moeda } = useValoresOcultos()
  // O caixa vem da mesma conta do Resumo (com retiradas e repasses de consignado).
  const caixa = useCaixaDaLoja()
  if (caixa === undefined) return null
  const d = ondeEstaODinheiro({ caixa, aparelhos, acessorios, contasReceber, contasPagar })
  if (!d.fatias.length) return null

  const R = 42
  const C = 2 * Math.PI * R
  const folga = d.fatias.length > 1 ? 0.9 : 0
  let inicio = 0
  return (
    <div className="rounded-3xl border border-linha bg-papel p-5" data-onde-esta-dinheiro>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-[17px] font-semibold tracking-[-0.01em] text-grafite">Onde está o seu dinheiro</h3>
        <Link to="/financeiro/resumo" className="text-[13.5px] font-medium text-grafite underline underline-offset-4 hover:text-terracota">
          Detalhes
        </Link>
      </div>
      <div className="mt-4 flex items-center gap-5">
        <div className="relative h-[124px] w-[124px] shrink-0">
          <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden="true">
            <circle cx="50" cy="50" r={R} fill="none" style={{ stroke: 'var(--color-vitrine)' }} strokeWidth="11" />
            {d.fatias.map((f) => {
              const comprimento = Math.max(0, (f.pct / 100) * C - folga)
              const el = (
                <circle
                  key={f.chave}
                  cx="50"
                  cy="50"
                  r={R}
                  fill="none"
                  style={{ stroke: COR[f.chave] }}
                  strokeWidth="11"
                  strokeDasharray={`${comprimento} ${C - comprimento}`}
                  strokeDashoffset={-inicio}
                  data-fatia={f.chave}
                />
              )
              inicio += (f.pct / 100) * C
              return el
            })}
          </svg>
          <div className="absolute inset-0 grid place-items-center text-center">
            <div>
              <p className="text-[11.5px] text-suave">Total</p>
              <p className="text-[17px] font-semibold leading-tight tabular-nums text-grafite" data-total-dinheiro>
                {moeda(reaisCompacto(d.total))}
              </p>
            </div>
          </div>
        </div>
        <ul className="min-w-0 flex-1 space-y-2">
          {d.fatias.map((f) => (
            <li key={f.chave} className="flex items-center justify-between gap-2 text-[14px]" data-legenda={f.chave}>
              <span className="flex min-w-0 items-center gap-2">
                <span className="h-3 w-3 shrink-0 rounded-[4px]" style={{ background: COR[f.chave] }} />
                <span className="truncate text-grafite">{f.rotulo}</span>
              </span>
              <span className="shrink-0 font-semibold tabular-nums text-grafite">{pct(f.pct)}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-4 space-y-1 border-t border-linha pt-3 text-[12.5px] text-suave">
        {d.aPagar > 0 && (
          <p data-a-pagar>
            Contas a pagar pendentes: <span className="tabular-nums text-grafite">{moeda(formatBRL(d.aPagar))}</span>
          </p>
        )}
        {d.semCaixa && <p>Informe o caixa no Resumo para ele entrar aqui.</p>}
        {d.caixaNegativo !== null && (
          <p>
            Caixa negativo (<span className="tabular-nums">{moeda(formatBRL(d.caixaNegativo))}</span>): fica fora da rosca.
          </p>
        )}
        <p>Aparelhos e acessórios pelo custo de compra.</p>
      </div>
    </div>
  )
}
