import type Decimal from 'decimal.js'
import { useState, type ReactNode } from 'react'
import { useVendas } from '../hooks/useVendas'
import { useAparelhos } from '../hooks/useAparelhos'
import { useAcessorios } from '../hooks/useAcessorios'
import { useContasPagar } from '../hooks/useContasPagar'
import { useContasReceber } from '../hooks/useContasReceber'
import { useConfiguracoes } from '../hooks/useConfiguracoes'
import {
  kpiCapitalPresoEmEstoque,
  kpiCapitalTotalInvestido,
  kpiLucro,
  kpiMargemPorModelo,
  kpiTicketMedio,
  periodoMesAtual,
  periodoSemanaAtual,
  semanasDoMes,
  ultimaVendaConcluida,
  vendasNoPeriodo,
} from '../lib/dashboard'
import { kpiFluxoCaixa } from '../lib/financeiro'
import { KpiCard } from '../components/KpiCard'
import { RankedMargemList } from '../components/RankedMargemList'
import { MesVivoCard } from '../components/dashboard/MesVivoCard'
import { SaudeDoMesCards } from '../components/dashboard/SaudeDoMesCards'
import { MargemRealCard, RankingMesCard } from '../components/dashboard/RankingEMargemCards'
import { PrestacaoContasCard } from '../components/dashboard/PrestacaoContasCard'
import { LinhaDoTempoMesCard } from '../components/dashboard/LinhaDoTempoMesCard'
import { MetaSemanalCard } from '../components/dashboard/MetaSemanalCard'
import { AvisosClientesCard } from '../components/dashboard/AvisosClientesCard'
import { OQueComprarAtalho } from '../components/dashboard/OQueComprarAtalho'
import { BotaoOlho } from '../components/dashboard/BotaoOlho'
import { OndeEstaODinheiroCard } from '../components/dashboard/OndeEstaODinheiroCard'
import { ResumoInicioGrid } from '../components/dashboard/ResumoInicioGrid'
import { MesSaudavelInicio } from '../components/dashboard/MesSaudavelInicio'
import { useValoresOcultos } from '../hooks/useValoresOcultos'
import { IdentidadeVisualCard } from '../components/IdentidadeVisualCard'
import { Card, CardLabel } from '../components/Card'
import { LoadingSpinner } from '../components/LoadingSpinner'
import { formatBRL } from '../lib/format'
import { metaSemanalEfetiva } from '../lib/metas'
import { todayISO } from '../lib/calculations'
import {
  comparacaoAteOMesmoDia,
  giroDoCapital,
  margemMediaPorAparelho,
  margemRealVsEstimada,
  metaViva,
  pontoDeEquilibrio,
  projecaoFechamento,
  rankingDoMes,
} from '../lib/inicioMes'

const MESES_INICIO = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

