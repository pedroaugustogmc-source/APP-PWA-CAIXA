import type Decimal from 'decimal.js'
import { useVendas } from '../hooks/useVendas'
import { useAparelhos } from '../hooks/useAparelhos'
import { useAcessorios } from '../hooks/useAcessorios'
import { useContasPagar } from '../hooks/useContasPagar'
import { useContasReceber } from '../hooks/useContasReceber'
import { useConfiguracoes } from '../hooks/useConfiguracoes'
import {
  kpiAparelhosParados,
  kpiCapitalPresoEmEstoque,
  kpiCapitalTotalInvestido,
  kpiGiroEstoqueMedio,
  kpiLucro,
  kpiMargemPorModelo,
  kpiTicketMedio,
  kpiVariacaoLucroMesAnterior,
  periodoMesAtual,
  periodoSemanaAtual,
} from '../lib/dashboard'
import { kpiFluxoCaixa, resumoContas } from '../lib/financeiro'
import { KpiCard } from '../components/KpiCard'
import { RankedMargemList } from '../components/RankedMargemList'
import { MetaMensalCard } from '../components/dashboard/MetaMensalCard'
import { MetaSemanalCard } from '../components/dashboard/MetaSemanalCard'
import { AvisosClientesCard } from '../components/dashboard/AvisosClientesCard'
import { Card, CardLabel } from '../components/Card'
import { LoadingSpinner } from '../components/LoadingSpinner'
import { IconAlert } from '../components/icons'
import { formatBRL, formatDias } from '../lib/format'
import { metaSemanalEfetiva } from '../lib/metas'

