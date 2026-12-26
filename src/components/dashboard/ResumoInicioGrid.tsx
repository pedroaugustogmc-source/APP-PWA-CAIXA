import { formatBRL } from '../../lib/format'
import { resumoInicio } from '../../lib/resumoInicio'
import { useValoresOcultos } from '../../hooks/useValoresOcultos'
import type { ContaPagar, VendaCompleta } from '../../types/domain'

const pct = (v: number) => `${v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
const dataBr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
const vendasTexto = (n: number) => (n === 1 ? '1 venda' : `${n} vendas`)

/** Com sinal de + quando é lucro (como no modelo): "+ R$ 350,75". */
function comSinal(v: number) {
  return v > 0 ? `+ ${formatBRL(v)}` : formatBRL(v)
}

function Cartao({ children, dado, largo = false }: { children: React.ReactNode; dado: string; largo?: boolean }) {
  return (
    <div className={`min-w-0 rounded-3xl ${largo ? 'col-span-2' : ''} border border-linha bg-papel p-4 shadow-[0_2px_10px_-6px_rgba(44,45,43,0.18)] sm:p-5`} data-resumo={dado}>
      {children}
    </div>
  )
}

export function ResumoInicioGrid({ vendas, contasPagar }: { vendas: VendaCompleta[]; contasPagar: ContaPagar[] }) {
  const { moeda, ocultos } = useValoresOcultos()
  // "Fôlego do caixa" saiu do Início (pedido do Pedro, 25/12/2026, noite).
  const r = resumoInicio({ vendas, contasPagar, caixa: null })
  const cor = (v: number) => (ocultos || v === 0 ? 'text-grafite' : v > 0 ? 'text-profit' : 'text-loss')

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
      <Cartao dado="ano" largo>
        <p className="text-[13px] text-suave">Retorno no ano</p>
        <p className="mt-1 text-[21px] font-semibold tabular-nums leading-tight text-grafite sm:text-[24px]">{r.retornoAno !== null ? pct(r.retornoAno) : '—'}</p>
        <p className={`mt-1 text-[12.5px] leading-snug ${r.lucroAno > 0 && !ocultos ? 'text-profit' : 'text-suave'}`}>
          {r.vendasAno ? `${moeda(formatBRL(r.lucroAno))} de lucro em ${vendasTexto(r.vendasAno)}` : 'Nenhuma venda no ano ainda'}
        </p>
      </Cartao>
    </div>
  )
}
