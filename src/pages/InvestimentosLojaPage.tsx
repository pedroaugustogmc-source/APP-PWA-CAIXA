import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { FinanceiroSubNav } from '../components/FinanceiroSubNav'
import { CampoReais } from '../components/CampoReais'
import { LoadingSpinner } from '../components/LoadingSpinner'
import OQueComprarPage from './OQueComprarPage'
import { PrecosMercadoCard } from '../components/PrecosMercadoCard'
import { souDonoDaLoja } from '../lib/donoDaLoja'
import { lerDadosJarvis } from '../lib/jarvisDados'
import { entradaComprar, previsao } from '../lib/jarvisRespostas'
import { AVISO_INVESTIMENTO, retornoPorModelo, simularInvestimento } from '../lib/jarvisInvest'
import { dinheiroParado, divisaoDoLucro, resumoDoMes } from '../lib/resumoFinanceiro'
import { periodoMesAtual } from '../lib/dashboard'
import { useValoresOcultos } from '../hooks/useValoresOcultos'
import type { DadosJarvis } from '../lib/jarvisRespostas'

// Aba Investimentos do Financeiro (pedido do Pedro, 25/12/2026: "procura algum lugar para colocar a aba
// de Investimentos, com o 'o que comprar agora'; não quero no menu de baixo"). Só o dono vê.
// Tudo com os números da loja (vendas, compras, caixa e Tabela Semanal), as mesmas contas do JARVIS.

const real = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0, maximumFractionDigits: 0 }).replace(/\u00a0/g, ' ')
const pct = (f: number) => `${(Math.round(f * 1000) / 10).toLocaleString('pt-BR')}%`
const cap = (gb: number) => (gb >= 1024 ? `${gb / 1024} TB` : `${gb} GB`)
const SUGESTOES_VALOR = [3000, 5000, 10000]

