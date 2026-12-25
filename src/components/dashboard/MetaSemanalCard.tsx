import { formatBRL } from '../../lib/format'
import type { PeriodoFiltro, SemanaDoMes } from '../../lib/dashboard'
import { useValoresOcultos } from '../../hooks/useValoresOcultos'

interface Props {
  lucroSemana: number
  metaSemanal: number
  /** true quando a meta veio da meta do mês (Ajustes sem meta semanal). */
  calculada?: boolean
  /** Semana atual (domingo a sábado). */
  semana?: PeriodoFiltro
  /** Vendas concluídas nesta semana. */
  vendasSemana?: number
  /** Data da última venda concluída. */
  ultimaVenda?: string | null
  /** O lucro do mês, semana a semana (a soma dá o lucro do mês). */
  semanas?: SemanaDoMes[]
  nomeMes?: string
}

const dataBr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

export function MetaSemanalCard({ lucroSemana, metaSemanal, calculada = false, semana, vendasSemana, ultimaVenda, semanas, nomeMes }: Props) {
  const progresso = metaSemanal > 0 ? lucroSemana / metaSemanal : null
  const { moeda } = useValoresOcultos()

  return (
    <div className="rounded-3xl border border-linha bg-papel p-5" data-meta-semanal>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-xs font-medium text-slate-500">Lucro bruto da semana</p>
        {semana && (
          <p className="text-[11px] text-slate-400 tabular-nums" data-semana-datas>
            {dataBr(semana.inicio)} a {dataBr(semana.fim)}
          </p>
        )}
      </div>
      <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">{moeda(formatBRL(lucroSemana))}</p>
      {vendasSemana === 0 && (
        <p className="mt-1 text-xs text-slate-500" data-semana-sem-venda>
          Nenhuma venda nesta semana ainda.{ultimaVenda ? ` Última venda em ${dataBr(ultimaVenda)}.` : ''}
        </p>
      )}

      {progresso !== null ? (
        <>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full transition-[width] duration-500 ${lucroSemana >= 0 ? 'bg-profit' : 'bg-loss'}`}
              style={{ width: `${Math.min(100, Math.max(0, progresso * 100))}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-slate-400">
            Meta de {moeda(formatBRL(metaSemanal))} · {(progresso * 100).toFixed(0)}% alcançado
          </p>
          {calculada && <p className="mt-0.5 text-[11px] text-slate-400">Calculada pela meta do mês. Para outra meta, mude em Ajustes.</p>}
        </>
      ) : (
        <p className="mt-2 text-xs text-slate-400">Defina a meta do mês em Ajustes que eu calculo a da semana.</p>
      )}

      {semanas && semanas.length > 0 && (
        <div className="mt-4 border-t border-linha pt-3" data-semanas-do-mes>
          <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-slate-400">Semana a semana{nomeMes ? ` em ${nomeMes}` : ''}</p>
          <ul className="mt-1.5 space-y-1">
            {semanas.map((s) => (
              <li
                key={s.inicio}
                className={`flex items-baseline justify-between gap-3 text-[13px] tabular-nums ${s.atual ? 'font-semibold text-slate-900' : 'text-slate-600'}`}
                {...(s.atual ? { 'data-semana-atual': '' } : {})}
              >
                <span>
                  {dataBr(s.inicio)} a {dataBr(s.fim)}
                  {s.atual && <span className="ml-1.5 text-[11px] font-medium text-terracota">esta semana</span>}
                </span>
                <span>
                  <span className="mr-2 text-[11px] font-normal text-slate-400">{s.vendas === 1 ? '1 venda' : `${s.vendas} vendas`}</span>
                  {moeda(formatBRL(s.lucro))}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