export function DashboardPage() {
  const { vendas, loading: loadingVendas } = useVendas()
  const { aparelhos, loading: loadingAparelhos } = useAparelhos()
  const { acessorios, loading: loadingAcessorios } = useAcessorios()
  const { contas: contasPagar, loading: loadingContasPagar } = useContasPagar()
  const { contas: contasReceber, loading: loadingContasReceber } = useContasReceber()
  const { config, loading: loadingConfig } = useConfiguracoes(true)

  const loading =
    loadingVendas || loadingAparelhos || loadingAcessorios || loadingContasPagar || loadingContasReceber || loadingConfig
  if (loading) return <LoadingSpinner label="Calculando KPIs…" />

  const mesAtual = periodoMesAtual()
  const semanaAtual = periodoSemanaAtual()

  const lucroMes = kpiLucro(vendas, mesAtual)
  const lucroSemana = kpiLucro(vendas, semanaAtual)
  const metaSemana = metaSemanalEfetiva(config.meta_semanal_lucro, config.meta_mensal_lucro)
  const lucroTotal = kpiLucro(vendas)
  const ticketMedio = kpiTicketMedio(vendas, mesAtual)
  const variacaoMesAnterior = kpiVariacaoLucroMesAnterior(vendas)
  const giroMedio = kpiGiroEstoqueMedio(vendas)
  const capital = kpiCapitalPresoEmEstoque(aparelhos, acessorios)
  const totalInvestido = kpiCapitalTotalInvestido(aparelhos, acessorios, vendas)
  const ranking = kpiMargemPorModelo(vendas)
  const parados = kpiAparelhosParados(aparelhos, config.dias_estoque_parado_alerta)
  const fluxoCaixa = kpiFluxoCaixa(vendas, contasReceber, contasPagar, mesAtual, aparelhos)
  const resumoPagar = resumoContas(contasPagar)

  return (
    <div className="space-y-5">
      <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-slate-900">Dashboard</h2>

      <AvisosClientesCard />

      <MetaMensalCard
        lucroMes={lucroMes.toNumber()}
        metaMensal={config.meta_mensal_lucro}
        variacaoMesAnterior={variacaoMesAnterior}
      />
      <MetaSemanalCard lucroSemana={lucroSemana.toNumber()} metaSemanal={metaSemana.valor} calculada={metaSemana.calculada} />

      <div className="grid grid-cols-2 gap-3">
        <KpiCard label="Lucro total" value={formatBRL(lucroTotal)} tone="auto" />
        <KpiCard label="Ticket médio do mês" value={formatBRL(ticketMedio)} />
        <KpiCard label="Giro médio de estoque" value={formatDias(Math.round(giroMedio))} />
        <KpiCard label="Capital preso em estoque" value={formatBRL(capital.total)} />
        <KpiCard
          label="Total investido"
          value={formatBRL(totalInvestido)}
          helpText="Soma de tudo que já foi gasto comprando aparelhos e acessórios, vendidos ou não"
          className="col-span-2"
        />
      </div>

      <Card className="space-y-2">
        <CardLabel>Fluxo de caixa do mês</CardLabel>
        <div className="flex items-center justify-between text-sm">
          <span className="text-slate-600">Entrou</span>
          <strong className="tabular-nums text-profit">{formatBRL(fluxoCaixa.entrou)}</strong>
        </div>
        <LinhaFluxo rotulo="Vendas (já sem taxa da maquininha)" valor={fluxoCaixa.detalhe.vendas} />
        <LinhaFluxo rotulo="Contas recebidas" valor={fluxoCaixa.detalhe.recebimentos} />
        <div className="flex items-center justify-between pt-1 text-sm">
          <span className="text-slate-600">Saiu</span>
          <strong className="tabular-nums text-loss">{formatBRL(fluxoCaixa.saiu)}</strong>
        </div>
        <LinhaFluxo rotulo="Compra de aparelhos (com frete)" valor={fluxoCaixa.detalhe.compras} />
        <LinhaFluxo rotulo="Contas pagas" valor={fluxoCaixa.detalhe.contasPagas} />
        <LinhaFluxo rotulo="Comissões" valor={fluxoCaixa.detalhe.comissoes} />
        <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-base">
          <span className="font-semibold text-slate-800">Saldo</span>
          <strong className={`tabular-nums ${fluxoCaixa.saldo.isNegative() ? 'text-loss' : 'text-profit'}`}>
            {formatBRL(fluxoCaixa.saldo)}
          </strong>
        </div>
        <p className="text-xs text-slate-500">
          Dinheiro que entrou e saiu de verdade neste mês. Aparelho comprado este mês e ainda no estoque deixa o saldo negativo até ser vendido.
        </p>
      </Card>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <p className="mb-2 text-xs font-medium text-slate-500">Margem média por modelo/produto · últimos vendidos primeiro</p>
        <RankedMargemList itens={ranking} />
      </div>

      {parados.length > 0 && (
        <div className="flex items-center gap-2 rounded-xl border border-stale/30 bg-stale/10 p-4">
          <IconAlert className="h-4 w-4 shrink-0 text-stale" />
          <p className="text-sm font-semibold text-stale">
            {parados.length} {parados.length === 1 ? 'aparelho passou' : 'aparelhos passaram'} do prazo. Veja em Estoque
          </p>
        </div>
      )}

      {resumoPagar.quantidadeAtrasada > 0 && (
        <div className="flex items-center gap-2 rounded-xl border border-loss/25 bg-loss/5 p-4">
          <IconAlert className="h-4 w-4 shrink-0 text-loss" />
          <p className="text-sm font-semibold text-loss">
            {resumoPagar.quantidadeAtrasada} {resumoPagar.quantidadeAtrasada === 1 ? 'conta atrasada' : 'contas atrasadas'} pra pagar
            ({formatBRL(resumoPagar.totalAtrasado)}). Veja em Financeiro
          </p>
        </div>
      )}
    </div>
  )
}

function LinhaFluxo({ rotulo, valor }: { rotulo: string; valor: Decimal }) {
  if (valor.isZero()) return null
  return (
    <div className="flex items-center justify-between pl-3 text-xs text-slate-500">
      <span>{rotulo}</span>
      <span className="tabular-nums">{formatBRL(valor)}</span>
    </div>
  )
}
