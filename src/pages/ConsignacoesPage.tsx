import { useEffect, useState, type ReactNode } from 'react'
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
import {
  ROTULO_STATUS,
  codigoConsignacao,
  diasAte,
  formatarTelefone,
  linkWhatsApp,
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
  const [mostrarEncerradas, setMostrarEncerradas] = useState(false)
  const [erroAcao, setErroAcao] = useState<string | null>(null)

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
  const encerradas = lista.filter((c) => c.status === 'repassado' || c.status === 'devolvido')
  const somaNaLoja = naLoja.reduce((t, c) => t + c.preco_anuncio, 0)
  const totalRepassar = aRepassar.reduce((t, c) => t + (c.repasse ?? 0), 0)
  const comissoes = lista.filter((c) => c.status === 'vendido' || c.status === 'repassado').reduce((t, c) => t + (c.comissao ?? 0), 0)

  async function acao(p: Promise<{ error: string | null }>) {
    setErroAcao(null)
    const r = await p
    if (r.error) setErroAcao(r.error)
  }

  return (
    <div className="space-y-5">
      <EstoqueSubNav />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-grafite">Consignados</h2>
          <p className="mt-1 text-[14px] leading-snug text-suave">Aparelhos de outras pessoas que você vende com comissão. Só você vê.</p>
        </div>
        <Link
          to="/estoque/consignados/nova"
          className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full bg-grafite px-4 text-[14px] font-medium text-creme hover:bg-brand-hover"
        >
          + Nova
        </Link>
      </div>

      {erro && <ErrorMessage message={erro} />}
      {erroAcao && <ErrorMessage message={erroAcao} />}

      <div className="grid grid-cols-3 gap-2" data-resumo-consignados>
        <div className="rounded-2xl border border-linha bg-papel p-3">
          <p className="text-[12px] text-suave">Na loja</p>
          <p className="text-[17px] font-semibold tabular-nums text-grafite">
            {naLoja.length} de {regras.max_aparelhos}
          </p>
          <p className="text-[12px] leading-snug tabular-nums text-suave">
            <span className="whitespace-nowrap">{real(somaNaLoja)}</span> <span className="whitespace-nowrap">de {real(regras.max_valor)}</span>
          </p>
        </div>
        <div className={`rounded-2xl border p-3 ${aRepassar.length ? 'border-alerta/40 bg-alerta/5' : 'border-linha bg-papel'}`}>
          <p className="text-[12px] text-suave">A repassar</p>
          <p className="text-[17px] font-semibold tabular-nums text-grafite">{real(totalRepassar)}</p>
          <p className="text-[12px] text-suave">{aRepassar.length} {aRepassar.length === 1 ? 'dono' : 'donos'}</p>
        </div>
        <div className="rounded-2xl border border-linha bg-papel p-3">
          <p className="text-[12px] text-suave">Comissões</p>
          <p className="text-[17px] font-semibold tabular-nums text-ok">{real(comissoes)}</p>
          <p className="text-[12px] text-suave">já vendidos</p>
        </div>
      </div>

      {lista.length === 0 && (
        <div className="rounded-3xl border border-linha bg-papel p-6 text-center">
          <p className="text-[15px] font-medium text-grafite">Nenhuma consignação ainda.</p>
          <p className="mt-1 text-[14px] text-suave">
            Quando alguém quiser que você venda o iPhone dele, toque em "+ Nova". O app confere a procedência, calcula a comissão e faz o contrato.
          </p>
        </div>
      )}

      {aRepassar.length > 0 && (
        <Grupo titulo={`A repassar ao dono (${aRepassar.length})`}>
          {aRepassar.map((c) => (
            <Cartao key={c.id} c={c} hoje={hoje} destacada={destacada === c.id} acao={acao} registrarRepasse={registrarRepasse} desfazerRepasse={desfazerRepasse} devolver={devolver} atualizar={atualizar} />
          ))}
        </Grupo>
      )}
      {naLoja.length > 0 && (
        <Grupo titulo={`Na loja (${naLoja.length})`}>
          {naLoja.map((c) => (
            <Cartao key={c.id} c={c} hoje={hoje} destacada={destacada === c.id} acao={acao} registrarRepasse={registrarRepasse} desfazerRepasse={desfazerRepasse} devolver={devolver} atualizar={atualizar} />
          ))}
        </Grupo>
      )}
      {encerradas.length > 0 && (
        <section>
          <button type="button" onClick={() => setMostrarEncerradas((m) => !m)} className="px-1 text-[13px] font-semibold uppercase tracking-[0.06em] text-suave hover:text-grafite">
            Encerradas ({encerradas.length}) {mostrarEncerradas ? '▴' : '▾'}
          </button>
          {mostrarEncerradas && (
            <ul className="mt-2.5 space-y-2.5">
              {encerradas.map((c) => (
                <Cartao key={c.id} c={c} hoje={hoje} destacada={destacada === c.id} acao={acao} registrarRepasse={registrarRepasse} desfazerRepasse={desfazerRepasse} devolver={devolver} atualizar={atualizar} />
              ))}
            </ul>
          )}
        </section>
      )}

      <Regras regras={regras} salvar={salvarRegras} />
    </div>
  )
}

function Grupo({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section aria-label={titulo}>
      <h3 className="mb-2.5 px-1 text-[13px] font-semibold uppercase tracking-[0.06em] text-suave">{titulo}</h3>
      <ul className="space-y-2.5">{children}</ul>
    </section>
  )
}

type Acoes = Pick<ReturnType<typeof useConsignacoes>, 'registrarRepasse' | 'desfazerRepasse' | 'devolver' | 'atualizar'>

function Cartao({ c, hoje, destacada, acao, registrarRepasse, desfazerRepasse, devolver, atualizar }: { c: Consignacao; hoje: string; destacada: boolean; acao: (p: Promise<{ error: string | null }>) => Promise<void> } & Acoes) {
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

      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[13.5px]">
        {c.status === 'na_loja' && (
          <>
            <dt className="text-suave">Anúncio</dt>
            <dd className="text-right tabular-nums text-grafite">{real(c.preco_anuncio)}</dd>
            <dt className="text-suave">Mínimo do dono</dt>
            <dd className="text-right tabular-nums text-grafite">{real(c.preco_minimo)}</dd>
            <dt className="text-suave">Dono recebe / sobra p/ você</dt>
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
    <section aria-label="Regras da consignação" className="rounded-3xl border border-linha bg-papel p-4 sm:p-5" data-regras-consignacao>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-[15px] font-semibold text-grafite">Regras</h3>
          <p className="mt-0.5 text-[13px] leading-snug text-suave">
            Comissão de {String(regras.comissao_pct).replace('.', ',')}% com mínimo de {real(regras.comissao_minima)} · prazo de {regras.prazo_dias} dias · até {regras.max_aparelhos} aparelhos e {real(regras.max_valor)} ao mesmo tempo · repasse em até 1 dia útil.
          </p>
        </div>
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
