import { Link } from 'react-router-dom'
import { formatBRL, formatDate } from '../../lib/format'
import { nomeMes } from '../../lib/gastos'
import type { MesSaudavel } from '../../lib/mesSaudavel'

// "Quanto eu tenho que tirar naquele mês para ter um lucro e operação saudável na loja" (pedido do Pedro,
// 30/12/2026). Lucro nas vendas que o mês precisa = gastos do mês + o lucro que deve sobrar para você.

const SITUACAO = {
  saudavel: { rotulo: 'Saudável', classe: 'border-profit/30 bg-profit/10 text-profit' },
  contas_pagas: { rotulo: 'Contas pagas, falta o lucro', classe: 'border-stale/30 bg-stale/10 text-stale' },
  abaixo: { rotulo: 'Ainda não pagou as contas', classe: 'border-loss/30 bg-loss/10 text-loss' },
} as const

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

export function MesSaudavelCard({ s, moeda }: { s: MesSaudavel; moeda: (t: string) => string }) {
  const nome = nomeMes(s.mes, false)
  const R = (v: number) => moeda(formatBRL(v))
  const situacao = SITUACAO[s.situacao]
  const pctFeito = s.precisaLucrar > 0 ? Math.min(100, (s.lucroFeito / s.precisaLucrar) * 100) : 100
  const pctEmpate = s.precisaLucrar > 0 ? Math.min(100, (s.gastoDoMes / s.precisaLucrar) * 100) : 0
  const fechado = !s.emAndamento && s.diasRestantes === 0
  const pesoAlto = s.pesoDosGastos !== null && s.pesoDosGastos > 0.5

  return (
    <section className="rounded-3xl border border-linha bg-papel p-5" aria-label="Para o mês fechar saudável" data-mes-saudavel={s.situacao}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[16px] font-medium text-grafite">{fechado ? `Como ${nome} fechou` : `Para ${nome} fechar saudável`}</h3>
        <span className={`rounded-full border px-2.5 py-0.5 text-[12px] font-medium ${situacao.classe}`} data-mes-saudavel-situacao>
          {situacao.rotulo}
        </span>
      </div>

      <p className="mt-3 text-[13px] text-suave">{fechado ? 'Lucro nas vendas que o mês precisava' : 'Você precisa ganhar este mês (lucro nas vendas) para a loja ficar rentável e saudável'}</p>
      <p className="text-[30px] font-semibold leading-tight tabular-nums text-grafite" data-mes-saudavel-precisa>
        {R(s.precisaLucrar)}
      </p>
      <p className="mt-0.5 text-[13px] text-suave" data-mes-saudavel-soma>
        {R(s.gastoDoMes)} de gastos + {R(s.lucroDesejado)} de lucro para você{s.usouMeta ? ' (sua meta)' : ''}
      </p>

      {/* Andamento: o traço é o ponto de empate (só os gastos). */}
      <div className="mt-4">
        <div className="relative h-3 overflow-hidden rounded-full bg-vitrine" role="img" aria-label={`Já tirou ${formatBRL(s.lucroFeito)} de ${formatBRL(s.precisaLucrar)}`}>
          <div className={`h-full rounded-full ${s.situacao === 'saudavel' ? 'bg-profit' : s.situacao === 'contas_pagas' ? 'bg-stale' : 'bg-loss'}`} style={{ width: `${pctFeito}%` }} />
          {pctEmpate > 0 && pctEmpate < 100 && <div className="absolute top-0 h-full w-0.5 bg-grafite" style={{ left: `calc(${pctEmpate}% - 1px)` }} title="Ponto de empate" />}
        </div>
        <div className="mt-1.5 flex items-baseline justify-between gap-3 text-[13px]">
          <span className="text-grafite" data-mes-saudavel-feito>
            Já tirou <span className="font-semibold tabular-nums">{R(s.lucroFeito)}</span>
            <span className="text-suave"> · {plural(s.aparelhosVendidos, 'aparelho', 'aparelhos')}</span>
          </span>
          <span className={`shrink-0 font-medium tabular-nums ${s.falta > 0 ? 'text-grafite' : 'text-profit'}`} data-mes-saudavel-falta>
            {s.falta > 0 ? `Falta ${R(s.falta)}` : 'Meta batida'}
          </span>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2 border-t border-linha pt-4">
        <Numero rotulo="Aparelhos no mês" valor={s.aparelhosParaMeta !== null ? String(s.aparelhosParaMeta) : '—'} detalhe={s.aparelhosEmpate !== null ? `empate: ${s.aparelhosEmpate}` : 'sem margem'} dado="meta" />
        <Numero
          rotulo={fechado ? 'Faltou' : 'Falta vender'}
          valor={s.faltaAparelhos === null ? '—' : s.faltaAparelhos === 0 ? '0' : plural(s.faltaAparelhos, 'aparelho', 'aparelhos')}
          detalhe={fechado ? nome : s.diasRestantes > 0 ? `em ${plural(s.diasRestantes, 'dia', 'dias')}` : ''}
          dado="falta"
        />
        <Numero
          rotulo="No ritmo de hoje"
          valor={s.projecao !== null ? R(s.projecao) : '—'}
          detalhe={s.projecao === null ? (s.emAndamento ? 'a partir do 3º dia' : 'mês fechado') : s.projecao >= s.precisaLucrar ? 'fecha na meta' : 'fecha abaixo'}
          tom={s.projecao === null ? undefined : s.projecao >= s.precisaLucrar ? 'bom' : 'ruim'}
          dado="ritmo"
        />
      </div>

      <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-vitrine px-4 py-3" data-mes-saudavel-tirar>
        <div className="min-w-0">
          <p className="text-[13px] text-suave">Dá para tirar para você agora</p>
          <p className="text-[12px] text-suave">
            {s.pctPessoal !== null ? `${s.pctPessoal}% do lucro que sobrou` : 'O lucro que sobrou'} depois dos gastos{s.retiradasDoMes > 0 ? `, menos ${R(s.retiradasDoMes)} já tirados` : ''}
            {s.caixa !== null ? ', até o que tem no caixa' : ''}
          </p>
        </div>
        <p className="shrink-0 text-[19px] font-semibold tabular-nums text-grafite">{R(s.podeTirar)}</p>
      </div>

      {s.pesoDosGastos !== null && (
        <p className={`mt-3 text-[13px] ${pesoAlto ? 'text-stale' : 'text-suave'}`} data-mes-saudavel-peso>
          Os gastos levam {Math.round(s.pesoDosGastos * 100)}% do lucro das vendas{pesoAlto ? ': acima do saudável (até 50%). Corte gasto ou aumente o giro.' : ' (saudável: até 50%).'}
        </p>
      )}

      <details className="mt-3 text-[13px]" data-mes-saudavel-conta>
        <summary className="cursor-pointer font-medium text-grafite">Como chegou nesses números</summary>
        <ul className="mt-2 space-y-1.5 text-suave">
          <li>
            <span className="text-grafite">Gastos do mês: {R(s.gastoDoMes)}.</span>{' '}
            {fechado
              ? 'O que foi pago no mês.'
              : s.usouMedia
                ? `Usei a média dos 3 meses anteriores (${R(s.mediaAnterior ?? 0)}), maior que o lançado até agora (${R(s.gastosPagos + s.aPagar)}), para não ser pego de surpresa.`
                : `${R(s.gastosPagos)} já pagos + ${R(s.aPagar)} que ainda vencem até ${formatDate(s.periodo.fim)}${s.mediaAnterior !== null ? ` (média dos 3 meses anteriores: ${R(s.mediaAnterior)})` : ''}.`}
          </li>
          <li>
            <span className="text-grafite">Lucro para você: {R(s.lucroDesejado)}.</span>{' '}
            {s.usouMeta ? 'É a sua meta do mês, em Ajustes.' : 'Sem meta em Ajustes, usei a regra de loja saudável: sobrar pelo menos o mesmo valor dos gastos.'}
          </li>
          <li>
            <span className="text-grafite">Lucro por aparelho: {s.lucroPorAparelho !== null ? R(s.lucroPorAparelho) : 'sem base ainda'}.</span>{' '}
            {s.fonteMargem === 'vendas'
              ? `Margem média dos últimos 90 dias (${R(s.margemMedia ?? 0)})`
              : s.fonteMargem === 'lucro_minimo'
                ? `Sem venda nos últimos 90 dias: usei o lucro mínimo dos Ajustes da Loja (${R(s.margemMedia ?? 0)})`
                : 'Sem venda nos últimos 90 dias e sem lucro mínimo nos Ajustes da Loja'}
            {s.reservaPorAparelho > 0 && s.fonteMargem !== 'nenhuma' ? `, menos ${R(s.reservaPorAparelho)} da reserva de garantia de cada aparelho.` : '.'}
          </li>
          <li>Lucro nas vendas é o mesmo do Resumo: preço menos custo, já sem a taxa da maquininha. Compra de aparelho não entra como gasto.</li>
          <li>Empate = aparelhos que só pagam os gastos do mês. Acima dele, cada venda vira lucro.</li>
        </ul>
        {!s.usouMeta && (
          <Link to="/config" className="mt-2 inline-flex h-9 items-center rounded-full border border-linha-forte bg-papel px-3.5 text-[13px] font-medium text-grafite hover:border-grafite" data-mes-saudavel-meta>
            Definir minha meta de lucro
          </Link>
        )}
      </details>
    </section>
  )
}

function Numero({ rotulo, valor, detalhe, tom, dado }: { rotulo: string; valor: string; detalhe: string; tom?: 'bom' | 'ruim'; dado: string }) {
  return (
    <div className="min-w-0" data-mes-saudavel-numero={dado}>
      <p className="truncate text-[12px] text-suave">{rotulo}</p>
      <p className={`truncate text-[17px] font-semibold tabular-nums ${tom === 'bom' ? 'text-profit' : tom === 'ruim' ? 'text-loss' : 'text-grafite'}`}>{valor}</p>
      <p className="truncate text-[11.5px] text-suave">{detalhe}</p>
    </div>
  )
}
