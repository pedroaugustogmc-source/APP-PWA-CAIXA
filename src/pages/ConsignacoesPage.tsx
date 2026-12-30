import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../components/Button'
import { ErrorMessage } from '../components/ErrorMessage'
import { Field, inputClass } from '../components/Field'
import { LoadingSpinner } from '../components/LoadingSpinner'
import { EstoqueSubNav } from '../components/EstoqueSubNav'
import { useAbrirPeloEstado } from '../hooks/useAbrirPeloEstado'
import { useConsignacoes, type Consignacao } from '../hooks/useConsignacoes'
import { supabase } from '../lib/supabase'
import { centavosParaCampo, hojeNoBrasil, lerReais } from '../lib/vitrine'
import { lerLojaAtual } from '../lib/vitrineApi'
import { usePrecosMercado } from '../hooks/usePrecosMercado'
import { MODELOS_APPLE } from '../loja/lib/catalogo-apple'
import { numerosDoServico, textosDivulgacao } from '../lib/consignacaoServico'
import { copiarTexto } from '../lib/copiar'
import { ConsignacaoExtras } from '../components/ConsignacaoExtras'
import {
  ROTULO_STATUS,
  codigoConsignacao,
  diasAte,
  formatarTelefone,
  linkWhatsApp,
  ofertaDupla,
  repasseConsignado,
  sobraConsignado,
  somarDias,
  type RegrasConsignacao,
} from '../lib/consignacao'

const real = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 })
const dataBr = (iso: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '')
const gb = (g: number | null) => (g ? (g >= 1024 ? `${g / 1024} TB` : `${g} GB`) : '')
const primeiroNome = (n: string) => n.trim().split(/\s+/)[0] ?? n
const STATUS_LOJA: Record<string, string> = { rascunho: 'rascunho', disponivel: 'à venda', reservado: 'reservado', vendido: 'vendido' }

function nomeAparelho(c: Consignacao): string {
  const a = c.aparelho
  if (!a) return 'Aparelho'
  return [a.modelo || a.nome, gb(a.capacidade_gb), a.cor].filter(Boolean).join(' ')
}

