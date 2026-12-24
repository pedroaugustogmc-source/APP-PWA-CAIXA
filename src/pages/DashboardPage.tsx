import { Link } from 'react-router-dom'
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
      <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-slate-900">Início</h2>

      {(parados.length > 0 || resumoPagar.quantidadeAtrasada > 0) && (
        <Link
          to="/avisos"
          className="flex items-center justify-between gap-3 rounded-3xl border border-linha bg-papel px-5 py-4 transition-colors hover:border-linha-forte"
        >
          <span className="flex min-w-0 items-start gap-3">
            <span className="mt-[7px] size-2.5 shrink-0 rounded-full bg-terracota" aria-hidden="true" />
            <span className="min-w-0 text-[14.5px] leading-snug text-grafite">
              {[
                resumoPagar.quantidadeAtrasada > 0
                  ? `${resumoPagar.quantidadeAtrasada} ${resumoPagar.quantidadeAtrasada === 1 ? 'conta atrasada' : 'contas atrasadas'} (${formatBRL(resumoPagar.totalAtrasado)})`
                  : null,
                parados.length > 0 ? `${parados.length} ${parados.length === 1 ? 'aparelho passou' : 'aparelhos passaram'} do prazo` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </span>
          <span className="shrink-0 text-[14px] font-medium text-terracota">Ver avisos →</span>
        </Link>
      )}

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

      <div className="rounded-3xl border border-linha bg-papel p-5">
        <CardLabel>Margem por modelo</CardLabel>
        <p className="-mt-1 mb-3 text-[13px] text-suave">Média de cada modelo, dos vendidos mais recentes para os mais antigos.</p>
        <RankedMargemList itens={ranking} />
      </div>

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
