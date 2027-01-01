import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { mensagemErroAmigavel } from '../lib/erros'
import { formatBRL } from '../lib/format'
import { todayISO } from '../lib/calculations'
import { previsaoCaixa, type EntradaPrevisao, type PrevisaoCaixa } from '../lib/previsaoCaixa'
import { caixaAtual, type EntradaFinanceiro } from '../lib/resumoFinanceiro'
import {
  ROTULO_ETAPA,
  cobrancasRegistradas,
  comparacoes,
  diasDeDinheiro,
  dividirRecebimento,
  etapaDaCobranca,
  guardarPrevisoes,
  juntarPrevisao,
  lerPrevisoes,
  linhaDeCobranca,
  linkWhatsApp,
  mensagemCobranca,
  proximaComparacao,
  proximoDas,
  quemPagarPrimeiro,
  retratoDaPrevisao,
  saldoCurto,
  type ContaAPagarCurta,
} from '../lib/financeiroNovo'
import { useCaixaDaLoja } from '../hooks/useCaixaDaLoja'
import { Dobra } from './AjustesNovos'
import { Button } from './Button'
import { inputClass } from './Field'

const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

/* ---------- Régua de cobrança e pagamento parcial (A receber) ---------- */

interface ContaReceberDaTela {
  id: string
  venda_id: string | null
  cliente_nome: string | null
  cliente_contato: string | null
  descricao: string
  valor: number
  data_vencimento: string | null
  status: string
  recorrente?: boolean
  observacoes: string | null
  avisar?: string[]
  created_at: string
}

