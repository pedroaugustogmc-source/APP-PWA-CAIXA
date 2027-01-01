import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import type Decimal from 'decimal.js'
import { Link } from 'react-router-dom'
import { FinanceiroSubNav } from '../components/FinanceiroSubNav'
import { PrevisaoCaixaCard } from '../components/PrevisaoCaixaCard'
import { LimiteMeiCard } from '../components/LimiteMeiCard'
import { DasMei } from '../components/FinanceiroNovo'
import { Modal } from '../components/Modal'
import { Field, inputClass } from '../components/Field'
import { DateInput } from '../components/DateInput'
import { Button } from '../components/Button'
import { ErrorMessage } from '../components/ErrorMessage'
import { LoadingSpinner } from '../components/LoadingSpinner'
import { IconDownload, IconPlus, IconTrash } from '../components/icons'
import { useVendas } from '../hooks/useVendas'
import { useAparelhos } from '../hooks/useAparelhos'
import { useContasPagar } from '../hooks/useContasPagar'
import { useContasReceber } from '../hooks/useContasReceber'
import { useConfiguracoes } from '../hooks/useConfiguracoes'
import { useRetiradas } from '../hooks/useRetiradas'
import { useValoresOcultos } from '../hooks/useValoresOcultos'
import { LucroRealPorIphone } from '../components/gastos/GastosExtras'
import { lucroRealPorVenda } from '../lib/gastosPlano'
import { gastosDoMes, mesDe } from '../lib/gastos'
import { margemDaVenda, periodoMesAtual, vendasNoPeriodo } from '../lib/dashboard'
import type { Configuracoes } from '../types/domain'
import { formatBRL, formatDate, formatDias } from '../lib/format'
import { centavosParaCampo, hojeNoBrasil, lerReais } from '../lib/vitrine'
import {
  LIMITE_POR_APARELHO_PCT,
  caixaAtual,
  caixaNoComecoDoDia,
  diaPrimeiro,
  dinheiroParado,
  salarioSugerido,
  mesVizinho,
  nomeDoMes,
  reservaGarantia,
  resumoDoMes,
  totalFixasPorMes,
  type EntradaFinanceiro,
} from '../lib/resumoFinanceiro'