export function DashboardPage() {
  const { moeda, ocultos } = useValoresOcultos()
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
  // O mês vivo (pedido do Pedro, 25/12/2026, noite): tudo com os mesmos números das outras telas.
  const hoje = todayISO()
  const nomeMes = MESES_INICIO[Number(mesAtual.inicio.slice(5, 7)) - 1]!
  const margemMedia = margemMediaPorAparelho(vendas, hoje)
  const meta = metaViva({ lucroMes: lucroMes.toNumber(), meta: Number(config.meta_mensal_lucro) || 0, margemMedia, hoje })
  const comparacao = comparacaoAteOMesmoDia(vendas, hoje)
  const projecao = projecaoFechamento(vendas, hoje)
  const equilibrio = pontoDeEquilibrio({ vendas, contasPagar, margemMedia, hoje })
  const giro = giroDoCapital({ vendas, aparelhos, hoje })
  const rankingMes = rankingDoMes(vendas, mesAtual)
  const margemReal = margemRealVsEstimada(vendas, mesAtual)
  const capital = kpiCapitalPresoEmEstoque(aparelhos, acessorios)
  const totalInvestido = kpiCapitalTotalInvestido(aparelhos, acessorios, vendas)
  const ranking = kpiMargemPorModelo(vendas)
  const fluxoCaixa = kpiFluxoCaixa(vendas, contasReceber, contasPagar, mesAtual, aparelhos)

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-slate-900">Início</h2>
        <BotaoOlho />
      </div>

      {/* Avisos (contas atrasadas, aparelho parado) ficam só na tela de Avisos: pedido do Pedro, 24/12/2026. */}
      {/* Enquanto a loja não tem logo, o Início oferece enviar (pedido do Pedro, 24/12/2026). Depois mora em Ajustes. */}
      <IdentidadeVisualCard compacto />
      <AvisosClientesCard />

      {/* Grade do Início (pedido do Pedro, 25/12/2026, adaptada do modelo com lucro, rentabilidade e reserva). */}
      <ResumoInicioGrid vendas={vendas} contasPagar={contasPagar} />

      {/* O mês num cartão só: lucro, meta viva, comparação até o mesmo dia e onde o mês deve fechar. */}
      <MesVivoCard lucroMes={lucroMes.toNumber()} meta={meta} comparacao={comparacao} projecao={projecao} nomeMes={nomeMes} />
      <MesSaudavelInicio />
      <MetaSemanalCard
        lucroSemana={lucroSemana.toNumber()}
        metaSemanal={metaSemana.valor}
        calculada={metaSemana.calculada}
        semana={semanaAtual}
        vendasSemana={vendasNoPeriodo(vendas, semanaAtual).length}
        ultimaVenda={ultimaVendaConcluida(vendas)}
        semanas={semanasDoMes(vendas)}
        nomeMes={nomeMes}
      />
      {/* Visual limpo (pedido do Pedro, 30/12/2026: "plataforma muito poluída"): o dia e o mês ficam à vista;
          o resto do Início fica em "Mais detalhes", fechado, e o app lembra se ele deixou aberto. */}
      <DetalhesDoInicio>
      <PrestacaoContasCard vendas={vendas} aparelhos={aparelhos} contasPagar={contasPagar} contasReceber={contasReceber} />

      {/* Saúde do mês: as contas fixas já se pagaram? O dinheiro está girando? */}
      <SaudeDoMesCards equilibrio={equilibrio} giro={giro} />
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <RankingMesCard ranking={rankingMes} nomeMes={nomeMes} />
        <MargemRealCard margem={margemReal} nomeMes={nomeMes} />
      </div>

      <OndeEstaODinheiroCard aparelhos={aparelhos} acessorios={acessorios} contasReceber={contasReceber} contasPagar={contasPagar} />
      <OQueComprarAtalho />

      <div className="grid grid-cols-2 gap-3">
        <KpiCard label="Lucro total" value={moeda(formatBRL(lucroTotal))} tone={ocultos ? 'neutral' : 'auto'} />
        {/* Cartão que só mostraria R$ 0,00 não aparece: zero solto parece erro. */}
        {!ticketMedio.isZero() && <KpiCard label="Ticket médio do mês" value={moeda(formatBRL(ticketMedio))} />}
        {!capital.total.isZero() && <KpiCard label="Capital preso em estoque" value={moeda(formatBRL(capital.total))} />}
        <KpiCard
          label="Total investido"
          value={moeda(formatBRL(totalInvestido))}
          helpText="Soma de tudo que já foi gasto comprando aparelhos e acessórios, vendidos ou não"
        />
      </div>

      <Card className="space-y-2">
        <CardLabel>Fluxo de caixa do mês</CardLabel>
        <div className="flex items-center justify-between text-sm">
          <span className="text-slate-600">Entrou</span>
          <strong className="tabular-nums text-profit">{moeda(formatBRL(fluxoCaixa.entrou))}</strong>
        </div>
        <LinhaFluxo rotulo="Vendas (já sem taxa da maquininha)" valor={fluxoCaixa.detalhe.vendas} />
        <LinhaFluxo rotulo="Contas recebidas" valor={fluxoCaixa.detalhe.recebimentos} />
        <div className="flex items-center justify-between pt-1 text-sm">
          <span className="text-slate-600">Saiu</span>
          <strong className="tabular-nums text-loss">{moeda(formatBRL(fluxoCaixa.saiu))}</strong>
        </div>
        <LinhaFluxo rotulo="Compra de aparelhos (com frete)" valor={fluxoCaixa.detalhe.compras} />
        <LinhaFluxo rotulo="Contas pagas" valor={fluxoCaixa.detalhe.contasPagas} />
        <LinhaFluxo rotulo="Comissões" valor={fluxoCaixa.detalhe.comissoes} />
        <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-base">
          <span className="font-semibold text-slate-800">Saldo</span>
          <strong className={`tabular-nums ${ocultos ? 'text-grafite' : fluxoCaixa.saldo.isNegative() ? 'text-loss' : 'text-profit'}`}>
            {moeda(formatBRL(fluxoCaixa.saldo))}
          </strong>
        </div>
        <p className="text-xs text-slate-500">
          Dinheiro que entrou e saiu de verdade neste mês. Aparelho comprado este mês e ainda no estoque deixa o saldo negativo até ser vendido.
        </p>
      </Card>

      <div className="rounded-3xl border border-linha bg-papel p-5">
        <CardLabel>Margem por modelo</CardLabel>
        <p className="-mt-1 mb-1 text-[13px] text-suave">Média por modelo · data da última venda</p>
        <RankedMargemList itens={ranking} />
      </div>

      <LinhaDoTempoMesCard vendas={vendas} aparelhos={aparelhos} contasPagar={contasPagar} contasReceber={contasReceber} />
      </DetalhesDoInicio>

    </div>
  )
}

function LinhaFluxo({ rotulo, valor }: { rotulo: string; valor: Decimal }) {
  const { moeda } = useValoresOcultos()
  if (valor.isZero()) return null
  return (
    <div className="flex items-center justify-between pl-3 text-xs text-slate-500">
      <span>{rotulo}</span>
      <span className="tabular-nums">{moeda(formatBRL(valor))}</span>
    </div>
  )
}

const CHAVE_DETALHES = 'phoneitz.inicio.detalhes'

/** "Mais detalhes do Início": fechado por padrão; o app lembra se o Pedro deixou aberto. */
function DetalhesDoInicio({ children }: { children: ReactNode }) {
  const [aberto, setAberto] = useState(() => {
    try {
      return localStorage.getItem(CHAVE_DETALHES) === '1'
    } catch {
      return false
    }
  })
  return (
    <section aria-label="Mais detalhes do Início" data-inicio-detalhes={aberto ? 'aberto' : 'fechado'}>
      <button
        type="button"
        aria-expanded={aberto}
        onClick={() => {
          const novo = !aberto
          setAberto(novo)
          try {
            localStorage.setItem(CHAVE_DETALHES, novo ? '1' : '0')
          } catch {
            // sem armazenamento: só não lembra
          }
        }}
        className="flex min-h-12 w-full items-center justify-between rounded-2xl border border-linha bg-papel px-4 text-[14.5px] font-medium text-grafite hover:border-linha-forte"
        data-inicio-detalhes-botao
      >
        <span>{aberto ? 'Menos detalhes' : 'Mais detalhes do mês'}</span>
        <span className="hidden text-[12.5px] font-normal text-suave sm:inline">{aberto ? "Fechar" : "Prestação de contas, giro, ranking, caixa, margem"}</span>
      </button>
      {aberto && <div className="mt-5 space-y-5">{children}</div>}
    </section>
  )
}