export function CobrancaEParte({ conta, aoMudar }: { conta: ContaReceberDaTela; aoMudar: () => Promise<unknown> | void }) {
  const hoje = todayISO()
  const [parte, setParte] = useState<string | null>(null)
  const [novaData, setNovaData] = useState(conta.data_vencimento ?? hoje)
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const registros = cobrancasRegistradas(conta.observacoes, conta.created_at ?? hoje)
  if (conta.status !== 'pendente') return null
  const venc = conta.data_vencimento
  const etapa = venc ? etapaDaCobranca(venc, hoje) : null
  const jaHoje = registros.some((r) => r.dia === hoje)

  async function registrar() {
    const linha = linhaDeCobranca(etapa ?? 'depois', new Date())
    const { error } = await supabase
      .from('contas_receber')
      .update({ observacoes: [conta.observacoes, linha].filter(Boolean).join('\n') })
      .eq('id', conta.id)
    if (error) return setErro(mensagemErroAmigavel(error))
    await aoMudar()
  }

  async function confirmarParte() {
    const d = dividirRecebimento(Number(conta.valor), Number((parte ?? '').replace(/\./g, '').replace(',', '.')))
    if (!d) return setErro(`Digite um valor maior que zero e menor que ${formatBRL(conta.valor)}.`)
    setErro(null)
    setOcupado(true)
    const total = formatBRL(conta.valor)
    const dia = `${ddmm(hoje)}/${hoje.slice(0, 4)}`
    // Primeiro o saldo: se o segundo passo falhar, o saldo é desfeito e nada se perde.
    const novo = await supabase
      .from('contas_receber')
      .insert({
        venda_id: conta.venda_id,
        cliente_nome: conta.cliente_nome,
        cliente_contato: conta.cliente_contato,
        descricao: conta.descricao.endsWith('(saldo)') ? conta.descricao : `${conta.descricao} (saldo)`,
        valor: d.saldo,
        data_vencimento: novaData,
        status: 'pendente',
        recorrente: false,
        observacoes: `Saldo de ${total}: ${formatBRL(d.parte)} recebido em ${dia}.`,
        ...(conta.avisar ? { avisar: conta.avisar as ('7_dias' | '1_dia' | 'no_dia' | 'atrasado')[] } : {}),
      })
      .select('id')
    if (novo.error) {
      setOcupado(false)
      return setErro(mensagemErroAmigavel(novo.error))
    }
    const { error } = await supabase
      .from('contas_receber')
      .update({
        valor: d.parte,
        status: 'quitada',
        data_recebimento: hoje,
        observacoes: [conta.observacoes, `Recebimento parcial em ${dia}: o total era ${total}.`].filter(Boolean).join('\n'),
      })
      .eq('id', conta.id)
    if (error) {
      const id = novo.data?.[0]?.id
      if (id) await supabase.from('contas_receber').delete().eq('id', id)
      setOcupado(false)
      return setErro(mensagemErroAmigavel(error))
    }
    setOcupado(false)
    setParte(null)
    await aoMudar()
  }

  return (
    <div className="mt-2" data-cobranca>
      <div className="flex flex-wrap items-center gap-2">
        {venc && (etapa || venc < hoje) && (
          <a
            href={linkWhatsApp(conta.cliente_contato, mensagemCobranca(etapa ?? 'depois', { ...conta, data_vencimento: venc }))}
            target="_blank"
            rel="noreferrer"
            onClick={() => void registrar()}
            className="inline-flex min-h-9 items-center rounded-full border border-linha-forte px-3 text-[13px] font-medium text-grafite hover:border-grafite"
          >
            {jaHoje ? 'Cobrar de novo' : `Cobrar (${ROTULO_ETAPA[etapa ?? 'depois']})`}
          </a>
        )}
        {!conta.recorrente && parte === null && (
          <button type="button" className="inline-flex min-h-9 items-center px-1 text-[13px] text-suave underline-offset-2 hover:text-grafite hover:underline" onClick={() => setParte('')}>
            Recebi só uma parte
          </button>
        )}
      </div>
      {parte !== null && (
        <div className="mt-2 rounded-2xl bg-vitrine p-3" data-parte>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-[12.5px] text-suave">
              Quanto entrou (R$)
              <input inputMode="decimal" className={`${inputClass} mt-1 tabular-nums`} value={parte} onChange={(e) => setParte(e.target.value)} />
            </label>
            <label className="text-[12.5px] text-suave">
              O resto fica para
              <input type="date" className={`${inputClass} mt-1`} value={novaData} onChange={(e) => setNovaData(e.target.value)} />
            </label>
          </div>
          <div className="mt-2 flex gap-2">
            <Button size="sm" variant="primary" disabled={ocupado || !novaData} onClick={() => void confirmarParte()}>
              {ocupado ? 'Guardando…' : 'Confirmar'}
            </Button>
            <Button size="sm" disabled={ocupado} onClick={() => (setParte(null), setErro(null))}>
              Voltar
            </Button>
          </div>
        </div>
      )}
      {erro && <p className="mt-1 text-[13px] text-loss">{erro}</p>}
      {registros.length > 0 && (
        <ul className="mt-1.5 space-y-0.5 text-[12px] text-suave" data-registro-cobranca>
          {registros.slice(-3).map((r, i) => (
            <li key={i}>{r.texto}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

/* ---------- Quem pagar primeiro (A pagar) ---------- */

export function QuemPagarPrimeiro({ contas }: { contas: ContaAPagarCurta[] }) {
  const pendentes = contas.filter((c) => c.status === 'pendente')
  const caixa = useCaixaDaLoja(`${pendentes.length}:${pendentes.reduce((t, c) => t + Number(c.valor), 0)}`)
  if (caixa === undefined || caixa === null) return null
  const r = quemPagarPrimeiro(contas, todayISO(), caixa)
  if (r.falta <= 0) return null
  return (
    <section className="mb-4 rounded-3xl border border-alerta/40 bg-papel p-5" data-quem-pagar>
      <h3 className="text-[16px] font-semibold text-grafite">Quem pagar primeiro</h3>
      <p className="mt-1 text-[13.5px] text-suave">
        O caixa ({formatBRL(caixa)}) não cobre as contas atrasadas e dos próximos 7 dias ({formatBRL(r.total)}). Faltam {formatBRL(r.falta)}.
      </p>
      <ol className="mt-2 divide-y divide-linha">
        {r.ordem.map((o, i) => (
          <li key={o.id} className="flex items-start justify-between gap-3 py-2.5">
            <div className="min-w-0">
              <p className="text-[14.5px] font-medium text-grafite">
                {i + 1}. {o.descricao}
              </p>
              <p className="text-[12.5px] text-suave">{o.motivo}</p>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-[14px] font-semibold tabular-nums text-grafite">{formatBRL(o.valor)}</p>
              <p className={`text-[12px] ${o.cabe ? 'text-profit' : 'text-loss'}`}>{o.cabe ? 'cabe no caixa' : 'não cabe'}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}

/* ---------- Previsto contra o que aconteceu (Resumo) ---------- */

export function PrevistoRealizado({ entrada, p, hoje, pronto }: { entrada: EntradaFinanceiro; p: PrevisaoCaixa; hoje: string; pronto: boolean }) {
  const [lista, setLista] = useState(lerPrevisoes)
  useEffect(() => {
    if (!pronto) return
    const nova = juntarPrevisao(lerPrevisoes(), retratoDaPrevisao(p))
    guardarPrevisoes(nova)
    setLista(nova)
  }, [p, pronto])
  const feitas = comparacoes(lista, hoje, (dia) => caixaAtual(entrada, dia)?.saldo.toNumber() ?? null)
  const proxima = proximaComparacao(lista, hoje)
  return (
    <Dobra titulo="Previsto contra o que aconteceu" marca="data-previsto-real">
      {feitas.length === 0 ? (
        <p className="text-[13.5px] leading-snug text-suave">
          A previsão de hoje fica guardada neste aparelho. {proxima ? `A primeira comparação aparece em ${ddmm(proxima)}.` : 'A primeira comparação aparece em 7 dias.'}
        </p>
      ) : (
        <ul className="divide-y divide-linha">
          {feitas.map((c) => (
            <li key={c.dia} className="py-2.5">
              <p className="text-[14px] font-medium text-grafite">
                {ddmm(c.dia)}: caixa de {formatBRL(c.real)}
              </p>
              <p className="text-[12.5px] text-suave">
                Em {ddmm(c.feita)} a previsão era {formatBRL(c.vendendo)} vendendo e {formatBRL(c.semVender)} sem vender.
              </p>
            </li>
          ))}
        </ul>
      )}
    </Dobra>
  )
}

/* ---------- Calendário do dinheiro (Resumo) ---------- */

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

export function CalendarioDinheiro({ base }: { base: Omit<EntradaPrevisao, 'dias'> }) {
  const p = useMemo(() => previsaoCaixa({ ...base, dias: 61 }), [base])
  const dias = useMemo(() => diasDeDinheiro(p), [p])
  const meses = useMemo(() => [...new Set([...dias.keys()].map((d) => d.slice(0, 7)))], [dias])
  const [indice, setIndice] = useState(0)
  const [escolhido, setEscolhido] = useState(base.hoje)
  const mes = meses[Math.min(indice, meses.length - 1)]!
  const ano = +mes.slice(0, 4)
  const m = +mes.slice(5, 7)
  const vazias = new Date(ano, m - 1, 1).getDay()
  const ultimo = new Date(ano, m, 0).getDate()
  const dia = dias.get(escolhido)
  return (
    <Dobra titulo="Calendário do dinheiro" marca="data-calendario-dinheiro">
      <div className="mb-2 flex items-center justify-between">
        <Button size="sm" disabled={indice === 0} onClick={() => setIndice(indice - 1)} aria-label="Mês anterior">
          ‹
        </Button>
        <p className="text-[14.5px] font-semibold capitalize text-grafite">
          {MESES[m - 1]} de {ano}
        </p>
        <Button size="sm" disabled={indice >= meses.length - 1} onClick={() => setIndice(indice + 1)} aria-label="Próximo mês">
          ›
        </Button>
      </div>
      <div className="grid grid-cols-7 text-center">
        {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((s, i) => (
          <span key={i} className="pb-1 text-[11.5px] font-semibold text-suave">
            {s}
          </span>
        ))}
        {Array.from({ length: vazias }, (_, i) => (
          <span key={`v${i}`} />
        ))}
        {Array.from({ length: ultimo }, (_, i) => {
          const iso = `${mes}-${String(i + 1).padStart(2, '0')}`
          const d = dias.get(iso)
          return (
            <button
              key={iso}
              type="button"
              disabled={!d}
              onClick={() => setEscolhido(iso)}
              aria-pressed={escolhido === iso}
              data-dia-dinheiro={iso}
              className={`flex min-h-12 flex-col items-center justify-center rounded-xl ${escolhido === iso ? 'bg-vitrine ring-1 ring-grafite' : ''} disabled:opacity-35`}
            >
              <span className="text-[13px] tabular-nums text-grafite">{i + 1}</span>
              <span className={`text-[10.5px] tabular-nums ${d && d.saldo < 0 ? 'font-semibold text-loss' : 'text-suave'}`}>{d ? saldoCurto(d.saldo) : ' '}</span>
              <span className={`h-1 w-1 rounded-full ${d?.movimentos.length ? 'bg-terracota' : ''}`} aria-hidden="true" />
            </button>
          )
        })}
      </div>
      {dia && (
        <div className="mt-3 rounded-2xl bg-vitrine p-3" data-dia-escolhido>
          <p className="text-[13.5px] font-semibold text-grafite">
            {ddmm(dia.dia)}: saldo previsto {formatBRL(dia.saldo)}
          </p>
          <p className="text-[12.5px] text-suave">Vendendo no seu ritmo: {formatBRL(dia.comVendas)}</p>
          {dia.movimentos.length === 0 ? (
            <p className="mt-1 text-[12.5px] text-suave">Nada marcado neste dia.</p>
          ) : (
            <ul className="mt-1.5 space-y-1 text-[13px]">
              {dia.movimentos.map((x, i) => (
                <li key={i} className="flex justify-between gap-3">
                  <span className="truncate text-grafite">{x.descricao}</span>
                  <span className={`shrink-0 tabular-nums ${x.valor < 0 ? 'text-loss' : 'text-profit'}`}>
                    {x.valor < 0 ? '− ' : '+ '}
                    {formatBRL(Math.abs(x.valor))}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <p className="mt-2 text-[12px] text-suave">Número embaixo do dia: saldo previsto sem vender nada. Ponto: tem conta, recebimento ou repasse.</p>
    </Dobra>
  )
}

/* ---------- DAS do MEI como conta fixa (Resumo) ---------- */

export function DasMei({
  meiAbertoEm,
  contas,
  criar,
}: {
  meiAbertoEm: string | null
  contas: { descricao: string; recorrente?: boolean | null; status: string }[]
  criar: (i: {
    fornecedor_id: null
    descricao: string
    categoria: string
    valor: number
    data_vencimento: string
    recorrente: boolean
    observacoes: string
  }) => Promise<{ error: string | null }>
}) {
  const [valor, setValor] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  if (!meiAbertoEm) return null
  const jaTem = contas.some((c) => c.recorrente && c.status !== 'cancelada' && /\bDAS\b/i.test(c.descricao))
  const d = proximoDas(todayISO(), meiAbertoEm)
  const digitado = valor ?? d.valor.toFixed(2).replace('.', ',')

  async function lancar() {
    const v = Number(digitado.replace(/\./g, '').replace(',', '.'))
    if (!(v > 0)) return setErro('Digite o valor da guia.')
    setOcupado(true)
    const r = await criar({
      fornecedor_id: null,
      descricao: 'DAS do MEI',
      categoria: 'Contador e impostos',
      valor: v,
      data_vencimento: d.vencimento,
      recorrente: true,
      observacoes: 'Guia mensal do MEI. Confira o valor no boleto.',
    })
    setOcupado(false)
    setErro(r.error)
  }

  return (
    <section className="rounded-3xl border border-linha bg-papel p-5" data-das-mei>
      <h3 className="text-[16px] font-medium text-grafite">DAS do MEI</h3>
      {jaTem ? (
        <p className="mt-1 text-[13.5px] text-suave">Já está em A pagar como conta fixa.</p>
      ) : (
        <>
          <p className="mt-1 text-[13.5px] leading-snug text-suave">
            A guia da competência {d.competencia} vence em {ddmm(d.vencimento)}. Valor de comércio para quem só vende; confira no boleto antes de lançar.
          </p>
          <div className="mt-2 flex items-end gap-2">
            <label className="flex-1 text-[12.5px] text-suave">
              Valor (R$)
              <input inputMode="decimal" className={`${inputClass} mt-1 tabular-nums`} value={digitado} onChange={(e) => setValor(e.target.value)} />
            </label>
            <Button variant="primary" disabled={ocupado} onClick={() => void lancar()}>
              Lançar todo mês
            </Button>
          </div>
        </>
      )}
      {erro && <p className="mt-1 text-[13px] text-loss">{erro}</p>}
    </section>
  )
}
