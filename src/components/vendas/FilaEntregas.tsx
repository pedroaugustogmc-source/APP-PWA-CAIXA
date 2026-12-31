import { useAoMudarDados } from '../../lib/sincronia'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { agendarEntrega, LEMBRETES_ENTREGA, lerEntregas, mensagemEntrega, mudarEntrega, quandoISO, textoQuando, type Entrega } from '../../lib/vendaExtrasApi'
import { todayISO } from '../../lib/calculations'
import type { Aparelho } from '../../types/domain'

// Fila de entregas com hora, local e lembrete (aprovada pelo Pedro, 25/12/2026, noite).
// O lembrete vira um aviso no celular (avisos programados), sozinho, no prazo escolhido.

const inputCls = 'mt-1 block w-full rounded-xl border border-linha-forte bg-papel px-3 py-2 text-[15px] text-grafite'

function linkZap(contato: string | null, texto: string): string | null {
  const d = (contato ?? '').replace(/\D/g, '')
  if (d.length < 10) return null
  return `https://wa.me/${d.length <= 11 ? `55${d}` : d}?text=${encodeURIComponent(texto)}`
}

export function FilaEntregas({ aparelhos }: { aparelhos: Aparelho[] }) {
  const [lista, setLista] = useState<Entrega[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [abrindo, setAbrindo] = useState(false)
  const [agora, setAgora] = useState(() => Date.now())

  const carregar = useCallback(async () => {
    const r = await lerEntregas()
    setLista(r.lista)
    setErro(r.erro)
  }, [])
  useAoMudarDados(carregar)
  useEffect(() => {
    void carregar()
    const t = window.setInterval(() => setAgora(Date.now()), 60_000)
    return () => window.clearInterval(t)
  }, [carregar])

  const agendadas = useMemo(() => (lista ?? []).filter((e) => e.status === 'agendada').sort((a, b) => a.quando.localeCompare(b.quando)), [lista])
  const disponiveis = aparelhos.filter((a) => a.status === 'em_estoque' || a.status === 'reservado')

  if (lista === null) return null
  return (
    <section id="entregas" className="scroll-mt-24 rounded-3xl border border-linha bg-papel p-4 sm:p-5" aria-label="Entregas agendadas" data-fila-entregas={agendadas.length}>
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <h3 className="text-[16px] font-medium text-grafite">Entregas agendadas</h3>
          <p className="text-[12.5px] text-suave">{agendadas.length ? `${agendadas.length} na fila · lembrete no celular antes de cada uma` : 'Combinou entrega com o cliente? Agende aqui e o app te lembra.'}</p>
        </div>
        {!abrindo && (
          <button type="button" onClick={() => setAbrindo(true)} className="shrink-0 rounded-full border border-linha px-3.5 py-1.5 text-[13.5px] font-medium text-grafite hover:border-linha-forte" data-agendar-entrega>
            + Agendar
          </button>
        )}
      </div>
      {erro && <p className="mt-2 text-[13px] text-loss">{erro}</p>}

      {abrindo && (
        <FormEntrega
          aparelhos={disponiveis}
          aoFechar={() => setAbrindo(false)}
          aoSalvar={async (e) => {
            const r = await agendarEntrega(e)
            if (!r.error) {
              setAbrindo(false)
              await carregar()
            }
            return r
          }}
        />
      )}

      {agendadas.length > 0 && (
        <ul className="mt-3 space-y-2">
          {agendadas.map((e) => {
            const q = textoQuando(e.quando, agora)
            const zap = linkZap(e.cliente_contato, mensagemEntrega(e))
            const aparelho = e.aparelho_id ? aparelhos.find((a) => a.id === e.aparelho_id) : null
            return (
              <li key={e.id} className={`rounded-2xl border px-3.5 py-3 ${q.atrasada ? 'border-loss/50 bg-loss/[0.05]' : q.hoje ? 'border-grafite/25 bg-creme' : 'border-linha'}`} data-entrega={e.id} data-entrega-estado={q.atrasada ? 'atrasada' : q.hoje ? 'hoje' : 'futura'}>
                <div className="flex items-baseline justify-between gap-3">
                  <p className="min-w-0 truncate text-[14.5px] font-semibold text-grafite">{e.descricao}</p>
                  <p className={`shrink-0 text-[13px] font-medium tabular-nums ${q.atrasada ? 'text-loss' : 'text-grafite'}`}>
                    {q.data} · {q.hora}
                  </p>
                </div>
                <p className="mt-0.5 text-[13px] text-suave">
                  {e.cliente_nome} · {e.local} · <span className={q.atrasada ? 'font-medium text-loss' : ''}>{q.relativo}</span>
                </p>
                {e.observacao && <p className="mt-0.5 text-[12.5px] text-suave">{e.observacao}</p>}
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  {zap && (
                    <a href={zap} target="_blank" rel="noopener noreferrer" className="text-[13px] font-medium text-terracota underline underline-offset-2" data-confirmar-entrega>
                      Confirmar no WhatsApp
                    </a>
                  )}
                  {aparelho && aparelho.status !== 'vendido' && (
                    <Link to="/vendas/nova" state={{ aparelhoId: aparelho.id }} className="text-[13px] font-medium text-grafite underline underline-offset-2" data-entrega-vender>
                      Registrar a venda
                    </Link>
                  )}
                  <button type="button" onClick={() => void mudarEntrega(e.id, { status: 'feita' }).then((r) => (r.error ? setErro(r.error) : carregar()))} className="text-[13px] font-medium text-profit underline underline-offset-2" data-entrega-feita>
                    Entregue
                  </button>
                  <button
                    type="button"
                    onClick={() => confirm(`Cancelar a entrega de ${e.cliente_nome}?`) && void mudarEntrega(e.id, { status: 'cancelada' }).then((r) => (r.error ? setErro(r.error) : carregar()))}
                    className="text-[13px] font-medium text-suave underline underline-offset-2"
                    data-entrega-cancelar
                  >
                    Cancelar
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function FormEntrega({ aparelhos, aoSalvar, aoFechar }: { aparelhos: Aparelho[]; aoSalvar: (e: Omit<Entrega, 'id' | 'status' | 'venda_id' | 'criado_em'>) => Promise<{ error: string | null }>; aoFechar: () => void }) {
  const [aparelhoId, setAparelhoId] = useState('')
  const [descricao, setDescricao] = useState('')
  const [cliente, setCliente] = useState('')
  const [contato, setContato] = useState('')
  const [dia, setDia] = useState(todayISO())
  const [hora, setHora] = useState('')
  const [local, setLocal] = useState('')
  const [lembrete, setLembrete] = useState(60)
  const [obs, setObs] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)

  function escolherAparelho(id: string) {
    setAparelhoId(id)
    const a = aparelhos.find((x) => x.id === id)
    if (a) setDescricao(a.nome.length > 120 ? a.nome.slice(0, 120) : a.nome)
  }

  async function salvar(ev: FormEvent) {
    ev.preventDefault()
    const quando = quandoISO(dia, hora)
    const faltas: string[] = []
    if (descricao.trim().length < 2) faltas.push('o aparelho')
    if (cliente.trim().length < 2) faltas.push('o nome do cliente')
    if (!quando) faltas.push('o dia e a hora')
    if (local.trim().length < 2) faltas.push('o local')
    if (faltas.length) return setErro(`Falta ${faltas.join(', ')}.`)
    if (Date.parse(quando!) < Date.now() - 60_000) return setErro('Esse horário já passou. Confira o dia e a hora.')
    setErro(null)
    setSalvando(true)
    const r = await aoSalvar({
      aparelho_id: aparelhoId || null,
      descricao: descricao.trim(),
      cliente_nome: cliente.trim(),
      cliente_contato: contato.trim() || null,
      quando: quando!,
      local: local.trim(),
      observacao: obs.trim() || null,
      lembrete_min: lembrete,
    })
    setSalvando(false)
    if (r.error) setErro(r.error)
  }

  return (
    <form onSubmit={salvar} className="mt-3 space-y-3 rounded-2xl bg-creme p-3.5" aria-label="Agendar entrega" data-form-entrega noValidate>
      <label className="block text-[13px] text-suave">
        Aparelho
        <select value={aparelhoId} onChange={(e) => escolherAparelho(e.target.value)} className={inputCls} data-entrega-aparelho>
          <option value="">Escolha do estoque (ou escreva abaixo)</option>
          {aparelhos.map((a) => (
            <option key={a.id} value={a.id}>
              {a.nome}
            </option>
          ))}
        </select>
      </label>
      {!aparelhoId && (
        <label className="block text-[13px] text-suave">
          O que vai entregar
          <input value={descricao} onChange={(e) => setDescricao(e.target.value.slice(0, 120))} placeholder="iPhone 13 128 GB Azul" className={inputCls} data-entrega-descricao />
        </label>
      )}
      <div className="grid grid-cols-2 gap-2">
        <label className="block text-[13px] text-suave">
          Cliente
          <input value={cliente} onChange={(e) => setCliente(e.target.value.slice(0, 80))} className={inputCls} data-entrega-cliente />
        </label>
        <label className="block text-[13px] text-suave">
          WhatsApp
          <input value={contato} inputMode="tel" onChange={(e) => setContato(e.target.value.slice(0, 30))} placeholder="(99) 9…" className={inputCls} data-entrega-contato />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="block text-[13px] text-suave">
          Dia
          <input type="date" value={dia} min={todayISO()} onChange={(e) => setDia(e.target.value)} className={inputCls} data-entrega-dia />
        </label>
        <label className="block text-[13px] text-suave">
          Hora
          <input type="time" value={hora} onChange={(e) => setHora(e.target.value)} className={inputCls} data-entrega-hora />
        </label>
      </div>
      <label className="block text-[13px] text-suave">
        Local (lugar público, de dia)
        <input value={local} onChange={(e) => setLocal(e.target.value.slice(0, 160))} placeholder="Shopping, praça de alimentação" className={inputCls} data-entrega-local />
      </label>
      <label className="block text-[13px] text-suave">
        Me lembrar
        <select value={lembrete} onChange={(e) => setLembrete(Number(e.target.value))} className={inputCls} data-entrega-lembrete>
          {LEMBRETES_ENTREGA.map((l) => (
            <option key={l.min} value={l.min}>
              {l.rotulo}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-[13px] text-suave">
        Observação (opcional)
        <input value={obs} onChange={(e) => setObs(e.target.value.slice(0, 300))} placeholder="Leva a caixa e a nota" className={inputCls} />
      </label>
      {erro && <p className="text-[13px] font-medium text-loss">{erro}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={salvando} className="min-h-10 flex-1 rounded-full bg-grafite px-4 text-[14px] font-medium text-creme disabled:opacity-50" data-salvar-entrega>
          {salvando ? 'Agendando…' : 'Agendar entrega'}
        </button>
        <button type="button" onClick={aoFechar} className="min-h-10 rounded-full border border-linha px-4 text-[14px] font-medium text-grafite">
          Voltar
        </button>
      </div>
    </form>
  )
}