function Pill({ tom, children }: { tom: 'ok' | 'alerta' | 'loss' | 'neutro'; children: ReactNode }) {
  const cls = { ok: 'bg-ok/10 text-ok', alerta: 'bg-alerta/10 text-alerta', loss: 'bg-loss/10 text-loss', neutro: 'bg-vitrine text-suave' }[tom]
  return <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-[12px] font-medium ${cls}`}>{children}</span>
}

function BotaoPeq(props: { onClick?: () => void; href?: string; children: ReactNode; perigo?: boolean; disabled?: boolean }) {
  const cls = `inline-flex min-h-9 items-center rounded-full border px-3 text-[13px] font-medium transition-colors disabled:opacity-50 ${
    props.perigo ? 'border-loss/30 text-loss hover:bg-loss/5' : 'border-linha-forte text-grafite hover:border-grafite'
  }`
  if (props.href)
    return (
      <a href={props.href} target="_blank" rel="noopener noreferrer" className={cls}>
        {props.children}
      </a>
    )
  return (
    <button type="button" onClick={props.onClick} disabled={props.disabled} className={cls}>
      {props.children}
    </button>
  )
}

/** Consignados (só o dono): aparelhos de terceiros vendidos com comissão. Pedido do Pedro, 24/12/2026. */
export function ConsignacoesPage() {
  const { lista, regras, dono, carregando, erro, registrarRepasse, desfazerRepasse, devolver, atualizar, salvarRegras } = useConsignacoes()
  const hoje = hojeNoBrasil()
  const [destacada, setDestacada] = useState<string | null>(null)
  useAbrirPeloEstado('destacar', setDestacada)
  const [aba, setAba] = useState<AbaConsignados>('na_loja')
  const [erroAcao, setErroAcao] = useState<string | null>(null)
  // Preço do dono contra o mercado da cidade (aprovado pelo Pedro, 25/12/2026, noite).
  const mercado = usePrecosMercado()
  const medianaDe = (c: Consignacao): number | null => {
    const m = MODELOS_APPLE.find((x) => x.nome.toLowerCase() === (c.aparelho?.modelo ?? '').trim().toLowerCase())
    const p = m && c.aparelho?.capacidade_gb ? mercado.precos.find((x) => x.modelo_slug === m.slug && x.capacidade_gb === c.aparelho!.capacidade_gb) : null
    return p ? p.mediana_centavos / 100 : null
  }

  useEffect(() => {
    const alvo = destacada ? lista.find((c) => c.id === destacada) : null
    if (alvo) setAba(alvo.status)
  }, [destacada, lista])

  useEffect(() => {
    if (!destacada || !lista.some((c) => c.id === destacada)) return
    document.getElementById(`consignacao-${destacada}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    const t = window.setTimeout(() => setDestacada(null), 4000)
    return () => window.clearTimeout(t)
  }, [destacada, lista])

  if (carregando) return <LoadingSpinner />
  if (dono === false)
    return (
      <div>
        <EstoqueSubNav />
        <p className="rounded-3xl border border-linha bg-papel p-6 text-center text-[15px] text-suave">Só o dono da loja vê as consignações.</p>
      </div>
    )

  const naLoja = lista.filter((c) => c.status === 'na_loja')
  const aRepassar = lista.filter((c) => c.status === 'vendido').sort((a, b) => (a.repasse_ate ?? '').localeCompare(b.repasse_ate ?? ''))
  const somaNaLoja = naLoja.reduce((t, c) => t + c.preco_anuncio, 0)
  const totalRepassar = aRepassar.reduce((t, c) => t + (c.repasse ?? 0), 0)
  const comissoes = lista.filter((c) => c.status === 'vendido' || c.status === 'repassado').reduce((t, c) => t + (c.comissao ?? 0), 0)

  async function acao(p: Promise<{ error: string | null }>) {
    setErroAcao(null)
    const r = await p
    if (r.error) setErroAcao(r.error)
  }

  const abas: { id: AbaConsignados; rotulo: string; lista: Consignacao[] }[] = [
    { id: 'na_loja', rotulo: 'Na loja', lista: naLoja },
    { id: 'vendido', rotulo: 'A repassar', lista: aRepassar },
    { id: 'repassado', rotulo: 'Repassados', lista: lista.filter((c) => c.status === 'repassado') },
    { id: 'devolvido', rotulo: 'Devolvidos', lista: lista.filter((c) => c.status === 'devolvido') },
  ]
  const abaAtual = abas.find((x) => x.id === aba) ?? abas[0]!
  const mesAtual = hoje.slice(0, 7)
  // A data do repasse (venda + 1 dia útil) marca o mês da venda.
  const comissaoMes = lista.filter((c) => (c.status === 'vendido' || c.status === 'repassado') && (c.repasse_ate ?? c.criado_em).slice(0, 7) === mesAtual).reduce((t, c) => t + (c.comissao ?? 0), 0)
  const usoPct = regras.max_valor > 0 ? Math.min(100, Math.round((somaNaLoja / regras.max_valor) * 100)) : 0

  return (
    <div className="space-y-5">
      <EstoqueSubNav />
      {/* Título único (sugestão 1): o nome da tela já está na aba de cima. */}
      <h2 className="sr-only">Consignados</h2>
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 text-[14px] leading-snug text-suave">Aparelhos de outras pessoas que você vende com comissão. Só você vê.</p>
        <Link
          to="/estoque/consignados/nova"
          data-receber-aparelho
          className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full bg-grafite px-4 text-[14px] font-medium text-creme hover:bg-brand-hover"
        >
          + Receber aparelho
        </Link>
      </div>

      {erro && <ErrorMessage message={erro} />}
      {erroAcao && <ErrorMessage message={erroAcao} />}

      {lista.length === 0 ? (
        <TelaVazia />
      ) : (
        <>
          {/* Painel único no topo (sugestão 2). */}
          <section className="rounded-3xl border border-linha bg-papel p-4 sm:p-5" data-resumo-consignados aria-label="Resumo dos consignados">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-[13px] text-suave">Na loja</p>
              <p className="text-[13px] tabular-nums text-suave">
                {real(somaNaLoja)} de {real(regras.max_valor)}
              </p>
            </div>
            <p className="text-[24px] font-semibold leading-tight tabular-nums text-grafite" data-na-loja>
              {naLoja.length} de {regras.max_aparelhos}
            </p>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-vitrine" aria-label={`${usoPct}% do limite usado`} data-uso-limite={usoPct}>
              <div className={`h-full rounded-full ${usoPct >= 90 ? 'bg-alerta' : 'bg-grafite'}`} style={{ width: `${Math.max(usoPct, naLoja.length ? 3 : 0)}%` }} />
            </div>
            <div className="mt-3 grid grid-cols-2 divide-x divide-linha border-t border-linha pt-3">
              <div className="pr-3">
                <p className="text-[12.5px] text-suave">A repassar</p>
                <p className={`text-[17px] font-semibold tabular-nums ${aRepassar.length ? 'text-alerta' : 'text-grafite'}`} data-a-repassar>
                  {real(totalRepassar)}
                </p>
                <p className="text-[12px] text-suave">
                  {aRepassar.length} {aRepassar.length === 1 ? 'dono' : 'donos'}
                </p>
              </div>
              <div className="pl-3">
                <p className="text-[12.5px] text-suave">Comissão do mês</p>
                <p className="text-[17px] font-semibold tabular-nums text-ok" data-comissao-mes>
                  {real(comissaoMes)}
                </p>
                <p className="text-[12px] text-suave">total: {real(comissoes)}</p>
              </div>
            </div>
          </section>

          {/* Repasse pendente sempre no topo (sugestão 7). */}
          {aRepassar.length > 0 && (
            <section className="space-y-2 rounded-3xl border border-alerta/40 bg-alerta/5 p-4" aria-label="Repasse pendente" data-repasse-pendente>
              <p className="text-[13px] font-semibold uppercase tracking-[0.06em] text-alerta">Repasse pendente · prazo de 1 dia útil</p>
              {aRepassar.map((c) => {
                const falta = c.repasse_ate ? diasAte(c.repasse_ate, hoje) : null
                const msg = `Oi ${primeiroNome(c.dono_nome)}, aqui é da PhoneItz. Seu ${nomeAparelho(c)} foi vendido! Vou te mandar ${real(c.repasse ?? 0)} por Pix até ${dataBr(c.repasse_ate)}. Me confirma sua chave Pix?`
                const zap = c.dono_telefone ? linkWhatsApp(c.dono_telefone, msg) : null
                return (
                  <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-papel px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-semibold text-grafite">
                        {real(c.repasse ?? 0)} para {primeiroNome(c.dono_nome)}
                      </p>
                      <p className="text-[12.5px] text-suave">
                        {codigoConsignacao(c.numero)} · {falta !== null && falta < 0 ? `atrasado ${-falta} ${-falta === 1 ? 'dia' : 'dias'}` : falta === 0 ? 'repassar hoje' : `até ${dataBr(c.repasse_ate)}`}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-1.5">
                      {zap && (
                        <a href={zap} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center rounded-full border border-linha-forte px-3 text-[12.5px] font-medium text-grafite" data-avisar-dono>
                          Avisar o dono
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setAba('vendido')
                          setDestacada(c.id)
                        }}
                        className="inline-flex min-h-9 items-center rounded-full bg-grafite px-3 text-[12.5px] font-medium text-creme"
                        data-registrar-repasse-topo
                      >
                        Registrar repasse
                      </button>
                    </div>
                  </div>
                )
              })}
            </section>
          )}

          {/* Abas por situação com contagem (sugestão 5). */}
          <div className="overflow-x-auto rounded-full border border-linha bg-papel p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="tablist" aria-label="Situação" data-abas-consignados>
            <div className="flex min-w-max gap-0.5 sm:min-w-0">
              {abas.map((x) => (
                <button
                  key={x.id}
                  type="button"
                  role="tab"
                  aria-selected={abaAtual.id === x.id}
                  onClick={() => setAba(x.id)}
                  data-aba-consignado={x.id}
                  className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-2 text-[13.5px] font-medium sm:flex-1 ${abaAtual.id === x.id ? 'bg-grafite text-creme' : 'text-suave hover:text-grafite'}`}
                >
                  {x.rotulo} <span className="tabular-nums opacity-80">{x.lista.length}</span>
                </button>
              ))}
            </div>
          </div>
          {abaAtual.lista.length === 0 ? (
            <p className="rounded-3xl border border-linha bg-papel p-5 text-center text-[14px] text-suave" data-aba-vazia>
              {abaAtual.id === 'na_loja' ? 'Nenhum aparelho consignado na loja agora.' : abaAtual.id === 'vendido' ? 'Nenhum repasse pendente.' : abaAtual.id === 'repassado' ? 'Nenhum repasse feito ainda.' : 'Nenhum aparelho devolvido.'}
            </p>
          ) : (
            <ul className="space-y-2.5">
              {abaAtual.lista.map((c) => (
                <Cartao key={c.id} c={c} hoje={hoje} destacada={destacada === c.id} acao={acao} registrarRepasse={registrarRepasse} desfazerRepasse={desfazerRepasse} devolver={devolver} atualizar={atualizar} mediana={medianaDe(c)} />
              ))}
            </ul>
          )}
        </>
      )}

      <SimuladorOferta regras={regras} />
      {lista.length > 0 && <NumerosServico lista={lista} hoje={hoje} />}
      <TextoDivulgar regras={regras} />
      <Regras regras={regras} salvar={salvarRegras} />
    </div>
  )
}

type AbaConsignados = 'na_loja' | 'vendido' | 'repassado' | 'devolvido'

/** Tela vazia que ensina (sugestão 3). */
function TelaVazia() {
  const passos = [
    { t: 'Confira a procedência', d: 'IMEI na Anatel, iCloud desligado, documento do dono e Face ID. Sem origem comprovada, recuse.', i: 'M9 12l2 2 4-4M12 3l7 4v5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V7l7-4Z' },
    { t: 'Combine preço e comissão', d: 'Preço de anúncio, o mínimo do dono e a sua comissão. O app faz a conta de quanto ele recebe.', i: 'M12 3v18M16.5 7.5C16 5.9 14.3 5 12 5c-2.8 0-4.5 1.3-4.5 3.2 0 4.6 9 2.4 9 7 0 1.9-1.8 3.3-4.5 3.3-2.4 0-4.2-1-4.7-2.8' },
    { t: 'Contrato e anúncio', d: 'Gere o contrato em PDF, assine com o dono e o aparelho entra na Loja com foto e vídeo.', i: 'M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6' },
  ]
  return (
    <section className="rounded-3xl border border-linha bg-papel p-5" data-tela-vazia-consignados aria-label="Como funciona">
      <p className="text-[16px] font-semibold text-grafite">Venda o iPhone de outras pessoas sem usar o seu caixa</p>
      <ol className="mt-3 space-y-3">
        {passos.map((p, n) => (
          <li key={p.t} className="flex gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-vitrine text-grafite">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={p.i} />
              </svg>
            </span>
            <div className="min-w-0">
              <p className="text-[14.5px] font-semibold text-grafite">
                {n + 1}. {p.t}
              </p>
              <p className="text-[13px] leading-snug text-suave">{p.d}</p>
            </div>
          </li>
        ))}
      </ol>
      <Link to="/estoque/consignados/nova" className="mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-grafite text-[15px] font-semibold text-creme hover:bg-brand-hover" data-receber-vazio>
        Receber um aparelho
      </Link>
    </section>
  )
}

/** Simulador de oferta dupla antes de cadastrar (sugestão 4). */
function SimuladorOferta({ regras }: { regras: RegrasConsignacao }) {
  const mercado = usePrecosMercado()
  const [slug, setSlug] = useState('')
  const [capacidade, setCapacidade] = useState<number | null>(null)
  const [pedido, setPedido] = useState('')
  const modelos = useMemo(() => [...MODELOS_APPLE].sort((a, b) => b.ordem - a.ordem), [])
  const modelo = modelos.find((m) => m.slug === slug) ?? null
  const preco = lerReais(pedido)
  const mediana = modelo && capacidade ? mercado.precos.find((p) => p.modelo_slug === modelo.slug && p.capacidade_gb === capacidade)?.mediana_centavos ?? null : null
  const oferta = preco ? ofertaDupla(preco / 100, regras, mediana !== null ? mediana / 100 : null) : null
  return (
    <section className="space-y-3 rounded-3xl border border-linha bg-papel p-4 sm:p-5" aria-label="Alguém quer vender?" data-simulador-oferta>
      <div>
        <h3 className="text-[15px] font-semibold text-grafite">Alguém quer vender?</h3>
        <p className="mt-0.5 text-[13px] text-suave">Escolha o modelo e o preço que a pessoa pede. Eu monto as duas ofertas antes de cadastrar.</p>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_8rem_9rem]">
        <select
          className={inputClass}
          value={slug}
          onChange={(e) => {
            setSlug(e.target.value)
            setCapacidade(null)
          }}
          aria-label="Modelo"
          data-simulador-modelo
        >
          <option value="">Modelo</option>
          {modelos.map((m) => (
            <option key={m.slug} value={m.slug}>
              {m.nome}
            </option>
          ))}
        </select>
        <select className={inputClass} value={capacidade ?? ''} onChange={(e) => setCapacidade(e.target.value ? Number(e.target.value) : null)} disabled={!modelo} aria-label="Capacidade" data-simulador-capacidade>
          <option value="">GB</option>
          {(modelo?.capacidades ?? []).map((c) => (
            <option key={c} value={c}>
              {gb(c)}
            </option>
          ))}
        </select>
        <input className={inputClass} inputMode="decimal" placeholder="Pede R$" value={pedido} onChange={(e) => setPedido(e.target.value)} aria-label="Preço que a pessoa pede" data-simulador-preco />
      </div>
      {oferta && (
        <div className="space-y-2 rounded-2xl bg-vitrine p-3" data-simulador-resultado>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-papel p-2.5">
              <p className="text-[12px] text-suave">Compro agora por</p>
              <p className="text-[17px] font-semibold tabular-nums text-grafite" data-compro-por>
                {oferta.compraAte > 0 ? real(oferta.compraAte) : 'não compensa'}
              </p>
              {oferta.compraAte > 0 && <p className="text-[12px] text-suave">lucro {real(Math.round(oferta.lucroCompra))}</p>}
            </div>
            <div className="rounded-xl bg-papel p-2.5">
              <p className="text-[12px] text-suave">Vendo por {real(oferta.vendePor)}</p>
              <p className="text-[17px] font-semibold tabular-nums text-grafite" data-dono-recebe>
                recebe {real(oferta.donoRecebe)}
              </p>
              <p className="text-[12px] text-ok">sobra {real(oferta.sobraConsignado)} p/ você</p>
            </div>
          </div>
          <p className="text-[13px] text-grafite">{oferta.conselho}</p>
          {mediana !== null && <p className="text-[12px] text-suave">Mercado de Imperatriz: {real(mediana / 100)} (Tabela Semanal).</p>}
          <p className="text-[12.5px] text-suave">Para mandar: “{oferta.frase}”</p>
          <Link to="/estoque/consignados/nova" className="inline-flex min-h-10 items-center rounded-full bg-grafite px-4 text-[13.5px] font-medium text-creme" data-simulador-receber>
            Receber este aparelho
          </Link>
        </div>
      )}
    </section>
  )
}

/** Números do serviço (sugestão 10). */
function NumerosServico({ lista, hoje }: { lista: Consignacao[]; hoje: string }) {
  const n = numerosDoServico(lista, hoje)
  return (
    <section className="space-y-3 rounded-3xl border border-linha bg-papel p-4 sm:p-5" aria-label="Números do serviço" data-numeros-consignacao>
      <h3 className="text-[15px] font-semibold text-grafite">Números do serviço</h3>
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-2xl bg-vitrine px-2 py-2.5">
          <p className="text-[11.5px] text-suave">Comissão total</p>
          <p className="text-[15px] font-semibold tabular-nums text-ok">{real(n.comissaoTotal)}</p>
        </div>
        <div className="rounded-2xl bg-vitrine px-2 py-2.5">
          <p className="text-[11.5px] text-suave">Tempo para vender</p>
          <p className="text-[15px] font-semibold tabular-nums text-grafite">{n.diasMedios !== null ? `${n.diasMedios} dias` : '—'}</p>
        </div>
        <div className="rounded-2xl bg-vitrine px-2 py-2.5">
          <p className="text-[11.5px] text-suave">Voltaram ao dono</p>
          <p className="text-[15px] font-semibold tabular-nums text-grafite">
            {n.devolvidos} de {n.encerradas}
          </p>
        </div>
      </div>
      {n.porMes.length > 0 && (
        <ul className="space-y-1 text-[13px]" data-comissao-por-mes>
          {n.porMes.map((m) => (
            <li key={m.mes} className="flex justify-between gap-3">
              <span className="text-suave">{m.rotulo}</span>
              <span className="tabular-nums text-grafite">
                {real(m.comissao)} · {m.vendas} {m.vendas === 1 ? 'venda' : 'vendas'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** Texto pronto para divulgar o serviço no Instagram e no WhatsApp (sugestão 11). */
function TextoDivulgar({ regras }: { regras: RegrasConsignacao }) {
  const textos = textosDivulgacao(regras)
  const [copiado, setCopiado] = useState<string | null>(null)
  async function copiar(id: string, t: string) {
    if (await copiarTexto(t)) {
      setCopiado(id)
      window.setTimeout(() => setCopiado((c) => (c === id ? null : c)), 2000)
    } else setCopiado(null)
  }
  return (
    <section className="space-y-3 rounded-3xl border border-linha bg-papel p-4 sm:p-5" aria-label="Divulgar o serviço" data-divulgar-consignacao>
      <div>
        <h3 className="text-[15px] font-semibold text-grafite">Divulgar o serviço</h3>
        <p className="mt-0.5 text-[13px] text-suave">Textos prontos, com as suas regras de hoje. Traz aparelho sem usar o seu caixa.</p>
      </div>
      {textos.map((t) => (
        <div key={t.id} className="rounded-2xl border border-linha bg-creme p-3" data-texto-divulgar={t.id}>
          <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-suave">{t.onde}</p>
          <p className="mt-1 whitespace-pre-wrap text-[14px] leading-relaxed text-grafite">{t.texto}</p>
          <button type="button" onClick={() => void copiar(t.id, t.texto)} className="mt-2 inline-flex min-h-9 items-center rounded-full bg-grafite px-3.5 text-[13px] font-medium text-creme" data-copiar-divulgar>
            {copiado === t.id ? 'Copiado' : 'Copiar'}
          </button>
        </div>
      ))}
    </section>
  )
}

type Acoes = Pick<ReturnType<typeof useConsignacoes>, 'registrarRepasse' | 'desfazerRepasse' | 'devolver' | 'atualizar'>

function Cartao({ c, hoje, destacada, acao, registrarRepasse, desfazerRepasse, devolver, atualizar, mediana }: { c: Consignacao; hoje: string; destacada: boolean; mediana: number | null; acao: (p: Promise<{ error: string | null }>) => Promise<void> } & Acoes) {
  const [aberto, setAberto] = useState<'repasse' | 'preco' | null>(null)
  const [dataRepasse, setDataRepasse] = useState(hoje)
  const [anuncio, setAnuncio] = useState(centavosParaCampo(Math.round(c.preco_anuncio * 100)))
  const [minimo, setMinimo] = useState(centavosParaCampo(Math.round(c.preco_minimo * 100)))
  const [ocupado, setOcupado] = useState(false)
  const [gerando, setGerando] = useState(false)
  const regra = { comissao_pct: c.comissao_pct, comissao_minima: c.comissao_minima }
  const nome = nomeAparelho(c)
  const faltam = diasAte(c.vence_em, hoje)
  const repasseFalta = c.repasse_ate ? diasAte(c.repasse_ate, hoje) : null

  const msgDono =
    c.status === 'vendido'
      ? `Oi ${primeiroNome(c.dono_nome)}, aqui é da PhoneItz. Seu ${nome} foi vendido! Vou te mandar ${real(c.repasse ?? 0)} por Pix até ${dataBr(c.repasse_ate)}. Me confirma sua chave Pix?`
      : c.status === 'na_loja' && faltam <= 3
        ? `Oi ${primeiroNome(c.dono_nome)}, aqui é da PhoneItz. O prazo da consignação do seu ${nome} ${faltam < 0 ? 'já venceu' : `vence ${faltam === 0 ? 'hoje' : `dia ${dataBr(c.vence_em)}`}`}. Quer renovar por mais ${c.prazo_dias} dias ou prefere buscar o aparelho?`
        : `Oi ${primeiroNome(c.dono_nome)}, aqui é da PhoneItz. Seu ${nome} segue à venda por ${real(c.preco_anuncio)}. Qualquer novidade eu te aviso.`
  const zap = c.dono_telefone ? linkWhatsApp(c.dono_telefone, msgDono) : null

  async function contrato() {
    setGerando(true)
    try {
      const { lojaId, nomeLoja } = await lerLojaAtual()
      const [priv, vl] = lojaId
        ? await Promise.all([
            supabase.from('vitrine_lojas_privado').select('vendedor_nome, vendedor_documento, vendedor_endereco').eq('loja_id', lojaId).maybeSingle(),
            supabase.from('vitrine_lojas').select('nome_publico').eq('loja_id', lojaId).maybeSingle(),
          ])
        : [{ data: null }, { data: null }]
      const { baixarContratoConsignacao } = await import('../lib/contratoConsignacaoPdf')
      await baixarContratoConsignacao(c, {
        nomeLoja: (vl.data as { nome_publico?: string } | null)?.nome_publico || nomeLoja || 'PhoneItz',
        responsavel: (priv.data as { vendedor_nome?: string | null } | null)?.vendedor_nome ?? null,
        documento: (priv.data as { vendedor_documento?: string | null } | null)?.vendedor_documento ?? null,
        endereco: (priv.data as { vendedor_endereco?: string | null } | null)?.vendedor_endereco ?? null,
      })
    } finally {
      setGerando(false)
    }
  }

  let situacao: ReactNode = null
  if (c.status === 'na_loja')
    situacao = faltam < 0 ? <Pill tom="loss">Prazo venceu há {-faltam} {-faltam === 1 ? 'dia' : 'dias'}</Pill> : faltam <= 3 ? <Pill tom="alerta">Vence {faltam === 0 ? 'hoje' : `em ${faltam} ${faltam === 1 ? 'dia' : 'dias'}`}</Pill> : <Pill tom="neutro">Vence {dataBr(c.vence_em)}</Pill>
  else if (c.status === 'vendido')
    situacao = <Pill tom={repasseFalta !== null && repasseFalta <= 0 ? 'loss' : 'alerta'}>{repasseFalta !== null && repasseFalta < 0 ? `Repasse atrasado ${-repasseFalta} ${-repasseFalta === 1 ? 'dia' : 'dias'}` : repasseFalta === 0 ? 'Repassar hoje' : `Repassar até ${dataBr(c.repasse_ate)}`}</Pill>
  else situacao = <Pill tom={c.status === 'repassado' ? 'ok' : 'neutro'}>{ROTULO_STATUS[c.status]}</Pill>

  return (
    <li
      id={`consignacao-${c.id}`}
      data-consignacao={c.status}
      data-destacada={destacada ? '' : undefined}
      className={`scroll-mt-24 rounded-3xl border bg-papel p-4 transition-shadow duration-500 sm:p-5 ${destacada ? 'border-grafite shadow-[0_0_0_3px_var(--color-terracota)]' : 'border-linha'}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[12px] font-semibold tracking-[0.04em] text-suave">{codigoConsignacao(c.numero)}</p>
          <p className="truncate text-[16px] font-semibold text-grafite">{nome}</p>
          <p className="break-words text-[13px] text-suave">
            Dono: {c.dono_nome}
            {c.dono_telefone && (
              <>
                <span className="hidden sm:inline"> · </span>
                <span className="block whitespace-nowrap sm:inline">{formatarTelefone(c.dono_telefone)}</span>
              </>
            )}
          </p>
        </div>
        {situacao}
      </div>

      {c.status === 'na_loja' && (
        <div className="mt-3" data-barra-prazo={Math.max(0, faltam)}>
          <div className="flex justify-between text-[12px] text-suave">
            <span>Prazo de {c.prazo_dias} dias</span>
            <span className={faltam < 0 ? 'text-loss' : faltam <= 3 ? 'text-alerta' : ''}>{faltam < 0 ? 'venceu' : faltam === 0 ? 'vence hoje' : `faltam ${faltam} ${faltam === 1 ? 'dia' : 'dias'}`}</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-vitrine">
            <div className={`h-full rounded-full ${faltam < 0 ? 'bg-loss' : faltam <= 3 ? 'bg-alerta' : 'bg-grafite'}`} style={{ width: `${Math.min(100, Math.max(4, ((c.prazo_dias - Math.max(0, faltam)) / Math.max(1, c.prazo_dias)) * 100))}%` }} />
          </div>
        </div>
      )}

      <ConsignacaoExtras c={c} mediana={mediana} />
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[13.5px]">
        {c.status === 'na_loja' && (
          <>
            <dt className="text-suave">Anúncio</dt>
            <dd className="text-right tabular-nums text-grafite">{real(c.preco_anuncio)}</dd>
            <dt className="text-suave">Mínimo do dono</dt>
            <dd className="text-right tabular-nums text-grafite">{real(c.preco_minimo)}</dd>
            <dt className="text-suave">Dono recebe / sua comissão</dt>
            <dd className="text-right tabular-nums text-grafite">
              {real(repasseConsignado(c.preco_anuncio, regra))} / <span className="text-ok">{real(sobraConsignado(c.preco_anuncio, regra))}</span>
            </dd>
            <dt className="text-suave">No site</dt>
            <dd className="text-right text-grafite">
              {c.vitrine ? (
                <Link to={`/estoque/vitrine/${c.vitrine.id}`} className="underline decoration-linha-forte underline-offset-2 hover:decoration-grafite">
                  {c.vitrine.codigo} · {STATUS_LOJA[c.vitrine.status] ?? c.vitrine.status}
                </Link>
              ) : (
                'ainda não está'
              )}
            </dd>
          </>
        )}
        {(c.status === 'vendido' || c.status === 'repassado') && (
          <>
            <dt className="text-suave">Vendido por</dt>
            <dd className="text-right tabular-nums text-grafite">{real(c.valor_venda ?? 0)}</dd>
            <dt className="text-suave">Sua comissão</dt>
            <dd className="text-right tabular-nums text-ok">{real(c.comissao ?? 0)}</dd>
            <dt className="text-suave">{c.status === 'repassado' ? `Repassado em ${dataBr(c.repassado_em)}` : 'Repasse ao dono'}</dt>
            <dd className="text-right font-medium tabular-nums text-grafite">{real(c.repasse ?? 0)}</dd>
          </>
        )}
        {c.status === 'devolvido' && (
          <>
            <dt className="text-suave">Devolvido em</dt>
            <dd className="text-right text-grafite">{dataBr(c.devolvido_em)}</dd>
          </>
        )}
      </dl>

      {aberto === 'repasse' && (
        <div className="mt-3 flex flex-wrap items-end gap-2 rounded-2xl bg-vitrine/60 p-3">
          <div className="min-w-0 flex-1">
            <Field label="Data do Pix ao dono">
              <input type="date" className={inputClass} max={hoje} value={dataRepasse} onChange={(e) => setDataRepasse(e.target.value)} aria-label="Data do repasse" />
            </Field>
          </div>
          <Button
            variant="primary"
            size="sm"
            disabled={ocupado || !dataRepasse}
            onClick={async () => {
              setOcupado(true)
              await acao(registrarRepasse(c.id, dataRepasse))
              setOcupado(false)
              setAberto(null)
            }}
          >
            Confirmar repasse de {real(c.repasse ?? 0)}
          </Button>
        </div>
      )}
      {aberto === 'preco' && (
        <div className="mt-3 space-y-2 rounded-2xl bg-vitrine/60 p-3">
          <div className="grid grid-cols-2 gap-2">
            <Field label="Anúncio (R$)">
              <input className={inputClass} inputMode="decimal" value={anuncio} onChange={(e) => setAnuncio(e.target.value)} aria-label="Novo preço de anúncio" />
            </Field>
            <Field label="Mínimo (R$)">
              <input className={inputClass} inputMode="decimal" value={minimo} onChange={(e) => setMinimo(e.target.value)} aria-label="Novo preço mínimo" />
            </Field>
          </div>
          <p className="text-[12.5px] text-suave">Mudar o preço é com o dono: combine com ele antes. O preço da Loja você muda na ficha da Loja.</p>
          <Button
            variant="primary"
            size="sm"
            disabled={ocupado}
            onClick={async () => {
              const a = lerReais(anuncio)
              const m = lerReais(minimo)
              if (!a || !m || m > a) {
                await acao(Promise.resolve({ error: 'Confira os preços: o mínimo não pode passar do anúncio.' }))
                return
              }
              setOcupado(true)
              await acao(atualizar(c.id, { preco_anuncio: a / 100, preco_minimo: m / 100 }))
              setOcupado(false)
              setAberto(null)
            }}
          >
            Salvar preços
          </Button>
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        {c.status === 'vendido' && (
          <Button variant="primary" size="sm" onClick={() => setAberto(aberto === 'repasse' ? null : 'repasse')}>
            Registrar repasse
          </Button>
        )}
        {zap && <BotaoPeq href={zap}>Avisar {primeiroNome(c.dono_nome)}</BotaoPeq>}
        <BotaoPeq onClick={() => void contrato()} disabled={gerando}>
          {gerando ? 'Gerando…' : 'Contrato'}
        </BotaoPeq>
        {c.status === 'na_loja' && (
          <>
            <BotaoPeq
              disabled={ocupado}
              onClick={async () => {
                const base = c.vence_em > hoje ? c.vence_em : hoje
                const nova = somarDias(base, c.prazo_dias)
                if (!confirm(`Renovar o prazo de ${codigoConsignacao(c.numero)} até ${dataBr(nova)}? Combine com o dono antes.`)) return
                setOcupado(true)
                await acao(atualizar(c.id, { vence_em: nova }))
                setOcupado(false)
              }}
            >
              Renovar prazo
            </BotaoPeq>
            <BotaoPeq onClick={() => setAberto(aberto === 'preco' ? null : 'preco')}>Mudar preço</BotaoPeq>
            <BotaoPeq
              perigo
              disabled={ocupado}
              onClick={async () => {
                if (!confirm(`Devolver o ${nome} para ${c.dono_nome}? Ele sai do estoque e da Loja.`)) return
                setOcupado(true)
                await acao(devolver(c.id))
                setOcupado(false)
              }}
            >
              Devolver ao dono
            </BotaoPeq>
          </>
        )}
        {c.status === 'repassado' && (
          <BotaoPeq
            disabled={ocupado}
            onClick={async () => {
              if (!confirm('Desfazer o registro do repasse? Use só se marcou por engano.')) return
              setOcupado(true)
              await acao(desfazerRepasse(c.id))
              setOcupado(false)
            }}
          >
            Desfazer repasse
          </BotaoPeq>
        )}
      </div>
    </li>
  )
}

function Regras({ regras, salvar }: { regras: RegrasConsignacao; salvar: (r: RegrasConsignacao) => Promise<{ error: string | null }> }) {
  const [aberto, setAberto] = useState(false)
  const [pct, setPct] = useState('')
  const [minima, setMinima] = useState('')
  const [prazo, setPrazo] = useState('')
  const [maxQtd, setMaxQtd] = useState('')
  const [maxValor, setMaxValor] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  function abrir() {
    setPct(String(regras.comissao_pct).replace('.', ','))
    setMinima(centavosParaCampo(Math.round(regras.comissao_minima * 100)))
    setPrazo(String(regras.prazo_dias))
    setMaxQtd(String(regras.max_aparelhos))
    setMaxValor(centavosParaCampo(Math.round(regras.max_valor * 100)))
    setMsg(null)
    setErro(null)
    setAberto(true)
  }

  return (
    <section aria-label="Regras da consignação" className={aberto ? 'rounded-3xl border border-linha bg-papel p-4 sm:p-5' : 'px-1'} data-regras-consignacao>
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 text-[12.5px] leading-snug text-suave" data-regras-linha>
          <span className="font-semibold text-grafite">Regras:</span> {String(regras.comissao_pct).replace('.', ',')}% · mínimo {real(regras.comissao_minima)} · {regras.prazo_dias} dias · {regras.max_aparelhos} aparelhos / {real(regras.max_valor)} · repasse em 1 dia útil
        </p>
        {!aberto && <BotaoPeq onClick={abrir}>Mudar</BotaoPeq>}
      </div>
      {aberto && (
        <div className="mt-3 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Comissão (%)">
              <input className={inputClass} inputMode="decimal" value={pct} onChange={(e) => setPct(e.target.value)} />
            </Field>
            <Field label="Comissão mínima (R$)">
              <input className={inputClass} inputMode="decimal" value={minima} onChange={(e) => setMinima(e.target.value)} />
            </Field>
            <Field label="Prazo (dias)">
              <input className={inputClass} inputMode="numeric" value={prazo} onChange={(e) => setPrazo(e.target.value.replace(/\D/g, '').slice(0, 3))} />
            </Field>
            <Field label="Máximo de aparelhos">
              <input className={inputClass} inputMode="numeric" value={maxQtd} onChange={(e) => setMaxQtd(e.target.value.replace(/\D/g, '').slice(0, 2))} />
            </Field>
            <Field label="Máximo somado (R$)">
              <input className={inputClass} inputMode="decimal" value={maxValor} onChange={(e) => setMaxValor(e.target.value)} />
            </Field>
          </div>
          {erro && <ErrorMessage message={erro} />}
          <div className="flex gap-2">
            <Button
              variant="primary"
              size="sm"
              disabled={ocupado}
              onClick={async () => {
                const p = Number(pct.replace(',', '.'))
                const m = lerReais(minima)
                const pz = Number(prazo)
                const q = Number(maxQtd)
                const v = lerReais(maxValor)
                if (!Number.isFinite(p) || p < 0 || p > 50 || m === null || !Number.isInteger(pz) || pz < 1 || pz > 180 || !Number.isInteger(q) || q < 1 || q > 50 || v === null) {
                  setErro('Confira: comissão de 0 a 50%, prazo de 1 a 180 dias, de 1 a 50 aparelhos.')
                  return
                }
                setOcupado(true)
                const r = await salvar({ comissao_pct: p, comissao_minima: m / 100, prazo_dias: pz, max_aparelhos: q, max_valor: v / 100 })
                setOcupado(false)
                if (r.error) setErro(r.error)
                else {
                  setAberto(false)
                  setMsg('Regras salvas. Valem para as próximas consignações.')
                }
              }}
            >
              Salvar regras
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setAberto(false)} disabled={ocupado}>
              Cancelar
            </Button>
          </div>
        </div>
      )}
      {msg && <p className="mt-2 text-[13px] text-ok">{msg}</p>}
    </section>
  )
}
