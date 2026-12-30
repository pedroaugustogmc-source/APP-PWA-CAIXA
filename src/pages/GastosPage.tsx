import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import { FinanceiroSubNav } from '../components/FinanceiroSubNav'
import { LancarGastoModal } from '../components/gastos/LancarGastoModal'
import { MesSaudavelCard } from '../components/gastos/MesSaudavelCard'
import { mesSaudavel } from '../lib/mesSaudavel'
import { Modal } from '../components/Modal'
import { BotaoOlho } from '../components/dashboard/BotaoOlho'
import { LoadingSpinner } from '../components/LoadingSpinner'
import { ErrorMessage } from '../components/ErrorMessage'
import { inputClass } from '../components/Field'
import { IconPlus } from '../components/icons'
import { useAbrirPeloEstado } from '../hooks/useAbrirPeloEstado'
import { useValoresOcultos } from '../hooks/useValoresOcultos'
import { hojeNaLoja } from '../lib/avisosPlataforma'
import { lerLojaAtual } from '../lib/vitrineApi'
import { esquecerDadosJarvis } from '../lib/jarvisDados'
import { formatBRL, formatDate } from '../lib/format'
import { normalizar } from '../lib/buscaUniversal'
import { somarDias } from '../lib/previsaoCaixa'
import { CATEGORIAS_GASTO, categoriaDoGasto, chaveMes, gastosDoMes, mesAnterior, mesDe, mesmoMes, mesSeguinte, nomeMes, resumoGastos, rotuloForma, type CategoriaGasto, type LinhaCategoria, type MesRef } from '../lib/gastos'
import { anexarComprovante, cancelarGasto, cancelarParcelasRestantes, editarGasto, lancarGastoPlanejado, lerGastos, linkComprovante, marcarFixoRevisado, nomesUsados, pagarCobranca, pararFixo, salvarCartaoLoja, salvarOrcamento, salvarOrcamentos, type DadosGastos } from '../lib/gastosApi'
import { anuncioPorVenda, faltaDoParcelado, fixosParaRevisar, gastosQueDispararam, lucroRealPorVenda, ondeMaisGasta, orcamentoSugerido, proximasCobrancas, semComprovante, ultimos12Meses, type CartaoLoja } from '../lib/gastosPlano'
import { CartaoEFechamento, GastosDisparados, Grafico12Meses, LucroRealPorIphone, OndeMaisGasta, ProximasCobrancas, RevisaoDosFixos } from '../components/gastos/GastosExtras'
import { margemDaVenda } from '../lib/dashboard'
import type { ContaPagar } from '../types/domain'

// Financeiro › Gastos (pedido do Pedro, 26/12/2026; aprovou todas as sugestões). Só o dono vê.
// O gasto é uma conta a pagar já paga: lançar aqui aparece em "A pagar" como paga, e conta paga em
// "A pagar" aparece aqui. O total do mês é o mesmo das despesas do Resumo.

const TOM_NIVEL: Record<LinhaCategoria['nivel'], string> = { sem: 'bg-grafite/70', ok: 'bg-profit', perto: 'bg-stale', passou: 'bg-loss' }

