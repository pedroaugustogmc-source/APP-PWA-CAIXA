import { formatBRL } from '../../lib/format'
import { META_FOLEGO_MESES, resumoInicio } from '../../lib/resumoInicio'
import { useValoresOcultos } from '../../hooks/useValoresOcultos'
import { useCaixaDaLoja } from '../../hooks/useCaixaDaLoja'
import type { ContaPagar, VendaCompleta } from '../../types/domain'

const pct = (v: number) => `${v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
const meses = (v: number) => `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} ${v === 1 ? 'mês' : 'meses'}`
const dataBr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
const vendasTexto = (n: number) => (n === 1 ? '1 venda' : `${n} vendas`)

/** Com sinal de + quando é lucro (como no modelo): "+ R$ 350,75". */
function comSinal(v: number) {
  return v > 0 ? `+ ${formatBRL(v)}` : formatBRL(v)
}

function Cartao({ children, dado }: { children: React.ReactNode; dado: string }) {
  return (
    <div className="min-w-0 rounded-3xl border border-linha bg-papel p-4 shadow-[0_2px_10px_-6px_rgba(44,45,43,0.18)] sm:p-5" data-resumo={dado}>
      {children}
    </div>
  )
}

export function ResumoInicioGrid({ vendas, contasPagar }: { vendas: VendaCompleta[]; contasPagar: ContaPagar[] }) {
  const { moeda, ocultos } = useValoresOcultos()
  const caixa = useCaixaDaLoja()
  const r = resumoInicio({ vendas, contasPagar, caixa: caixa ?? null })
  const cor = (v: number) => (ocultos || v === 0 ? 'text-grafite' : v > 0 ? 'text-profit' : 'text-loss')
  const folegoPct = r.folegoMeses !== null ? Math.min(1, r.folegoMeses / META_FOLEGO_MESES) : 0
  const R = 15
  const C = 2 * Math.PI * R

  return (
    <div className="grid grid-cols-2 gap-3" data-resumo-inicio>
      <Cartao dado="mes">
        <p className="text-[13px] text-suave">Lucro do mês</p>
        <p className={`mt-1 truncate text-[21px] font-semibold tabular-nums leading-tight sm:text-[24px] ${cor(r.lucroMes)}`}>{moeda(comSinal(r.lucroMes))}</p>
        <p className="mt-1 text-[12.5px] leading-snug text-suave">
          {r.retornoMes !== null ? `${r.retornoMes > 0 ? '+' : ''}${pct(r.retornoMes)} sobre o custo · ${vendasTexto(r.vendasMes)}` : 'Nenhuma venda no mês ainda'}
        </p>
      </Cartao>
      <Cartao dado="semana">
        <p className="text-[13px] text-suave">Lucro da semana</p>
        <p className={`mt-1 truncate text-[21px] font-semibold tabular-nums leading-tight sm:text-[24px] ${cor(r.lucroSemana)}`}>{moeda(comSinal(r.lucroSemana))}</p>
        <p className="mt-1 text-[12.5px] leading-snug text-suave">
          {vendasTexto(r.vendasSemana)} desde domingo, {dataBr(r.inicioSemana)}
        </p>
      </Cartao>
      <Cartao dado="ano">
        <p className="text-[13px] text-suave">Retorno no ano</p>
        <p className="mt-1 text-[21px] font-semibold tabular-nums leading-tight text-grafite sm:text-[24px]">{r.retornoAno !== null ? pct(r.retornoAno) : '—'}</p>
        <p className={`mt-1 text-[12.5px] leading-snug ${r.lucroAno > 0 && !ocultos ? 'text-profit' : 'text-suave'}`}>
          {r.vendasAno ? `${moeda(formatBRL(r.lucroAno))} de lucro em ${vendasTexto(r.vendasAno)}` : 'Nenhuma venda no ano ainda'}
        </p>
      </Cartao>
      <Cartao dado="folego">
        <div className="flex items-center gap-3">
          <svg viewBox="0 0 36 36" className="h-12 w-12 shrink-0 -rotate-90" aria-hidden="true">
            <circle cx="18" cy="18" r={R} fill="none" stroke="#efebe3" strokeWidth="4.5" />
            <circle cx="18" cy="18" r={R} fill="none" stroke="#ad5c30" strokeWidth="4.5" strokeLinecap="round" strokeDasharray={`${folegoPct * C} ${C}`} data-anel-folego={Math.round(folegoPct * 100)} />
          </svg>
          <div className="min-w-0">
            <p className="text-[13px] text-suave">Fôlego do caixa</p>
            <p className="text-[19px] font-semibold tabular-nums leading-tight text-grafite sm:text-[22px]">
              {caixa === undefined ? '…' : r.folegoMeses !== null ? meses(r.folegoMeses) : '—'}
            </p>
            <p className="text-[12px] leading-snug text-suave">
              {caixa === null ? 'Informe o caixa no Resumo' : r.fixasPorMes > 0 ? `Meta: ${META_FOLEGO_MESES} meses de contas fixas` : 'Sem contas fixas cadastradas'}
            </p>
          </div>
        </div>
      </Cartao>
    </div>
  )
}