export default function InvestimentosLojaPage() {
  const [dono, setDono] = useState<boolean | null>(null)
  const [dados, setDados] = useState<DadosJarvis | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [valor, setValor] = useState(5000)
  const { moeda } = useValoresOcultos()

  useEffect(() => {
    let vivo = true
    void souDonoDaLoja().then(async (d) => {
      if (!vivo) return
      setDono(d)
      if (!d) return
      try {
        const x = await lerDadosJarvis([])
        if (vivo) setDados(x)
      } catch {
        if (vivo) setErro('Não consegui ler os números da loja agora. Confira a internet e abra de novo.')
      }
    })
    return () => {
      vivo = false
    }
  }, [])

  const contas = useMemo(() => {
    if (!dados) return null
    const e = entradaComprar(dados)
    const prev = previsao(dados)
    const parado = dinheiroParado(dados.entrada.aparelhos, prev?.caixa ?? null, dados.hoje)
    const mes = resumoDoMes(dados.entrada, periodoMesAtual(dados.hoje))
    return {
      e,
      prev,
      estoque: parado.total.toNumber(),
      retorno: retornoPorModelo(e).slice(0, 6),
      divisao: divisaoDoLucro(mes.lucroLiquido, dados.entrada.config),
      lucroMes: mes.lucroLiquido.toNumber(),
    }
  }, [dados])

  const sim = useMemo(() => (contas && valor > 0 ? simularInvestimento(contas.e, valor) : null), [contas, valor])

  return (
    <div className="space-y-5" data-investimentos>
      <FinanceiroSubNav />
      <div className="space-y-1">
        <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-grafite">Investimentos</h2>
        <p className="text-[14px] leading-snug text-suave">Onde o dinheiro da loja rende mais: o que comprar agora, o retorno de cada modelo e quanto volta se você investir. Só você vê.</p>
      </div>

      {dono === null && <LoadingSpinner />}
      {dono === false && <p className="text-[14px] text-suave">Só o dono da loja vê esta tela.</p>}
      {erro && <p className="rounded-2xl bg-loss/10 px-3 py-2 text-[13.5px] text-loss">{erro}</p>}

      {dono && contas && (
        <section aria-label="Seu dinheiro hoje" className="grid grid-cols-2 gap-3" data-invest-resumo>
          <Cartao rotulo="Caixa" valor={contas.prev ? moeda(real(contas.prev.caixa.saldo.toNumber())) : 'Sem caixa'} detalhe={contas.prev ? undefined : 'Informe no Resumo'} />
          <Cartao rotulo="Dá para gastar hoje" valor={contas.prev ? moeda(real(contas.prev.p.podeGastar)) : '—'} detalhe="sem faltar nos próximos 30 dias" />
          <Cartao rotulo="Limite por aparelho" valor={contas.prev?.limite ? moeda(real(contas.prev.limite)) : '—'} detalhe="sua regra dos 30% do caixa" />
          <Cartao rotulo="Parado no estoque" valor={moeda(real(contas.estoque))} detalhe="pelo custo de compra" />
        </section>
      )}

      {dono && (
        <section id="comprar" className="scroll-mt-24">
          <OQueComprarPage embutido />
        </section>
      )}

      {/* Preços de mercado de Imperatriz (pedido do Pedro, 30/12/2026): atualizados toda semana pela Tabela Semanal. */}
      {dono && (
        <section className="scroll-mt-24" data-investimentos-precos>
          <PrecosMercadoCard />
        </section>
      )}

      {dono && contas && (
        <section id="retorno" className="scroll-mt-24 space-y-3 rounded-3xl border border-linha bg-papel p-4 sm:p-5" data-invest-retorno>
          <div>
            <h3 className="text-[18px] font-semibold tracking-[-0.01em] text-grafite">Retorno por modelo</h3>
            <p className="text-[13.5px] text-suave">Quanto cada modelo devolve por mês sobre o dinheiro investido, já descontado o risco.</p>
          </div>
          {contas.retorno.length === 0 ? (
            <p className="text-[14px] text-suave">Ainda não dá para calcular: falta venda sua ou preço na Tabela Semanal.</p>
          ) : (
            <ul className="space-y-2.5">
              {contas.retorno.map((s, i) => {
                const max = Math.max(...contas.retorno.map((x) => x.retornoAjustado), 0.0001)
                return (
                  <li key={s.chave} data-retorno-modelo={s.chave}>
                    <div className="flex items-baseline justify-between gap-3 text-[14px]">
                      <span className="min-w-0 truncate font-medium text-grafite">
                        {s.modelo.nome} {cap(s.capacidadeGb)}
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums text-grafite">{pct(s.retornoMes)} ao mês</span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-vitrine">
                      <div className={`h-full rounded-full ${i === 0 ? 'bg-terracota' : 'bg-grafite/70'}`} style={{ width: `${Math.max(4, (s.retornoAjustado / max) * 100)}%` }} />
                    </div>
                    <p className="mt-1 text-[12.5px] text-suave">
                      Pague até {moeda(real(s.teto))} · lucro {moeda(real(s.lucro))} · gira em {s.dias} dias
                    </p>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}

      {dono && contas && (
        <section id="simular" className="scroll-mt-24 space-y-3 rounded-3xl border border-linha bg-papel p-4 sm:p-5" data-invest-simular>
          <div>
            <h3 className="text-[18px] font-semibold tracking-[-0.01em] text-grafite">Se eu investir…</h3>
            <p className="text-[13.5px] text-suave">Digite um valor e eu monto as compras com os modelos de melhor retorno, sem passar dos 30% do caixa num aparelho só.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <CampoReais valor={valor} onValor={setValor} aria-label="Valor para investir" data-invest-valor className="min-h-11 w-40 rounded-xl border border-linha-forte bg-papel px-3 text-[16px] tabular-nums" />
            {SUGESTOES_VALOR.map((v) => (
              <button key={v} type="button" onClick={() => setValor(v)} className={`min-h-10 rounded-full px-3.5 text-[13px] font-medium ${valor === v ? 'bg-grafite text-creme' : 'border border-linha bg-papel text-grafite'}`}>
                {real(v).replace(',00', '')}
              </button>
            ))}
          </div>
          {sim && sim.linhas.length > 0 ? (
            <div className="space-y-2" data-invest-resultado>
              <ul className="divide-y divide-linha rounded-2xl border border-linha">
                {sim.linhas.map((l) => (
                  <li key={l.sugestao.chave} className="flex items-baseline justify-between gap-3 px-3 py-2.5 text-[14px]">
                    <span className="min-w-0 text-grafite">
                      {l.unidades}× {l.sugestao.modelo.nome} {cap(l.sugestao.capacidadeGb)}
                    </span>
                    <span className="shrink-0 tabular-nums text-suave">{moeda(real(l.investido))}</span>
                  </li>
                ))}
              </ul>
              <div className="grid grid-cols-3 gap-2 text-center">
                <Mini rotulo="Investido" valor={moeda(real(sim.investido))} />
                <Mini rotulo="Lucro por giro" valor={moeda(real(sim.lucroPorGiro))} tom="bom" />
                <Mini rotulo="Volta em" valor={sim.dias ? `${sim.dias} dias` : '—'} />
              </div>
              {sim.sobra > 0 && <p className="text-[12.5px] text-suave">Sobram {moeda(real(sim.sobra))} sem comprar.</p>}
              {contas.prev && valor > contas.prev.p.podeGastar && (
                <p className="rounded-xl bg-stale/10 px-3 py-2 text-[12.5px] text-grafite" data-invest-acima>
                  Esse valor passa do que dá para gastar hoje ({moeda(real(contas.prev.p.podeGastar))}) sem faltar dinheiro para as contas dos próximos 30 dias.
                </p>
              )}
            </div>
          ) : (
            <p className="text-[14px] text-suave">{valor > 0 ? 'Com esse valor não dá para comprar nenhum modelo com lucro pela conta.' : 'Digite um valor.'}</p>
          )}
        </section>
      )}

      {dono && contas && (
        <section id="divisao" className="scroll-mt-24 space-y-3 rounded-3xl border border-linha bg-papel p-4 sm:p-5" data-invest-divisao>
          <h3 className="text-[18px] font-semibold tracking-[-0.01em] text-grafite">Divisão do lucro do mês</h3>
          {!contas.divisao ? (
            <p className="text-[14px] text-suave">
              Defina quanto do lucro vai para reinvestir e para o seu salário em{' '}
              <Link to="/financeiro/resumo" className="font-medium text-grafite underline underline-offset-2">
                Financeiro › Resumo
              </Link>
              .
            </p>
          ) : contas.lucroMes <= 0 ? (
            <p className="text-[14px] text-suave">Lucro líquido do mês: {moeda(real(contas.lucroMes))}. Ainda sem lucro para dividir.</p>
          ) : (
            <div className="grid grid-cols-2 gap-2 text-center">
              <Mini rotulo={`Reinvestir · ${contas.divisao.pcts.reinvestir}%`} valor={moeda(real(contas.divisao.reinvestir.toNumber()))} />
              <Mini rotulo={`Seu salário · ${contas.divisao.pcts.pessoal}%`} valor={moeda(real(contas.divisao.pessoal.toNumber()))} />
            </div>
          )}
        </section>
      )}

      {dono && <p className="px-1 text-[12.5px] text-suave" data-aviso-investimento>{AVISO_INVESTIMENTO}</p>}
    </div>
  )
}

function Cartao({ rotulo, valor, detalhe }: { rotulo: string; valor: string; detalhe?: string }) {
  return (
    <div className="min-w-0 rounded-3xl border border-linha bg-papel p-4" data-invest-cartao={rotulo}>
      <p className="truncate text-[12.5px] text-suave">{rotulo}</p>
      <p className="mt-1 truncate text-[20px] font-semibold leading-tight tabular-nums text-grafite">{valor}</p>
      {detalhe && <p className="mt-0.5 truncate text-[12px] text-suave">{detalhe}</p>}
    </div>
  )
}

function Mini({ rotulo, valor, tom }: { rotulo: string; valor: string; tom?: 'bom' }) {
  return (
    <div className="min-w-0 rounded-2xl bg-vitrine px-2 py-2.5">
      <p className="truncate text-[11.5px] text-suave">{rotulo}</p>
      <p className={`truncate text-[15px] font-semibold tabular-nums ${tom === 'bom' ? 'text-profit' : 'text-grafite'}`}>{valor}</p>
    </div>
  )
}
