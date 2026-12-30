import { Link } from 'react-router-dom'
import { formatBRL, formatPercent } from '../../lib/format'
import { useValoresOcultos } from '../../hooks/useValoresOcultos'
import type { ComparacaoMes, MetaViva, Projecao } from '../../lib/inicioMes'

// O mês em um cartão só (pedido do Pedro, 25/12/2026, noite): lucro, meta viva, comparação justa com o mês
// passado (até o mesmo dia) e a projeção do fechamento em três cenários.

const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
// Projeção é estimativa: sem centavos, para caber nos três cartões do celular sem cortar.
const reais = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })

export function MesVivoCard({ lucroMes, meta, comparacao, projecao, nomeMes }: { lucroMes: number; meta: MetaViva | null; comparacao: ComparacaoMes; projecao: Projecao; nomeMes: string }) {
  const { moeda, ocultos } = useValoresOcultos()
  const metaValor = meta?.meta ?? 0
  const cenarios: { id: 'ruim' | 'provavel' | 'bom'; rotulo: string; valor: number }[] = [
    { id: 'ruim', rotulo: 'Ruim', valor: projecao.ruim },
    { id: 'provavel', rotulo: 'Provável', valor: projecao.provavel },
    { id: 'bom', rotulo: 'Bom', valor: projecao.bom },
  ]
  return (
    <section className="rounded-3xl bg-noite p-5 text-noite-texto shadow-[0_10px_30px_-18px_rgba(44,45,43,0.7)]" aria-label={`Lucro de ${nomeMes}`} data-mes-vivo>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[12.5px] font-medium text-noite-texto/75">Lucro bruto do mês · {nomeMes}</p>
          <p className="mt-1 truncate text-[32px] font-semibold leading-none tabular-nums tracking-[-0.02em]" data-mes-lucro>
            {moeda(formatBRL(lucroMes))}
          </p>
        </div>
        {comparacao.variacao !== null && (
          <span
            className={`mt-1 shrink-0 rounded-full px-2.5 py-1 text-[12px] font-semibold ${ocultos ? 'bg-noite-texto/10' : comparacao.variacao < 0 ? 'bg-[#a3361a]/75' : 'bg-[#2f5d3a]/85'}`}
            title={`Comparado com ${ddmm(comparacao.periodoAnterior.inicio)} a ${ddmm(comparacao.periodoAnterior.fim)}`}
            data-mes-comparacao={Math.round(comparacao.variacao * 100)}
          >
            {comparacao.variacao >= 0 ? '▲' : '▼'} {formatPercent(Math.abs(comparacao.variacao))}
          </span>
        )}
      </div>
      <p className="mt-1.5 text-[12.5px] text-noite-texto/75" data-mes-comparacao-texto>
        {comparacao.variacao !== null
          ? `Mês passado até o dia ${comparacao.diaAnterior}: ${moeda(formatBRL(comparacao.anterior))}`
          : comparacao.atual > 0
            ? `Mês passado até o dia ${comparacao.diaAnterior}: sem lucro para comparar`
            : 'Ainda sem venda neste mês'}
      </p>

      {/* 1. Meta viva */}
      <div className="mt-4 border-t border-noite-texto/10 pt-4" data-meta-viva>
        {meta ? (
          <>
            <div className="flex items-baseline justify-between gap-3 text-[12.5px]">
              <span className="font-medium text-noite-texto/80">Meta {moeda(formatBRL(metaValor))}</span>
              <span className="tabular-nums text-noite-texto/75">{Math.round(meta.progresso * 100)}%</span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-noite-texto/10" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round(meta.progresso * 100))} aria-label="Meta do mês">
              <div className={`h-full rounded-full transition-[width] duration-500 ${meta.batida ? 'bg-profit' : 'bg-terracota'}`} style={{ width: `${Math.min(100, meta.progresso * 100)}%` }} />
            </div>
            <p className="mt-2 text-[13px] leading-snug text-noite-texto/85" data-meta-falta>
              {meta.batida ? (
                'Meta batida. Daqui para frente é lucro extra.'
              ) : (
                <>
                  Faltam <strong className="font-semibold text-noite-texto">{moeda(formatBRL(meta.falta))}</strong>: {moeda(formatBRL(meta.porDia))} por dia nos {meta.diasRestantes}{' '}
                  {meta.diasRestantes === 1 ? 'dia' : 'dias'} que restam
                  {meta.aparelhos !== null ? `, cerca de ${meta.aparelhos} ${meta.aparelhos === 1 ? 'aparelho' : 'aparelhos'} pela sua margem média` : ''}.
                </>
              )}
            </p>
          </>
        ) : (
          <p className="text-[13px] text-noite-texto/70">
            Sem meta definida.{' '}
            <Link to="/config" className="font-medium text-noite-texto underline underline-offset-2">
              Definir a meta do mês
            </Link>
          </p>
        )}
      </div>

      {/* 2. Projeção do fechamento */}
      <div className="mt-4 border-t border-noite-texto/10 pt-4" data-projecao>
        <p className="text-[12.5px] font-medium text-noite-texto/80">Onde o mês deve fechar</p>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {cenarios.map((c) => (
            <div key={c.id} className={`rounded-2xl px-2.5 py-2 ${c.id === 'provavel' ? 'bg-noite-texto/[0.12] ring-1 ring-noite-texto/15' : 'bg-noite-texto/5'}`} data-cenario={c.id}>
              <p className="text-[11.5px] text-noite-texto/75">{c.rotulo}</p>
              <p className="whitespace-nowrap text-[15px] font-semibold tabular-nums">{moeda(reais(c.valor))}</p>
              {metaValor > 0 && !ocultos && <p className={`text-[11px] ${c.valor >= metaValor ? 'text-[#9fd3ad]' : 'text-noite-texto/70'}`}>{c.valor >= metaValor ? 'bate a meta' : 'abaixo da meta'}</p>}
            </div>
          ))}
        </div>
        <p className="mt-2 text-[11.5px] leading-snug text-noite-texto/75">
          {projecao.diasRestantes === 0 ? 'Último dia do mês: é o que está aí.' : `Ritmo dos últimos 30 dias (${moeda(formatBRL(projecao.ritmoDia))} por dia) nos ${projecao.diasRestantes} dias que faltam. Ruim é metade do ritmo, bom é uma vez e meia.`}
        </p>
      </div>
    </section>
  )
}
