import { Link } from 'react-router-dom'
import { formatBRL } from '../../lib/format'
import { useValoresOcultos } from '../../hooks/useValoresOcultos'
import type { GiroCapital, PontoEquilibrio } from '../../lib/inicioMes'

// Ponto de equilíbrio e giro do capital, lado a lado no Início (pedido do Pedro, 25/12/2026, noite).

const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
const vezes = (v: number) => `${v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}×`

function Anel({ fracao, cor, dado }: { fracao: number; cor: string; dado: string }) {
  const R = 15
  const C = 2 * Math.PI * R
  return (
    <svg viewBox="0 0 36 36" className="h-12 w-12 shrink-0 -rotate-90" aria-hidden="true">
      <circle cx="18" cy="18" r={R} fill="none" style={{ stroke: 'var(--color-vitrine)' }} strokeWidth="4.5" />
      <circle cx="18" cy="18" r={R} fill="none" style={{ stroke: cor }} strokeWidth="4.5" strokeLinecap="round" strokeDasharray={`${Math.min(1, fracao) * C} ${C}`} data-anel={dado} data-anel-valor={Math.round(Math.min(1, fracao) * 100)} />
    </svg>
  )
}

export function SaudeDoMesCards({ equilibrio, giro }: { equilibrio: PontoEquilibrio | null; giro: GiroCapital }) {
  const { moeda } = useValoresOcultos()
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2" data-saude-mes>
      <section className="rounded-3xl border border-linha bg-papel p-4 sm:p-5" aria-label="Ponto de equilíbrio" data-ponto-equilibrio>
        <p className="text-[13px] text-suave">Ponto de equilíbrio</p>
        {equilibrio ? (
          <div className="mt-2 flex items-center gap-3">
            <Anel fracao={equilibrio.cobertura} cor={equilibrio.passouEm ? 'var(--color-profit)' : 'var(--color-terracota)'} dado="equilibrio" />
            <div className="min-w-0">
              <p className="text-[19px] font-semibold leading-tight tabular-nums text-grafite">{Math.round(equilibrio.cobertura * 100)}%</p>
              <p className="text-[12.5px] leading-snug text-suave" data-equilibrio-texto>
                {equilibrio.passouEm
                  ? `As contas fixas (${moeda(formatBRL(equilibrio.fixas))}) foram pagas pelo lucro em ${ddmm(equilibrio.passouEm)}. O resto é seu.`
                  : `Faltam ${moeda(formatBRL(equilibrio.falta))} de lucro para pagar as contas fixas (${moeda(formatBRL(equilibrio.fixas))})${equilibrio.aparelhos !== null ? `: cerca de ${equilibrio.aparelhos} ${equilibrio.aparelhos === 1 ? 'aparelho' : 'aparelhos'}` : ''}.`}
              </p>
            </div>
          </div>
        ) : (
          <p className="mt-2 text-[13px] leading-snug text-suave">
            Sem contas fixas cadastradas.{' '}
            <Link to="/financeiro/pagar" className="font-medium text-grafite underline underline-offset-2">
              Cadastrar em A pagar
            </Link>
          </p>
        )}
      </section>

      <section className="rounded-3xl border border-linha bg-papel p-4 sm:p-5" aria-label="Giro do capital" data-giro-capital>
        <p className="text-[13px] text-suave">Giro do capital no mês</p>
        <div className="mt-2 flex items-center gap-3">
          <Anel fracao={giro.giro ?? 0} cor="var(--color-grafite)" dado="giro" />
          <div className="min-w-0">
            <p className="text-[19px] font-semibold leading-tight tabular-nums text-grafite" data-giro-valor>
              {giro.giro === null ? '—' : vezes(giro.giro)}
            </p>
            <p className="text-[12.5px] leading-snug text-suave" data-giro-texto>
              {giro.giro === null
                ? 'Sem aparelho no estoque agora.'
                : `${moeda(formatBRL(giro.custoVendidoMes))} vendidos (de custo) sobre ${moeda(formatBRL(giro.capitalEstoque))} parados no estoque.`}{' '}
              {giro.diasMedios !== null ? `Vende em ${giro.diasMedios} ${giro.diasMedios === 1 ? 'dia' : 'dias'}, em média.` : giro.vendidosMes ? '' : 'Nenhum aparelho vendido no mês ainda.'}
            </p>
          </div>
        </div>
      </section>
    </div>
  )
}