export function GastosPage() {
  const hoje = hojeNaLoja()
  const atual = mesDe(hoje)
  const { moeda } = useValoresOcultos()
  const [mes, setMes] = useState<MesRef>(atual)
  const [dados, setDados] = useState<DadosGastos | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [loja, setLoja] = useState<{ lojaId: string | null; dono: boolean } | null>(null)
  const [lancando, setLancando] = useState(false)
  const [editando, setEditando] = useState<ContaPagar | null>(null)
  const [filtro, setFiltro] = useState<CategoriaGasto | 'todas' | 'sem-comprovante'>('todas')
  const [gerandoPdf, setGerandoPdf] = useState(false)
  const [aba, setAba] = useState<'mes' | 'lancamentos' | 'planejar'>('mes')
  const [busca, setBusca] = useState('')
  const [aberto, setAberto] = useState<string | null>(null)
  const [mensagem, setMensagem] = useState<string | null>(null)
  const [erroAcao, setErroAcao] = useState<string | null>(null)
  const [comprovanteUrl, setComprovanteUrl] = useState<string | null>(null)
  const [params, setParams] = useSearchParams()
  const anexo = useRef<HTMLInputElement>(null)
  const anexoPara = useRef<string | null>(null)

  const carregar = useCallback(async () => {
    const r = await lerGastos()
    if (r.error) setErro(r.error)
    else {
      setErro(null)
      setDados(r.dados)
    }
  }, [])

  useEffect(() => {
    let vivo = true
    void lerLojaAtual().then((l) => vivo && setLoja({ lojaId: l.lojaId, dono: l.dono }))
    void carregar()
    return () => {
      vivo = false
    }
  }, [carregar])

  // "?lancar=1" (JARVIS, Início): abre o lançamento direto.
  useEffect(() => {
    if (params.get('lancar') === '1') {
      setLancando(true)
      params.delete('lancar')
      setParams(params, { replace: true })
    }
  }, [params, setParams])

  // Busca universal: abre o gasto escolhido.
  useAbrirPeloEstado('editar', (id) => {
    const c = dados?.contas.find((x) => x.id === id)
    if (c) {
      setMes(mesDe(c.data_pagamento ?? c.data_vencimento))
      setAberto(id)
    }
  })

  const resumo = useMemo(() => (dados ? resumoGastos(dados.contas, mes, dados.orcamentos, dados.vendasPorMes[chaveMes(mes)] ?? 0) : null), [dados, mes])
  const saudavel = useMemo(() => (dados ? mesSaudavel(dados.entrada, mes, hoje, dados.lucroMinimo) : null), [dados, mes, hoje])
  const doMes = useMemo(() => (dados ? gastosDoMes(dados.contas, mes) : []), [dados, mes])
  const visiveis = useMemo(() => {
    const t = normalizar(busca)
    return doMes.filter((g) => (filtro === 'todas' || (filtro === 'sem-comprovante' ? !g.comprovante_path : categoriaDoGasto(g) === filtro)) && (!t || normalizar(`${g.descricao} ${categoriaDoGasto(g)} ${g.observacoes ?? ''} ${rotuloForma(g.forma_pagamento) ?? ''} ${g.valor}`).includes(t)))
  }, [doMes, filtro, busca])
  const porDia = useMemo(() => {
    const grupos: { dia: string; itens: ContaPagar[] }[] = []
    for (const g of visiveis) {
      const d = g.data_pagamento!
      const ultimo = grupos[grupos.length - 1]
      if (ultimo && ultimo.dia === d) ultimo.itens.push(g)
      else grupos.push({ dia: d, itens: [g] })
    }
    return grupos
  }, [visiveis])

  const cartao: CartaoLoja | null = useMemo(() => {
    const f = dados?.entrada.config.cartao_fecha_dia
    const v = dados?.entrada.config.cartao_vence_dia
    return f && v ? { fecha: f, vence: v } : null
  }, [dados])
  const extras = useMemo(() => {
    if (!dados || !resumo) return null
    const vendasMes = dados.entrada.vendas.filter((v) => noMesIso(v.data_venda, mes))
    return {
      proximas: proximasCobrancas(dados.contas, hoje),
      disparos: gastosQueDispararam(dados.contas, mes),
      revisao: fixosParaRevisar(dados.contas, hoje),
      sugerido: orcamentoSugerido(dados.contas, mes),
      onde: ondeMaisGasta(dados.contas, mes),
      barras: ultimos12Meses(dados.contas, atual),
      semComp: semComprovante(dados.contas, mes),
      anuncio: anuncioPorVenda(dados.contas, mes, resumo.vendas),
      lucroReal: lucroRealPorVenda(
        vendasMes.map((v) => ({
          id: v.id,
          titulo: [v.itens.map((i) => i.aparelho?.nome || i.acessorio?.nome).filter(Boolean).join(', ') || 'Venda', v.cliente_nome].filter(Boolean).join(' · '),
          data: v.data_venda,
          lucro: margemDaVenda(v).toNumber(),
        })),
        resumo.total,
      ),
      vendasGarantia: [...dados.entrada.vendas]
        .sort((a, b) => b.data_venda.localeCompare(a.data_venda))
        .slice(0, 60)
        .map((v) => ({ id: v.id, titulo: `${formatDate(v.data_venda)} · ${v.itens.map((i) => i.aparelho?.nome || i.acessorio?.nome).filter(Boolean).join(', ') || 'Venda'}${v.cliente_nome ? ` · ${v.cliente_nome}` : ''}` })),
      nomes: nomesUsados(dados.contas),
    }
  }, [dados, resumo, mes, hoje, atual])

  if (loja && !loja.dono) return <Navigate to="/financeiro/resumo" replace />

  async function depoisDeGravar(texto: string) {
    esquecerDadosJarvis()
    await carregar()
    setMensagem(texto)
  }

  async function acao(fazer: () => Promise<{ error: string | null }>, texto: string) {
    setErroAcao(null)
    setMensagem(null)
    const r = await fazer()
    if (r.error) setErroAcao(r.error)
    else await depoisDeGravar(texto)
  }

  async function verComprovante(caminho: string) {
    setErroAcao(null)
    const url = await linkComprovante(caminho)
    if (url) setComprovanteUrl(url)
    else setErroAcao('Não consegui abrir o comprovante agora. Tente de novo.')
  }

  const anterior = mesAnterior(mes)
  const ehMesAtual = mesmoMes(mes, atual)
  const alertas = resumo?.categorias.filter((l) => l.nivel === 'passou' || l.nivel === 'perto') ?? []
  const categoriasDoMes = CATEGORIAS_GASTO.filter((c) => doMes.some((g) => categoriaDoGasto(g) === c))
  const maiorTotal = Math.max(1, ...(resumo?.categorias.map((l) => Math.max(l.total, l.orcamento ?? 0)) ?? [1]))

  return (
    <div data-gastos>
      <FinanceiroSubNav />
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-grafite">Gastos</h2>
        <div className="flex items-center gap-2">
          <BotaoOlho />
          <button type="button" onClick={() => setLancando(true)} className="inline-flex h-11 items-center gap-1.5 rounded-full bg-grafite px-4 text-[14.5px] font-medium text-creme shadow-[0_6px_16px_-8px_rgba(44,45,43,0.6)]" data-gastos-lancar>
            <IconPlus className="h-4 w-4" /> Lançar gasto
          </button>
        </div>
      </div>

      {/* Mês */}
      <div className="mb-4 flex items-center justify-between rounded-full border border-linha bg-papel p-1" aria-label="Mês">
        <button type="button" onClick={() => setMes(anterior)} className="grid h-10 w-10 place-items-center rounded-full text-[18px] text-grafite hover:bg-creme" aria-label={`Ver ${nomeMes(anterior)}`} data-gastos-mes-anterior>
          ‹
        </button>
        <span className="text-[15px] font-medium text-grafite" data-gastos-mes>
          {nomeMes(mes).charAt(0).toUpperCase() + nomeMes(mes).slice(1)}
        </span>
        <button type="button" onClick={() => setMes(mesSeguinte(mes))} disabled={ehMesAtual} className="grid h-10 w-10 place-items-center rounded-full text-[18px] text-grafite hover:bg-creme disabled:opacity-30" aria-label={`Ver ${nomeMes(mesSeguinte(mes))}`} data-gastos-mes-seguinte>
          ›
        </button>
      </div>

      {erro && <ErrorMessage message={erro} />}
      {!dados && !erro && <LoadingSpinner />}

      {mensagem && (
        <p className="mb-3 rounded-2xl border border-profit/25 bg-profit/10 px-4 py-3 text-[14px] text-grafite" role="status" data-gastos-mensagem>
          {mensagem}
        </p>
      )}
      {erroAcao && <ErrorMessage message={erroAcao} />}

      {resumo && (
        <div className="space-y-4">
          {/* Três abas (pedido do Pedro, 30/12/2026: "plataforma muito poluída"): o mês, os lançamentos e o planejamento. */}
          <div className="grid grid-cols-3 gap-1 rounded-full border border-linha-forte bg-papel p-1" role="tablist" aria-label="Partes dos gastos">
            {(
              [
                { id: 'mes', rotulo: 'Mês' },
                { id: 'lancamentos', rotulo: 'Lançamentos' },
                { id: 'planejar', rotulo: 'Planejar' },
              ] as const
            ).map((a) => (
              <button
                key={a.id}
                type="button"
                role="tab"
                aria-selected={aba === a.id}
                onClick={() => setAba(a.id)}
                className={`relative h-10 rounded-full text-[13.5px] font-medium transition-colors ${aba === a.id ? 'bg-grafite text-creme' : 'text-grafite [@media(hover:hover)]:hover:bg-vitrine'}`}
                data-gastos-aba={a.id}
              >
                {a.rotulo}
                {a.id === 'planejar' && extras && ehMesAtual && (extras.proximas.some((c) => c.data_vencimento <= hoje) || extras.revisao.length > 0) && (
                  <span className="absolute top-1.5 right-3 h-2 w-2 rounded-full bg-terracota" aria-label="tem coisa para ver" />
                )}
              </button>
            ))}
          </div>

          {aba === 'mes' && (<>
          {/* Quanto o mês precisa para fechar saudável (pedido do Pedro, 30/12/2026) */}
          {saudavel && <MesSaudavelCard s={saudavel} moeda={moeda} />}

          {/* Total do mês */}
          <section className="rounded-3xl border border-linha bg-papel p-5" aria-label="Total do mês" data-gastos-resumo>
            <p className="text-[13px] text-suave">Gastos de {nomeMes(mes, false)}</p>
            <p className="text-[32px] font-semibold leading-tight tabular-nums text-grafite" data-gastos-total>
              {moeda(formatBRL(resumo.total))}
            </p>
            <Comparacao resumo={resumo} anterior={nomeMes(anterior, false)} moeda={moeda} />
            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-linha pt-4">
              <div>
                <p className="text-[12.5px] text-suave">Lançamentos</p>
                <p className="text-[18px] font-semibold tabular-nums text-grafite">{resumo.quantidade}</p>
              </div>
              <div data-gastos-custo-venda>
                <p className="text-[12.5px] text-suave">Custo por venda</p>
                <p className="text-[18px] font-semibold tabular-nums text-grafite">{resumo.custoPorVenda !== null ? moeda(formatBRL(resumo.custoPorVenda)) : '—'}</p>
                <p className="text-[12px] text-suave">
                  {resumo.custoPorVenda !== null
                    ? `${moeda(formatBRL(resumo.total))} ÷ ${resumo.vendas} ${resumo.vendas === 1 ? 'venda' : 'vendas'}`
                    : 'Sem venda no mês ainda'}
                </p>
              </div>
            </div>
            {(extras?.anuncio !== null && extras?.anuncio !== undefined) || (extras && extras.semComp.length > 0) ? (
              <div className="mt-3 flex flex-wrap gap-2 border-t border-linha pt-3 text-[12.5px]">
                {extras?.anuncio != null && (
                  <span className="rounded-full bg-vitrine px-3 py-1.5 text-grafite" data-gastos-anuncio-venda>
                    Anúncio por venda: <span className="font-semibold tabular-nums">{moeda(formatBRL(extras.anuncio))}</span>
                  </span>
                )}
                {extras && extras.semComp.length > 0 && (
                  <button type="button" onClick={() => {
                      setFiltro('sem-comprovante')
                      setAba('lancamentos')
                    }} className="rounded-full bg-stale/10 px-3 py-1.5 font-medium text-grafite hover:bg-stale/20" data-gastos-sem-comprovante>
                    {extras.semComp.length} sem comprovante
                  </button>
                )}
              </div>
            ) : null}
          </section>

          {extras && <GastosDisparados itens={extras.disparos} moeda={moeda} />}

          {/* Orçamento estourando */}
          {alertas.length > 0 && (
            <ul className="space-y-2" data-gastos-alertas>
              {alertas.map((l) => (
                <li key={l.categoria} className={`rounded-2xl border px-4 py-3 text-[14px] ${l.nivel === 'passou' ? 'border-loss/30 bg-loss/10' : 'border-stale/30 bg-stale/10'}`}>
                  <span className="font-medium text-grafite">{l.categoria}</span>{' '}
                  <span className="text-suave">
                    {l.nivel === 'passou'
                      ? `passou do orçamento: ${moeda(formatBRL(l.total))} de ${moeda(formatBRL(l.orcamento ?? 0))}.`
                      : `já usou ${Math.round((l.uso ?? 0) * 100)}% do orçamento (${moeda(formatBRL(l.total))} de ${moeda(formatBRL(l.orcamento ?? 0))}).`}
                  </span>
                </li>
              ))}
            </ul>
          )}

          </>)}

          {aba === 'planejar' && (<>
          {extras && ehMesAtual && extras.proximas.length === 0 && extras.revisao.length === 0 && (
            <p className="rounded-3xl border border-linha bg-papel px-5 py-4 text-[14px] text-suave" data-gastos-planejar-vazio>
              Nenhuma cobrança nos próximos 45 dias. Parcelado, gasto de todo mês ou gasto agendado aparece aqui.
            </p>
          )}
          {extras && !ehMesAtual && <p className="rounded-3xl border border-linha bg-papel px-5 py-4 text-[14px] text-suave">As próximas cobranças aparecem no mês atual.</p>}
          {extras && ehMesAtual && extras.proximas.length > 0 && (
            <ProximasCobrancas
              contas={extras.proximas}
              hoje={hoje}
              moeda={moeda}
              onPagar={(c) => {
                const resto = c.parcela_grupo ? faltaDoParcelado(dados!.contas, c.parcela_grupo) : null
                void acao(() => pagarCobranca(c.id, hoje), `Pago: ${c.descricao}, ${formatBRL(c.valor)}. Entrou nos gastos de hoje.${resto && resto.parcelas > 1 ? ` Faltam ${resto.parcelas - 1} parcelas.` : ''}`)
              }}
            />
          )}

          {extras && ehMesAtual && (
            <RevisaoDosFixos
              itens={extras.revisao}
              moeda={moeda}
              onAindaUso={(f) => void acao(() => marcarFixoRevisado(f.serieId, hoje), `${f.descricao} continua. Pergunto de novo daqui a 3 meses.`)}
              onParar={(f) => {
                if (!confirm(`Parar de repetir "${f.descricao}" (${formatBRL(f.valor)} por mês)? A conta deste mês que ainda não foi paga é cancelada; o que já foi pago continua nos gastos.`)) return
                void acao(() => pararFixo(f.serieId), `${f.descricao} não repete mais. Economia de ${formatBRL(f.valor)} por mês.`)
              }}
            />
          )}

          </>)}

          {aba === 'mes' && (<>
          {/* Por categoria */}
          <SecaoSimples titulo="Por categoria">
            {resumo.categorias.length === 0 ? (
              <p className="text-[14px] text-suave">Nenhum gasto em {nomeMes(mes, false)}.</p>
            ) : (
              <ul className="space-y-3.5" data-gastos-categorias>
                {resumo.categorias.map((l) => (
                  <LinhaDaCategoria key={l.categoria} linha={l} maior={maiorTotal} moeda={moeda} lojaId={loja?.lojaId ?? null} aoMudar={(t) => void depoisDeGravar(t)} aoErrar={setErroAcao} />
                ))}
              </ul>
            )}
            <NovoOrcamento usadas={resumo.categorias.map((l) => l.categoria)} lojaId={loja?.lojaId ?? null} aoMudar={(t) => void depoisDeGravar(t)} aoErrar={setErroAcao} />
            {extras && Object.keys(extras.sugerido).length > 0 && loja?.lojaId && (
              <div className="mt-3 rounded-2xl bg-vitrine px-4 py-3" data-gastos-sugerido>
                <p className="text-[13.5px] font-medium text-grafite">Orçamento sugerido</p>
                <p className="mt-0.5 text-[12.5px] text-suave">
                  Pela média dos últimos 3 meses:{' '}
                  {Object.entries(extras.sugerido)
                    .map(([c, v]) => `${c} ${formatBRL(v!)}`)
                    .join(' · ')}
                  .
                </p>
                <button
                  type="button"
                  onClick={() => {
                    if (!confirm('Usar o orçamento sugerido? Ele substitui o orçamento atual dessas categorias.')) return
                    void acao(() => salvarOrcamentos(loja.lojaId!, extras.sugerido), 'Orçamento sugerido salvo. Dá para mudar cada um aqui embaixo.')
                  }}
                  className="mt-2 inline-flex h-9 items-center rounded-full bg-grafite px-3.5 text-[13px] font-medium text-creme"
                  data-gastos-usar-sugerido
                >
                  Usar em 1 toque
                </button>
              </div>
            )}
          </SecaoSimples>

          {extras && <OndeMaisGasta linhas={extras.onde} total={resumo.total} moeda={moeda} />}
          {extras && <Grafico12Meses barras={extras.barras} mes={mes} moeda={moeda} onEscolher={(m) => !(m.ano > atual.ano || (m.ano === atual.ano && m.mes > atual.mes)) && setMes(m)} />}
          {extras && <LucroRealPorIphone linhas={extras.lucroReal} moeda={moeda} />}

          </>)}

          {aba === 'lancamentos' && (<>
          {/* Lançamentos */}
          <SecaoSimples titulo="Lançamentos">
            {doMes.length > 0 && (
              <div className="mb-3 space-y-2.5">
                <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]" role="group" aria-label="Filtrar por categoria">
                  {(['todas', ...(extras && extras.semComp.length > 0 ? (['sem-comprovante'] as const) : []), ...categoriasDoMes] as const).map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-pressed={filtro === c}
                      onClick={() => setFiltro(c)}
                      className={`h-9 shrink-0 whitespace-nowrap rounded-full border px-3.5 text-[13px] font-medium transition-colors ${filtro === c ? 'border-grafite bg-grafite text-creme' : 'border-linha-forte bg-papel text-grafite hover:border-grafite'}`}
                      data-gastos-filtro={c}
                    >
                      {c === 'todas' ? 'Todas' : c === 'sem-comprovante' ? 'Sem comprovante' : c}
                    </button>
                  ))}
                </div>
                <input type="search" placeholder="Procurar gasto" value={busca} onChange={(e) => setBusca(e.target.value)} className={inputClass} aria-label="Procurar gasto" data-gastos-busca />
              </div>
            )}

            {doMes.length === 0 ? (
              <div className="py-6 text-center">
                <p className="text-[14.5px] text-grafite">Nenhum gasto em {nomeMes(mes, false)}.</p>
                <p className="mt-1 text-[13px] text-suave">Toque em "Lançar gasto" para registrar. Conta paga em A pagar entra aqui sozinha.</p>
              </div>
            ) : visiveis.length === 0 ? (
              <p className="py-6 text-center text-[14px] text-suave">Nenhum gasto com esse filtro.</p>
            ) : (
              <div className="space-y-4" data-gastos-lista>
                {porDia.map((g) => (
                  <div key={g.dia}>
                    <p className="mb-1.5 text-[12.5px] font-medium uppercase tracking-[0.04em] text-suave">{rotuloDia(g.dia, hoje)}</p>
                    <ul className="divide-y divide-linha overflow-hidden rounded-2xl border border-linha">
                      {g.itens.map((item) => (
                        <ItemGasto
                          key={item.id}
                          item={item}
                          aberto={aberto === item.id}
                          moeda={moeda}
                          onAlternar={() => setAberto(aberto === item.id ? null : item.id)}
                          onEditar={() => setEditando(item)}
                          onVerComprovante={() => void verComprovante(item.comprovante_path!)}
                          onAnexar={() => {
                            anexoPara.current = item.id
                            anexo.current?.click()
                          }}
                          onCancelarParcelas={
                            item.parcela_grupo
                              ? () => {
                                  const resto = faltaDoParcelado(dados!.contas, item.parcela_grupo!)
                                  if (resto.parcelas === 0) return setMensagem('Esse parcelado não tem parcela para vir.')
                                  if (!confirm(`Cancelar as ${resto.parcelas} parcelas que ainda não foram pagas (${formatBRL(resto.valor)})? As pagas continuam nos gastos.`)) return
                                  void acao(() => cancelarParcelasRestantes(item.parcela_grupo!), `${resto.parcelas} parcelas canceladas. Ficam guardadas em A pagar › Mostrar canceladas.`)
                                }
                              : undefined
                          }
                          onCancelar={() => {
                            if (!confirm(`Cancelar o gasto "${item.descricao}" de ${formatBRL(item.valor)}? Ele sai dos gastos e das contas do mês, mas fica guardado em A pagar › Mostrar canceladas.`)) return
                            void acao(() => cancelarGasto(item.id), `Gasto "${item.descricao}" cancelado. Ele continua guardado em A pagar › Mostrar canceladas.`)
                          }}
                        />
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </SecaoSimples>

          </>)}

          {aba === 'planejar' && extras && (
            <CartaoEFechamento
              cartao={cartao}
              mesNome={nomeMes(mes, false)}
              semComprovante={extras.semComp}
              gerando={gerandoPdf}
              onPdf={async () => {
                setGerandoPdf(true)
                setErroAcao(null)
                try {
                  const { baixarFechamentoGastos } = await import('../lib/fechamentoGastosPdf')
                  await baixarFechamentoGastos({ contas: dados!.contas, mes, hoje, orcamentos: dados!.orcamentos, vendas: resumo.vendas })
                } catch {
                  setErroAcao('Não consegui gerar o PDF. Tente de novo.')
                } finally {
                  setGerandoPdf(false)
                }
              }}
              onSalvarCartao={async (f, v) => {
                if (!loja?.lojaId) return false
                const r = await salvarCartaoLoja(loja.lojaId, f, v)
                if (r.error) return false
                await depoisDeGravar(f && v ? `Cartão da loja: fecha dia ${f}, vence dia ${v}.` : 'Cartão da loja tirado.')
                return true
              }}
            />
          )}

          <p className="px-1 text-[12.5px] leading-relaxed text-suave">
            Conta paga em A pagar entra aqui sozinha. Compra de aparelho, retirada pessoal, repasse de consignado e a taxa do cartão de cada venda não são gastos: cada um tem o seu lugar, para o lucro sair certo.
          </p>
        </div>
      )}

      <input
        ref={anexo}
        type="file"
        accept="image/*,.heic,.heif"
        className="hidden"
        data-gastos-anexo
        onChange={(e) => {
          const arquivo = e.target.files?.[0]
          const id = anexoPara.current
          e.target.value = ''
          if (!arquivo || !id || !loja?.lojaId) return
          void acao(() => anexarComprovante(id, loja.lojaId!, arquivo), 'Comprovante anexado.')
        }}
      />

      {(lancando || editando) && dados && (
        <LancarGastoModal
          hoje={hoje}
          existentes={dados.contas}
          inicial={editando}
          vendas={extras?.vendasGarantia ?? []}
          cartao={cartao}
          nomes={extras?.nomes ?? []}
          onLancar={async (linhas, comprovante) => {
            setErroAcao(null)
            setMensagem(null)
            const r = await lancarGastoPlanejado(linhas, comprovante && loja?.lojaId ? { lojaId: loja.lojaId, arquivo: comprovante } : null)
            if (r.error) return { error: r.error }
            const primeira = linhas[0]!
            const pagas = linhas.filter((l) => l.status === 'quitada')
            if (pagas[0]) setMes(mesDe(pagas[pagas.length - 1]!.data_vencimento))
            const total = linhas.reduce((t, l) => t + Math.round(l.valor * 100), 0) / 100
            const texto =
              linhas.length > 1
                ? `Lançado: ${primeira.descricao.replace(/\s*\(\d+\/\d+\)$/, '')} em ${linhas.length}x, ${formatBRL(total)} no total. ${pagas.length ? `${pagas.length} já nos gastos; ` : ''}as próximas estão nas próximas cobranças.`
                : primeira.recorrente
                  ? `Lançado: ${primeira.descricao}, ${formatBRL(primeira.valor)} todo mês.${primeira.status === 'quitada' ? ' A do mês que vem já está em A pagar.' : ` A 1ª cobrança é em ${formatDate(primeira.data_vencimento)}.`}`
                  : primeira.status === 'quitada'
                    ? `Lançado: ${primeira.descricao}, ${formatBRL(primeira.valor)} em ${primeira.categoria}.`
                    : `Agendado: ${primeira.descricao}, ${formatBRL(primeira.valor)} em ${formatDate(primeira.data_vencimento)}.`
            await depoisDeGravar(r.aviso ?? texto)
            return { error: null }
          }}
          onClose={() => {
            setLancando(false)
            setEditando(null)
          }}
          onSalvar={async (g, comprovante) => {
            setErroAcao(null)
            setMensagem(null)
            if (editando) {
              const r = await editarGasto(editando.id, g)
              if (!r.error) await depoisDeGravar('Gasto salvo.')
              return r
            }
            void comprovante
            return { error: 'Nada para salvar.' }
          }}
          onConsertoSomado={(texto) => void depoisDeGravar(texto)}
        />
      )}

      {comprovanteUrl && (
        <Modal title="Comprovante" onClose={() => setComprovanteUrl(null)}>
          <img src={comprovanteUrl} alt="Foto do comprovante" className="w-full rounded-2xl border border-linha" data-gastos-comprovante-img />
        </Modal>
      )}
    </div>
  )
}

function rotuloDia(dia: string, hoje: string): string {
  if (dia === hoje) return `Hoje · ${formatDate(dia).slice(0, 5)}`
  if (dia === somarDias(hoje, -1)) return `Ontem · ${formatDate(dia).slice(0, 5)}`
  return formatDate(dia).slice(0, 5)
}

function SecaoSimples({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="rounded-3xl border border-linha bg-papel p-5" aria-label={titulo}>
      <h3 className="mb-3 text-[16px] font-medium text-grafite">{titulo}</h3>
      {children}
    </section>
  )
}

function Comparacao({ resumo, anterior, moeda }: { resumo: ReturnType<typeof resumoGastos>; anterior: string; moeda: (t: string) => string }) {
  let texto: string
  let tom = 'text-suave'
  if (resumo.totalAnterior === 0) texto = resumo.total === 0 ? '' : `Em ${anterior} não teve gasto lançado.`
  else if (resumo.diferenca === 0) texto = `Igual a ${anterior}.`
  else {
    const pct = Math.round(Math.abs(resumo.variacao ?? 0) * 100)
    const mais = resumo.diferenca > 0
    texto = `${moeda(formatBRL(Math.abs(resumo.diferenca)))} a ${mais ? 'mais' : 'menos'} que ${anterior} (${mais ? '+' : '−'}${pct}%)`
    tom = mais ? 'text-loss' : 'text-profit'
  }
  if (!texto) return null
  return (
    <p className={`mt-1 text-[13.5px] ${tom}`} data-gastos-comparacao>
      {texto}
      {resumo.totalAnterior > 0 && <span className="text-suave"> · {anterior}: {moeda(formatBRL(resumo.totalAnterior))}</span>}
    </p>
  )
}

function LinhaDaCategoria({ linha, maior, moeda, lojaId, aoMudar, aoErrar }: { linha: LinhaCategoria; maior: number; moeda: (t: string) => string; lojaId: string | null; aoMudar: (texto: string) => void; aoErrar: (e: string | null) => void }) {
  const [editando, setEditando] = useState(false)
  const pctBarra = Math.min(100, (linha.total / maior) * 100)
  const pctOrc = linha.orcamento ? Math.min(100, (linha.orcamento / maior) * 100) : null
  return (
    <li data-gastos-categoria={linha.categoria}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate text-[14.5px] font-medium text-grafite">{linha.categoria}</span>
        <span className="shrink-0 text-[14.5px] font-semibold tabular-nums text-grafite">{moeda(formatBRL(linha.total))}</span>
      </div>
      <div className="relative mt-1.5 h-2.5 overflow-hidden rounded-full bg-vitrine" aria-hidden="true">
        <div className={`h-full rounded-full ${TOM_NIVEL[linha.nivel]}`} style={{ width: `${pctBarra}%` }} />
        {pctOrc !== null && <div className="absolute top-0 h-full w-0.5 bg-grafite" style={{ left: `calc(${pctOrc}% - 1px)` }} />}
      </div>
      <div className="mt-1 flex items-center justify-between gap-3 text-[12.5px] text-suave">
        <span>
          {linha.quantidade} {linha.quantidade === 1 ? 'lançamento' : 'lançamentos'}
          {linha.orcamento ? (
            <>
              {' · '}
              <span className={linha.nivel === 'passou' ? 'font-medium text-loss' : linha.nivel === 'perto' ? 'font-medium text-stale' : ''}>
                {Math.round((linha.uso ?? 0) * 100)}% de {moeda(formatBRL(linha.orcamento))}
              </span>
            </>
          ) : null}
        </span>
        {!editando && (
          <button type="button" onClick={() => setEditando(true)} className="shrink-0 font-medium text-grafite underline underline-offset-2" data-gastos-orcamento-editar={linha.categoria}>
            {linha.orcamento ? 'Mudar orçamento' : 'Pôr orçamento'}
          </button>
        )}
      </div>
      {editando && <FormOrcamento categoria={linha.categoria} atual={linha.orcamento} lojaId={lojaId} aoFechar={() => setEditando(false)} aoMudar={aoMudar} aoErrar={aoErrar} />}
    </li>
  )
}

function FormOrcamento({ categoria, atual, lojaId, aoFechar, aoMudar, aoErrar }: { categoria: CategoriaGasto; atual: number | null; lojaId: string | null; aoFechar: () => void; aoMudar: (t: string) => void; aoErrar: (e: string | null) => void }) {
  const [texto, setTexto] = useState(atual ? String(atual).replace('.', ',') : '')
  const [salvando, setSalvando] = useState(false)
  async function salvar(valor: number | null) {
    if (!lojaId) return
    aoErrar(null)
    setSalvando(true)
    const r = await salvarOrcamento(lojaId, categoria, valor)
    setSalvando(false)
    if (r.error) return aoErrar(r.error)
    aoFechar()
    aoMudar(valor ? `Orçamento de ${categoria}: ${formatBRL(valor)} por mês.` : `Orçamento de ${categoria} tirado.`)
  }
  const valor = Number(texto.replace(/\./g, '').replace(',', '.'))
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 rounded-2xl bg-vitrine p-2.5" data-gastos-orcamento-form={categoria}>
      <span className="text-[13px] text-suave">Por mês, R$</span>
      <input type="text" inputMode="decimal" autoFocus value={texto} onChange={(e) => setTexto(e.target.value.replace(/[^\d.,]/g, ''))} style={{ outline: 'none' }} className="h-10 w-28 rounded-xl border border-linha-forte bg-papel px-3 text-[15px] tabular-nums text-grafite focus:border-grafite focus:ring-2 focus:ring-grafite/10" aria-label={`Orçamento de ${categoria}`} />
      <button type="button" disabled={salvando || !(valor > 0)} onClick={() => void salvar(valor)} className="h-10 rounded-full bg-grafite px-4 text-[13.5px] font-medium text-creme disabled:opacity-50" data-gastos-orcamento-salvar>
        Salvar
      </button>
      {atual ? (
        <button type="button" disabled={salvando} onClick={() => void salvar(null)} className="h-10 rounded-full px-3 text-[13.5px] font-medium text-loss" data-gastos-orcamento-tirar>
          Tirar
        </button>
      ) : null}
      <button type="button" onClick={aoFechar} className="h-10 rounded-full px-3 text-[13.5px] font-medium text-suave">
        Fechar
      </button>
    </div>
  )
}

function NovoOrcamento({ usadas, lojaId, aoMudar, aoErrar }: { usadas: CategoriaGasto[]; lojaId: string | null; aoMudar: (t: string) => void; aoErrar: (e: string | null) => void }) {
  const livres = CATEGORIAS_GASTO.filter((c) => !usadas.includes(c))
  const [categoria, setCategoria] = useState<CategoriaGasto | ''>('')
  if (!livres.length) return null
  return (
    <div className="mt-4 border-t border-linha pt-3">
      {categoria ? (
        <>
          <p className="text-[13.5px] font-medium text-grafite">Orçamento de {categoria}</p>
          <FormOrcamento categoria={categoria} atual={null} lojaId={lojaId} aoFechar={() => setCategoria('')} aoMudar={aoMudar} aoErrar={aoErrar} />
        </>
      ) : (
        <label className="flex items-center gap-2 text-[13.5px] text-suave">
          <span className="shrink-0">Orçamento para</span>
          <select value="" onChange={(e) => setCategoria(e.target.value as CategoriaGasto)} className="h-10 min-w-0 flex-1 rounded-xl border border-linha-forte bg-papel px-3 text-[14px] text-grafite" data-gastos-novo-orcamento>
            <option value="">escolher categoria…</option>
            {livres.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  )
}

function ItemGasto({
  item,
  aberto,
  moeda,
  onAlternar,
  onEditar,
  onVerComprovante,
  onAnexar,
  onCancelar,
  onCancelarParcelas,
}: {
  item: ContaPagar
  aberto: boolean
  moeda: (t: string) => string
  onAlternar: () => void
  onEditar: () => void
  onVerComprovante: () => void
  onAnexar: () => void
  onCancelar: () => void
  onCancelarParcelas?: () => void
}) {
  const categoria = categoriaDoGasto(item)
  const forma = rotuloForma(item.forma_pagamento)
  const veioDeConta = item.data_vencimento !== item.data_pagamento
  return (
    <li className="bg-papel" data-gasto-item={item.id}>
      <button type="button" onClick={onAlternar} aria-expanded={aberto} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left">
        <span className="min-w-0">
          <span className="flex items-center gap-2">
            <span className="truncate text-[14.5px] font-medium text-grafite">{item.descricao}</span>
            {item.recorrente && <span className="shrink-0 rounded-full border border-linha px-2 py-px text-[11px] font-medium text-suave">Fixo</span>}
            {item.cobranca_automatica && <span className="shrink-0 rounded-full border border-linha px-2 py-px text-[11px] font-medium text-suave">Automático</span>}
            {item.comprovante_path && (
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 text-suave" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label="Com comprovante">
                <path d="M21.4 11.1 12.2 20.3a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5" />
              </svg>
            )}
          </span>
          <span className="block truncate text-[12.5px] text-suave">
            {/* Sem descrição, o nome do gasto já é a categoria: não repete. */}
            {[item.descricao === categoria ? null : categoria, forma, item.pago_a].filter(Boolean).join(' · ') || categoria}
          </span>
        </span>
        <span className="shrink-0 text-[15px] font-semibold tabular-nums text-grafite">{moeda(formatBRL(item.valor))}</span>
      </button>
      {aberto && (
        <div className="space-y-2.5 border-t border-linha bg-creme/60 px-4 py-3 text-[13px]" data-gasto-detalhe>
          <p className="text-suave">
            Pago em {formatDate(item.data_pagamento!)}
            {veioDeConta ? ` · conta de A pagar com vencimento ${formatDate(item.data_vencimento)}` : ''}
            {item.recorrente ? ' · repete todo mês' : ''}
            {item.parcela_total ? ` · parcela ${item.parcela_numero} de ${item.parcela_total}` : ''}
            {item.caixa_em && item.caixa_em !== item.data_pagamento ? ` · sai do caixa em ${formatDate(item.caixa_em)} (fatura)` : ''}
          </p>
          {item.observacoes && <p className="text-grafite">{item.observacoes}</p>}
          <div className="flex flex-wrap gap-2">
            <BotaoPequeno onClick={onEditar} dado="editar">
              Editar
            </BotaoPequeno>
            {item.comprovante_path ? (
              <BotaoPequeno onClick={onVerComprovante} dado="ver-comprovante">
                Ver comprovante
              </BotaoPequeno>
            ) : (
              <BotaoPequeno onClick={onAnexar} dado="anexar">
                Anexar comprovante
              </BotaoPequeno>
            )}
            <button type="button" onClick={onCancelar} className="inline-flex h-9 items-center rounded-full px-3 text-[13px] font-medium text-loss hover:bg-loss/10" data-gasto-acao="cancelar">
              Cancelar gasto
            </button>
            {item.parcela_grupo && onCancelarParcelas && (
              <button type="button" onClick={onCancelarParcelas} className="inline-flex h-9 items-center rounded-full px-3 text-[13px] font-medium text-loss hover:bg-loss/10" data-gasto-acao="cancelar-parcelas">
                Cancelar parcelas que faltam
              </button>
            )}
          </div>
        </div>
      )}
    </li>
  )
}

function BotaoPequeno({ onClick, children, dado }: { onClick: () => void; children: ReactNode; dado: string }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex h-9 items-center rounded-full border border-linha-forte bg-papel px-3.5 text-[13px] font-medium text-grafite hover:border-grafite" data-gasto-acao={dado}>
      {children}
    </button>
  )
}

function noMesIso(iso: string, m: MesRef): boolean {
  return iso.slice(0, 7) === `${m.ano}-${String(m.mes).padStart(2, '0')}`
}