/** Financeiro › Resumo: caixa, lucro real, divisão do lucro, garantia, estoque parado e retiradas (pedido do Pedro, 24/12/2026). */
export function FinanceiroResumoPage() {
  const hoje = hojeNoBrasil()
  const [mesInicio, setMesInicio] = useState(periodoMesAtual(hoje).inicio)
  const periodo = periodoMesAtual(mesInicio)
  const { moeda } = useValoresOcultos()
  const ehMesAtual = periodo.inicio === periodoMesAtual(hoje).inicio
  const ateHoje = ehMesAtual ? hoje : periodo.fim

  const { vendas, loading: l1 } = useVendas()
  const { aparelhos, loading: l2 } = useAparelhos()
  const { contas: contasPagar, loading: l3, criar: criarContaPagar } = useContasPagar()
  const lucroReal = useMemo(() => {
    const gastos = gastosDoMes(contasPagar, mesDe(periodo.inicio)).reduce((t, g) => t + Number(g.valor), 0)
    return lucroRealPorVenda(
      vendasNoPeriodo(vendas, periodo).map((v) => ({
        id: v.id,
        titulo: [v.itens.map((i) => i.aparelho?.nome || i.acessorio?.nome).filter(Boolean).join(', ') || 'Venda', v.cliente_nome].filter(Boolean).join(' · '),
        data: v.data_venda,
        lucro: margemDaVenda(v).toNumber(),
      })),
      Math.round(gastos * 100) / 100,
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contasPagar, vendas, periodo.inicio])
  const { contas: contasReceber, loading: l4 } = useContasReceber()
  const { config: configBruta, salvar, loading: l5 } = useConfiguracoes(true)
  const config = configBruta as Partial<Configuracoes>
  const { retiradas, criar: criarRetirada, remover: removerRetirada, loading: l6 } = useRetiradas()
  const [ajustando, setAjustando] = useState<null | 'caixa' | 'divisao' | 'garantia'>(null)
  const [novaRetirada, setNovaRetirada] = useState(false)
  const [gerandoPdf, setGerandoPdf] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  // Repasses pagos a donos de aparelhos consignados (0052): saem do caixa, mas não são despesa.
  const [repasses, setRepasses] = useState<{ valor: number; data: string }[]>([])
  useEffect(() => {
    let vivo = true
    void (supabase as unknown as SupabaseClient)
      .from('consignacoes')
      .select('repasse, repassado_em')
      .eq('status', 'repassado')
      .then(({ data }) => {
        if (!vivo || !data) return
        setRepasses((data as { repasse: number | string; repassado_em: string }[]).map((r) => ({ valor: Number(r.repasse), data: r.repassado_em })))
      })
    return () => {
      vivo = false
    }
  }, [])
  const entrada: EntradaFinanceiro = useMemo(
    () => ({ vendas, contasPagar, contasReceber, aparelhos, retiradas, config, repasses }),
    [vendas, contasPagar, contasReceber, aparelhos, retiradas, config, repasses],
  )
  // Lucro médio por venda com aparelho nos últimos 90 dias: base da sugestão da reserva em %.
  const lucroMedioAparelho = useMemo(() => {
    const fim = hoje
    const d = new Date(`${hoje}T12:00:00Z`)
    d.setUTCDate(d.getUTCDate() - 90)
    const lista = vendasNoPeriodo(vendas, { inicio: d.toISOString().slice(0, 10), fim }).filter((v) => v.itens.some((i) => i.aparelho_id))
    if (lista.length === 0) return null
    return Math.round((lista.reduce((t, v) => t + margemDaVenda(v).toNumber(), 0) / lista.length) * 100) / 100
  }, [vendas, hoje])
  const mes = useMemo(() => resumoDoMes(entrada, periodo), [entrada, periodo])
  const caixa = useMemo(() => caixaAtual(entrada, hoje), [entrada, hoje])
  const caixaDia1 = useMemo(() => caixaNoComecoDoDia(entrada, periodo.inicio), [entrada, periodo.inicio])
  const salario = useMemo(() => salarioSugerido(entrada, hoje), [entrada, hoje])
  const garantia = useMemo(() => reservaGarantia(entrada, periodo, hoje), [entrada, periodo, hoje])
  const parado = useMemo(() => dinheiroParado(aparelhos, caixa, hoje), [aparelhos, caixa, hoje])
  const fixasPagar = totalFixasPorMes(contasPagar)
  const fixasReceber = totalFixasPorMes(contasReceber)
  const retiradasMes = retiradas.filter((r) => r.data >= periodo.inicio && r.data <= periodo.fim)

  const carregando = l1 || l2 || l3 || l4 || l5 || l6

  async function baixarPdf() {
    setGerandoPdf(true)
    setErro(null)
    try {
      const { baixarRelatorioFinanceiro } = await import('../lib/relatorioFinanceiroPdf')
      await baixarRelatorioFinanceiro({ entrada, periodo, hoje })
    } catch {
      setErro('Não consegui gerar o PDF agora. Tente de novo.')
    }
    setGerandoPdf(false)
  }

  return (
    <div className="space-y-4 pb-6">
      <FinanceiroSubNav />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-grafite">Resumo</h2>
        <Button variant="primary" size="sm" onClick={() => void baixarPdf()} disabled={gerandoPdf || carregando}>
          <IconDownload className="h-4 w-4" /> {gerandoPdf ? 'Gerando PDF…' : 'Relatório do mês em PDF'}
        </Button>
      </div>

      <div className="flex items-center justify-between rounded-full border border-linha bg-papel p-1">
        <button type="button" onClick={() => setMesInicio(mesVizinho(periodo.inicio, -1))} className="grid size-9 place-items-center rounded-full text-[18px] text-grafite hover:bg-vitrine" aria-label="Mês anterior">
          ‹
        </button>
        <p className="text-[15px] font-medium text-grafite">{nomeDoMes(periodo).charAt(0).toUpperCase() + nomeDoMes(periodo).slice(1)}</p>
        <button
          type="button"
          onClick={() => setMesInicio(mesVizinho(periodo.inicio, 1))}
          disabled={ehMesAtual}
          className="grid size-9 place-items-center rounded-full text-[18px] text-grafite hover:bg-vitrine disabled:opacity-30"
          aria-label="Próximo mês"
        >
          ›
        </button>
      </div>

      {erro && <ErrorMessage message={erro} />}
      {carregando && vendas.length === 0 ? (
        <LoadingSpinner />
      ) : (
        <>
          {/* Caixa */}
          <Secao titulo="Caixa da loja" acao={<BotaoTexto onClick={() => setAjustando('caixa')}>{caixa ? 'Ajustar' : 'Informar'}</BotaoTexto>}>
            {caixa ? (
              <>
                <p className="text-[13px] text-suave">Saldo de hoje</p>
                <p className={`text-[30px] font-semibold tabular-nums leading-tight ${caixa.saldo.isNegative() ? 'text-loss' : 'text-grafite'}`}>{formatBRL(caixa.saldo)}</p>
                <div className="mt-3 flex items-baseline justify-between gap-3 rounded-2xl bg-vitrine px-3.5 py-2.5 text-[13.5px]" data-caixa-dia1>
                  <span className="text-suave">No dia 1º de {nomeDoMes(periodo).split(' ')[0]}</span>
                  <span className="font-medium tabular-nums text-grafite">{caixaDia1 ? formatBRL(caixaDia1) : 'antes do saldo informado'}</span>
                </div>
                <p className="mt-2 text-[12.5px] text-suave">
                  Começou com {formatBRL(caixa.inicial)} em {formatDate(caixa.desde)}. Tem que bater com o extrato da conta da loja.
                </p>
              </>
            ) : (
              <p className="text-[14.5px] text-suave">Informe quanto tinha na conta da loja no dia 1º do mês. A partir daí o saldo é calculado sozinho.</p>
            )}
            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-linha pt-4">
              <Valor rotulo="Entrou no mês" valor={mes.entradas.total} tom="ok" />
              <Valor rotulo="Saiu no mês" valor={mes.saidas.total.plus(mes.retiradas)} tom="alerta" />
            </div>
            <ul className="mt-3 space-y-1.5 text-[13.5px]">
              <Linha rotulo="Vendas (já sem a taxa da maquininha)" valor={mes.entradas.vendas} />
              <Linha rotulo="Recebimentos" valor={mes.entradas.recebimentos} />
              <Linha rotulo="Compra de aparelhos" valor={mes.saidas.compras} negativo />
              <Linha rotulo="Contas pagas" valor={mes.saidas.contasPagas} negativo />
              {!mes.saidas.comissoes.isZero() && <Linha rotulo="Comissões" valor={mes.saidas.comissoes} negativo />}
              {!mes.saidas.repasses.isZero() && <Linha rotulo="Repasses a donos (consignação)" valor={mes.saidas.repasses} negativo />}
              <Linha rotulo="Retiradas pessoais" valor={mes.retiradas} negativo />
              <li className="flex justify-between border-t border-linha pt-1.5 font-medium text-grafite">
                <span>Saldo do mês</span>
                <span className={`tabular-nums ${mes.saldoMes.isNegative() ? 'text-loss' : ''}`}>{formatBRL(mes.saldoMes)}</span>
              </li>
            </ul>
          </Secao>

          {/* Previsão dos próximos 30 dias (sempre a partir de hoje, qualquer que seja o mês escolhido acima) */}
          <PrevisaoCaixaCard entrada={entrada} caixa={caixa} reserva={garantia && garantia.saldo.greaterThan(0) ? garantia.saldo.toNumber() : 0} capital={parado.capital ? parado.capital.toNumber() : null} hoje={hoje} />

          {/* Lucro líquido */}
          <Secao titulo="Lucro líquido real">
            <p className={`text-[30px] font-semibold tabular-nums leading-tight ${mes.lucroLiquido.isNegative() ? 'text-loss' : 'text-profit'}`}>{formatBRL(mes.lucroLiquido)}</p>
            <p className="mt-1 text-[13px] text-suave">
              {mes.qtdVendas} {mes.qtdVendas === 1 ? 'venda' : 'vendas'} · {mes.aparelhosVendidos} {mes.aparelhosVendidos === 1 ? 'aparelho' : 'aparelhos'}
            </p>
            <ul className="mt-3 space-y-1.5 text-[13.5px]">
              <Linha rotulo="Lucro bruto das vendas (já sem custo, taxas e comissão)" valor={mes.lucroVendas} />
              <Linha rotulo="Despesas pagas no mês" valor={mes.despesas} negativo />
            </ul>
            {mes.pctMeta !== null ? (
              <div className="mt-4">
                <div className="flex justify-between text-[13px] text-suave">
                  <span>Meta do mês: {formatBRL(mes.meta)}</span>
                  <span className="font-medium text-grafite">{mes.pctMeta}%</span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-vitrine">
                  <div className="h-full rounded-full bg-grafite" style={{ width: `${Math.max(0, Math.min(100, mes.pctMeta))}%` }} />
                </div>
              </div>
            ) : (
              <p className="mt-3 text-[13px] text-suave">
                Sem meta de lucro. Defina em <Link to="/config" className="font-medium text-grafite underline underline-offset-2">Ajustes</Link>.
              </p>
            )}
            <p className="mt-3 text-[12.5px] text-suave">Retirada pessoal não é despesa: sai do caixa, não do lucro.</p>
          </Secao>

          {/* Lucro real por iPhone (pedido do Pedro, 30/12/2026): fica no Resumo, não em Gastos. */}
          <LucroRealPorIphone linhas={lucroReal} moeda={moeda} />

          {/* Seu salário (pedido do Pedro, 30/12/2026): a plataforma diz quanto ele deve tirar por mês para a loja
              continuar saudável e reinvestindo. Substitui a antiga divisão com bezerros. */}
          <Secao titulo="Seu salário" acao={<BotaoTexto onClick={() => setAjustando('divisao')}>Ajustar</BotaoTexto>}>
            <div data-salario>
              {salario.mesesUsados === 0 ? (
                <p className="text-[14.5px] text-suave" data-salario-sem-historico>
                  Ainda não há um mês fechado com vendas. No começo do mês que vem eu calculo o seu salário pelo lucro de verdade. Até lá, deixe o lucro na loja.
                </p>
              ) : (
                <>
                  <p className="text-[13px] text-suave">Pode tirar por mês</p>
                  <p className="text-[28px] font-semibold leading-tight tabular-nums text-grafite" data-salario-valor>
                    {formatBRL(salario.salario)}
                  </p>
                  <p className="mt-1 text-[13.5px] text-suave">
                    {salario.pct.toLocaleString('pt-BR')}% do lucro líquido médio de {salario.mesesUsados === 1 ? 'o último mês' : `os últimos ${salario.mesesUsados} meses`} ({formatBRL(salario.lucroMedio)}).
                    {salario.salario.greaterThan(0) ? ` Os outros ${formatBRL(salario.reinvestir)} voltam para a loja comprar mais aparelho.` : ''}
                  </p>
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <Parte rotulo="Seu salário" pct={salario.pct} valor={salario.salario} />
                    <Parte rotulo="Reinvestir na loja" pct={100 - salario.pct} valor={salario.reinvestir} />
                  </div>
                </>
              )}
              <div className="mt-4 rounded-2xl bg-vitrine px-4 py-3 text-[13.5px]" data-salario-mes>
                <p className="font-medium text-grafite">Este mês, até hoje</p>
                <p className="mt-0.5 text-suave">
                  Lucro líquido {formatBRL(salario.lucroMes)}
                  {salario.retiradoMes.greaterThan(0) ? ` · você já tirou ${formatBRL(salario.retiradoMes)}` : ''}.{' '}
                  {salario.podeTirarAgora.greaterThan(0) ? (
                    <span className="font-medium text-grafite">Já dá para tirar {formatBRL(salario.podeTirarAgora)}.</span>
                  ) : salario.lucroMes.greaterThan(0) ? (
                    'Já tirou a sua parte deste mês.'
                  ) : (
                    'Ainda sem lucro para tirar.'
                  )}
                </p>
              </div>
              <p className="mt-3 text-[12.5px] leading-relaxed text-suave">
                {salario.definidoPeloPedro && salario.pct !== salario.pctSugerido
                  ? `Você definiu ${salario.pct.toLocaleString('pt-BR')}%. Pela faixa de lucro da loja, eu sugiro ${salario.pctSugerido}%.`
                  : `Sugestão pela faixa de lucro: até R$ 2.000 por mês, 20%; até R$ 5.000, 30%; acima disso, 40%. Com lucro pequeno, quase tudo volta para o estoque crescer.`}{' '}
                Registre o que tirar em "Registrar retirada": sai do caixa, não do lucro.
              </p>
            </div>
          </Secao>

          {/* Limite do MEI (pedido do Pedro, 25/12/2026, noite): faturamento do ano contra o limite permitido */}
          <LimiteMeiCard vendas={vendas} hoje={hoje} meiAbertoEm={config.mei_aberto_em ?? null} salvar={(data) => salvar({ mei_aberto_em: data })} />
          <DasMei meiAbertoEm={config.mei_aberto_em ?? null} contas={contasPagar} criar={criarContaPagar} />

          {/* Reserva de garantia */}
          <Secao titulo="Reserva de garantia" acao={<BotaoTexto onClick={() => setAjustando('garantia')}>{garantia ? 'Ajustar' : 'Ligar'}</BotaoTexto>}>
            {garantia ? (
              <>
                <p className="text-[13px] text-suave">Guardado para devolver ou consertar</p>
                <p className={`text-[26px] font-semibold tabular-nums leading-tight ${garantia.saldo.isNegative() ? 'text-loss' : 'text-grafite'}`}>{formatBRL(garantia.saldo)}</p>
                <ul className="mt-3 space-y-1.5 text-[13.5px]">
                  <Linha rotulo={`Separe pelas vendas de ${nomeDoMes(periodo).split(' ')[0]}`} valor={garantia.separarNoMes} />
                  <Linha
                    rotulo={
                      garantia.pct
                        ? `${garantia.pct.toLocaleString('pt-BR')}% do lucro de ${garantia.aparelhosVendidos} ${garantia.aparelhosVendidos === 1 ? 'aparelho' : 'aparelhos'}`
                        : `${garantia.aparelhosVendidos} ${garantia.aparelhosVendidos === 1 ? 'aparelho' : 'aparelhos'} × ${formatBRL(garantia.porAparelho)}`
                    }
                    valor={garantia.acumulado}
                  />
                  <Linha rotulo='Já usado (contas com categoria "Garantia")' valor={garantia.usado} negativo />
                </ul>
              </>
            ) : (
              <p className="text-[14.5px] text-suave">Separe uma parte do lucro de cada aparelho vendido para cobrir devolução ou conserto na garantia. Sugestão: 10%.</p>
            )}
          </Secao>

          {/* Dinheiro parado */}
          <Secao titulo="Dinheiro parado no estoque">
            <p className="text-[26px] font-semibold tabular-nums leading-tight text-grafite">{formatBRL(parado.total)}</p>
            <p className="mt-1 text-[13px] text-suave">
              {parado.quantidade} {parado.quantidade === 1 ? 'aparelho' : 'aparelhos'} · em média {formatDias(parado.mediaDias)} no estoque
              {parado.capital ? ` · ${parado.capital.greaterThan(0) ? Math.round(parado.total.dividedBy(parado.capital).times(100).toNumber()) : 0}% do capital` : ''}
            </p>
            {parado.acimaDe30.length > 0 && (
              <p className="mt-3 rounded-2xl border border-alerta/30 bg-alerta/5 px-3.5 py-2.5 text-[13.5px] text-alerta">
                {parado.acimaDe30.length === 1 ? '1 aparelho passa' : `${parado.acimaDe30.length} aparelhos passam`} de {LIMITE_POR_APARELHO_PCT}% do capital da loja (sua regra).
              </p>
            )}
            {parado.itens.length > 0 && (
              <ul className="mt-3 divide-y divide-linha" data-parado-lista>
                {/* Todos os aparelhos que seguram dinheiro, do mais antigo para o mais novo (pedido do Pedro, 24/12/2026). */}
                {parado.itens.map((i) => (
                  <li key={i.id} className="flex items-baseline justify-between gap-3 py-2 text-[13.5px]">
                    <span className="min-w-0 truncate text-grafite">{i.nome}</span>
                    <span className="shrink-0 text-suave">
                      {formatDias(i.dias)} · <span className="tabular-nums text-grafite">{formatBRL(i.custo)}</span>
                      {i.pctCapital !== null && <span className={i.pctCapital > LIMITE_POR_APARELHO_PCT ? ' text-alerta' : ''}> · {i.pctCapital}%</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {!caixa && parado.quantidade > 0 && <p className="mt-2 text-[12.5px] text-suave">Informe o caixa para ver a porcentagem de cada aparelho.</p>}
          </Secao>

          {/* Contas fixas */}
          <Secao titulo="Contas fixas por mês">
            <ul className="space-y-1.5 text-[13.5px]">
              <li className="flex justify-between">
                <Link to="/financeiro/pagar" className="text-grafite underline-offset-2 hover:underline">
                  A pagar · {fixasPagar.quantidade} {fixasPagar.quantidade === 1 ? 'fixa' : 'fixas'}
                </Link>
                <span className="tabular-nums text-loss">{formatBRL(fixasPagar.total)}</span>
              </li>
              <li className="flex justify-between">
                <Link to="/financeiro/receber" className="text-grafite underline-offset-2 hover:underline">
                  A receber · {fixasReceber.quantidade} {fixasReceber.quantidade === 1 ? 'fixa' : 'fixas'}
                </Link>
                <span className="tabular-nums text-profit">{formatBRL(fixasReceber.total)}</span>
              </li>
            </ul>
          </Secao>

          {/* Retiradas */}
          <Secao titulo="Retiradas pessoais" acao={<BotaoTexto onClick={() => setNovaRetirada(true)}><IconPlus className="h-3.5 w-3.5" /> Registrar</BotaoTexto>}>
            <p className="text-[13px] text-suave">O que você tirou da loja para você em {nomeDoMes(periodo)}: <span className="font-medium tabular-nums text-grafite">{formatBRL(mes.retiradas)}</span></p>
            {retiradasMes.length === 0 ? (
              <p className="mt-2 text-[14px] text-suave">Nenhuma retirada neste mês.</p>
            ) : (
              <ul className="mt-2 divide-y divide-linha">
                {retiradasMes.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 py-2 text-[13.5px]">
                    <span className="min-w-0 truncate text-grafite">
                      {formatDate(r.data)}
                      {r.descricao ? ` · ${r.descricao}` : ''}
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="tabular-nums text-grafite">{formatBRL(r.valor)}</span>
                      <button
                        type="button"
                        aria-label="Excluir retirada"
                        onClick={async () => {
                          if (!confirm('Excluir esta retirada?')) return
                          const { error } = await removerRetirada(r.id)
                          if (error) setErro(error)
                        }}
                        className="rounded-full p-1.5 text-slate-500 hover:bg-loss/10 hover:text-loss"
                      >
                        <IconTrash className="h-4 w-4" />
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Secao>
          <p className="px-1 text-[12.5px] text-suave">Até {formatDate(ateHoje)}. Tudo se atualiza sozinho quando você vende, paga ou recebe.</p>
        </>
      )}

      {ajustando === 'caixa' && (
        <ModalCaixa
          inicial={config.caixa_inicial ?? null}
          data={config.caixa_inicial_data ?? hoje}
          onClose={() => setAjustando(null)}
          onSalvar={(caixa_inicial, caixa_inicial_data) => salvar({ caixa_inicial, caixa_inicial_data })}
        />
      )}
      {ajustando === 'divisao' && (
        <ModalDivisao
          p={config.divisao_pessoal_pct ?? null}
          sugerido={salario.pctSugerido}
          onClose={() => setAjustando(null)}
          onSalvar={(pessoal) =>
            salvar(pessoal === null ? { divisao_reinvestir_pct: null, divisao_bezerros_pct: null, divisao_pessoal_pct: null } : { divisao_reinvestir_pct: 100 - pessoal, divisao_bezerros_pct: 0, divisao_pessoal_pct: pessoal })
          }
        />
      )}
      {ajustando === 'garantia' && (
        <ModalGarantia
          pct={config.reserva_garantia_pct ?? null}
          valorAntigo={config.reserva_garantia_por_aparelho ?? null}
          lucroMedio={lucroMedioAparelho}
          desde={config.reserva_garantia_desde ?? hoje}
          onClose={() => setAjustando(null)}
          onSalvar={(reserva_garantia_pct, reserva_garantia_desde) => salvar({ reserva_garantia_pct, reserva_garantia_por_aparelho: null, reserva_garantia_desde })}
        />
      )}
      {novaRetirada && <ModalRetirada hoje={hoje} onClose={() => setNovaRetirada(false)} onSalvar={criarRetirada} />}
    </div>
  )
}

function Secao({ titulo, acao, children }: { titulo: string; acao?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-3xl border border-linha bg-papel p-5" aria-label={titulo}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="text-[16px] font-medium text-grafite">{titulo}</h3>
        {acao}
      </div>
      {children}
    </section>
  )
}

function BotaoTexto({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex h-9 items-center gap-1 rounded-full border border-linha-forte bg-papel px-3.5 text-[13.5px] font-medium text-grafite hover:border-grafite">
      {children}
    </button>
  )
}

function Valor({ rotulo, valor, tom }: { rotulo: string; valor: Decimal; tom: 'ok' | 'alerta' }) {
  return (
    <div>
      <p className="text-[12.5px] text-suave">{rotulo}</p>
      <p className={`text-[18px] font-semibold tabular-nums ${tom === 'ok' ? 'text-profit' : 'text-loss'}`}>{formatBRL(valor)}</p>
    </div>
  )
}

function Linha({ rotulo, valor, negativo }: { rotulo: string; valor: Decimal; negativo?: boolean }) {
  return (
    <li className="flex justify-between gap-3 text-suave">
      <span className="min-w-0">{rotulo}</span>
      <span className="shrink-0 tabular-nums text-grafite">
        {negativo && !valor.isZero() ? '− ' : ''}
        {formatBRL(valor)}
      </span>
    </li>
  )
}

function Parte({ rotulo, pct, valor }: { rotulo: string; pct: number; valor: Decimal }) {
  return (
    <div className="rounded-2xl border border-linha bg-creme px-3 py-3">
      <p className="text-[12px] leading-tight text-suave">{rotulo}</p>
      <p className="mt-1 text-[15.5px] font-semibold tabular-nums text-grafite">{formatBRL(valor)}</p>
      <p className="text-[12px] text-suave">{pct.toLocaleString('pt-BR')}%</p>
    </div>
  )
}

function useEnviar() {
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  async function enviar(fn: () => Promise<{ error: string | null }>, fechar: () => void) {
    setEnviando(true)
    setErro(null)
    const { error } = await fn()
    setEnviando(false)
    if (error) setErro(error)
    else fechar()
  }
  return { erro, setErro, enviando, enviar }
}

function ModalCaixa({ inicial, data, onClose, onSalvar }: { inicial: number | null; data: string; onClose: () => void; onSalvar: (v: number, d: string) => Promise<{ error: string | null }> }) {
  const [valor, setValor] = useState(inicial !== null ? centavosParaCampo(Math.round(inicial * 100)) : '')
  // O saldo é sempre o do dia 1º do mês (pedido do Pedro, 24/12/2026): escolhe só o mês.
  const mesAtual = diaPrimeiro(hojeNoBrasil())
  const meses = Array.from({ length: 13 }, (_, i) => mesVizinho(mesAtual, -i))
  const [mes, setMes] = useState(() => {
    const d = diaPrimeiro(data)
    return meses.includes(d) ? d : mesAtual
  })
  const { erro, setErro, enviando, enviar } = useEnviar()
  const nomeMes = nomeDoMes({ inicio: mes, fim: mes })
  function submit(e: FormEvent) {
    e.preventDefault()
    const c = lerReais(valor)
    if (c === null) return setErro('Digite o valor, por exemplo 15.000.')
    void enviar(() => onSalvar(c / 100, mes), onClose)
  }
  return (
    <Modal title="Caixa da loja" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <p className="text-[14px] text-suave">Quanto tinha na conta da loja no começo do dia 1º? Use o saldo do extrato desse dia.</p>
        <Field label="Mês">
          <select value={mes} onChange={(e) => setMes(e.target.value)} className={inputClass} aria-label="Mês do saldo">
            {meses.map((m) => {
              const n = nomeDoMes({ inicio: m, fim: m })
              return (
                <option key={m} value={m}>
                  1º de {n}
                </option>
              )
            })}
          </select>
        </Field>
        <Field label={`Saldo no dia 1º de ${nomeMes} (R$)`}>
          <input inputMode="decimal" autoFocus value={valor} onChange={(e) => setValor(e.target.value)} placeholder="15.000" className={inputClass} />
        </Field>
        {erro && <ErrorMessage message={erro} />}
        <Button type="submit" variant="primary" fullWidth disabled={enviando}>{enviando ? 'Salvando…' : 'Salvar'}</Button>
      </form>
    </Modal>
  )
}

function ModalDivisao({ p, sugerido, onClose, onSalvar }: { p: number | null; sugerido: number; onClose: () => void; onSalvar: (pessoal: number | null) => Promise<{ error: string | null }> }) {
  const [vp, setVp] = useState(p !== null ? String(p).replace('.', ',') : String(sugerido))
  const { erro, setErro, enviando, enviar } = useEnviar()
  const n = Number(vp.replace(',', '.'))
  const valido = vp.trim() !== '' && Number.isFinite(n) && n >= 0 && n <= 100
  function submit(e: FormEvent) {
    e.preventDefault()
    if (!valido) return setErro('Use uma porcentagem de 0 a 100.')
    void enviar(() => onSalvar(Math.round(n * 100) / 100), onClose)
  }
  return (
    <Modal title="Seu salário" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <p className="text-[14px] text-suave">Quanto do lucro líquido de cada mês vira o seu salário. O resto volta para a loja.</p>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Sugestões">
          {[20, 30, 40].map((x) => (
            <button
              key={x}
              type="button"
              role="radio"
              aria-checked={n === x}
              onClick={() => setVp(String(x))}
              className={`h-10 rounded-full border px-4 text-[14px] font-medium tabular-nums ${n === x ? 'border-grafite bg-grafite text-creme' : 'border-linha-forte bg-papel text-grafite'}`}
              data-salario-pct={x}
            >
              {x}%{x === sugerido ? ' · sugerido' : ''}
            </button>
          ))}
        </div>
        <label className="flex h-12 items-center gap-2 rounded-2xl border border-linha-forte bg-papel px-4 focus-within:border-grafite">
          <span className="text-[14px] text-suave">Outra</span>
          <input inputMode="decimal" value={vp} onChange={(e) => setVp(e.target.value)} style={{ outline: 'none' }} className="min-w-0 flex-1 bg-transparent text-right text-[16px] font-medium tabular-nums text-grafite" aria-label="Porcentagem do salário" data-salario-campo />
          <span className="text-[15px] font-medium text-grafite">%</span>
        </label>
        {valido && <p className="text-[13px] text-suave">Reinvestir na loja: {(100 - n).toLocaleString('pt-BR')}%.</p>}
        {erro && <ErrorMessage message={erro} />}
        <Button type="submit" variant="primary" fullWidth disabled={enviando}>{enviando ? 'Salvando…' : 'Salvar'}</Button>
        {p !== null && (
          <button type="button" onClick={() => void enviar(() => onSalvar(null), onClose)} className="w-full text-center text-[13.5px] font-medium text-suave underline underline-offset-2">
            Voltar para a sugestão automática
          </button>
        )}
      </form>
    </Modal>
  )
}

function ModalGarantia({
  pct,
  valorAntigo,
  lucroMedio,
  desde,
  onClose,
  onSalvar,
}: {
  pct: number | null
  valorAntigo: number | null
  lucroMedio: number | null
  desde: string
  onClose: () => void
  onSalvar: (pct: number | null, d: string) => Promise<{ error: string | null }>
}) {
  // Reserva em % do lucro (pedido do Pedro, 30/12/2026). Sugestão: 10%: cobre o conserto mais comum (bateria,
  // tela de entrada) a cada poucas vendas sem pesar no lucro; ajuste pelo que a garantia gastar de verdade.
  const [p, setP] = useState(pct !== null ? String(pct).replace('.', ',') : '10')
  const [d, setD] = useState(desde)
  const { erro, setErro, enviando, enviar } = useEnviar()
  const numero = Number(p.replace(',', '.'))
  const valido = p.trim() !== '' && Number.isFinite(numero) && numero > 0 && numero <= 50
  function submit(e: FormEvent) {
    e.preventDefault()
    if (!p.trim()) return void enviar(() => onSalvar(null, d), onClose)
    if (!valido) return setErro('Use uma porcentagem de 1 a 50.')
    void enviar(() => onSalvar(Math.round(numero * 100) / 100, d), onClose)
  }
  return (
    <Modal title="Reserva de garantia" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <p className="text-[14px] text-suave">Quanto do lucro de cada aparelho vendido fica guardado para devolução ou conserto. Gasto de garantia lançado em Gastos sai dessa reserva.</p>
        <div>
          <span className="mb-1.5 block text-[14px] font-medium text-grafite">Porcentagem sobre o lucro</span>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Sugestões">
            {[5, 10, 15].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={numero === n}
                onClick={() => setP(String(n))}
                className={`h-10 rounded-full border px-4 text-[14px] font-medium tabular-nums transition-colors ${numero === n ? 'border-grafite bg-grafite text-creme' : 'border-linha-forte bg-papel text-grafite'}`}
                data-garantia-pct={n}
              >
                {n}%{n === 10 ? ' · sugerido' : ''}
              </button>
            ))}
          </div>
          <label className="mt-3 flex h-12 items-center gap-2 rounded-2xl border border-linha-forte bg-papel px-4 focus-within:border-grafite">
            <span className="text-[14px] text-suave">Outra</span>
            <input inputMode="decimal" value={p} onChange={(e) => setP(e.target.value)} style={{ outline: 'none' }} className="min-w-0 flex-1 bg-transparent text-right text-[16px] font-medium tabular-nums text-grafite" aria-label="Porcentagem" data-garantia-campo />
            <span className="text-[15px] font-medium text-grafite">%</span>
          </label>
          {valido && lucroMedio !== null && lucroMedio > 0 && (
            <p className="mt-2 text-[13px] text-suave" data-garantia-exemplo>
              Com o seu lucro médio de {formatBRL(lucroMedio)} por aparelho, ficam guardados uns {formatBRL(Math.round(lucroMedio * numero) / 100)} por venda.
            </p>
          )}
          {valorAntigo !== null && pct === null && <p className="mt-2 text-[12.5px] text-suave">Hoje está em valor fixo ({formatBRL(valorAntigo)} por aparelho). Ao salvar, passa a ser em %.</p>}
        </div>
        <Field label="Contar a partir de">
          <DateInput required value={d} onChange={(e) => setD(e.target.value)} />
        </Field>
        {erro && <ErrorMessage message={erro} />}
        <Button type="submit" variant="primary" fullWidth disabled={enviando}>{enviando ? 'Salvando…' : 'Salvar'}</Button>
        {pct !== null && (
          <button type="button" onClick={() => void enviar(() => onSalvar(null, d), onClose)} className="w-full text-center text-[13.5px] font-medium text-loss">
            Desligar a reserva
          </button>
        )}
      </form>
    </Modal>
  )
}

function ModalRetirada({ hoje, onClose, onSalvar }: { hoje: string; onClose: () => void; onSalvar: (i: { valor: number; data: string; descricao: string | null }) => Promise<{ error: string | null }> }) {
  const [v, setV] = useState('')
  const [d, setD] = useState(hoje)
  const [desc, setDesc] = useState('')
  const { erro, setErro, enviando, enviar } = useEnviar()
  function submit(e: FormEvent) {
    e.preventDefault()
    const c = lerReais(v)
    if (c === null || c <= 0) return setErro('Digite o valor da retirada.')
    void enviar(() => onSalvar({ valor: c / 100, data: d, descricao: desc.trim() || null }), onClose)
  }
  return (
    <Modal title="Registrar retirada" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <p className="text-[14px] text-suave">Dinheiro que você tirou da loja para você. Sai do caixa, não do lucro.</p>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Valor (R$)"><input inputMode="decimal" autoFocus value={v} onChange={(e) => setV(e.target.value)} placeholder="500" className={inputClass} /></Field>
          <Field label="Dia"><DateInput required value={d} onChange={(e) => setD(e.target.value)} /></Field>
        </div>
        <Field label="Para quê (opcional)"><input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Ex.: pró-labore" className={inputClass} /></Field>
        {erro && <ErrorMessage message={erro} />}
        <Button type="submit" variant="primary" fullWidth disabled={enviando}>{enviando ? 'Salvando…' : 'Registrar retirada'}</Button>
      </form>
    </Modal>
  )
}
