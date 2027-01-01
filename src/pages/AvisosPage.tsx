import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { manterReserva, mudarPreco, salvarAparelhoVitrine } from '../lib/vitrineApi'
import { LoadingSpinner } from '../components/LoadingSpinner'
import { ErrorMessage } from '../components/ErrorMessage'
import { Modal } from '../components/Modal'
import { Field, inputClass } from '../components/Field'
import { DateInput } from '../components/DateInput'
import { Button } from '../components/Button'
import { usePushNotifications } from '../hooks/usePushNotifications'
import { GuiaLiberarNotificacoes } from '../components/GuiaLiberarNotificacoes'
import { useAvisos, type NovoAviso } from '../hooks/useAvisos'
import {
  AREAS,
  ROTULO_AREA,
  ROTULO_REPETICAO,
  dataHora,
  reaisCurto,
  tempoRelativo,
  type AreaAviso,
  type AvisoPlataforma,
  type AvisoProgramado,
  type RepeticaoAviso,
} from '../lib/avisosPlataforma'
import {
  ASSUNTOS,
  ROTULO_ASSUNTO,
  assuntoDoAviso,
  frasePorAssunto,
  guardarPrefResumo,
  lerPrefResumo,
  mostrarResumo,
  type Assunto,
} from '../lib/avisosExtras'
import { supabase } from '../lib/supabase'
import { mensagemErroAmigavel } from '../lib/erros'
import { todayISO } from '../lib/calculations'
import { hojeNaLoja } from '../lib/avisosPlataforma'

type Filtro = 'todos' | Assunto

const COR_NIVEL: Record<AvisoPlataforma['nivel'], string> = {
  urgente: 'bg-terracota',
  atencao: 'bg-alerta',
  info: 'bg-linha-forte',
}

const PESO_NIVEL: Record<AvisoPlataforma['nivel'], number> = { urgente: 0, atencao: 1, info: 2 }

/**
 * Aba Avisos (pedido do Pedro, 24/12/2026): o que pede atenção na plataforma,
 * separado por área, mais os avisos que ele mesmo programa e que chegam no celular.
 */
export function AvisosPage() {
  const s = useAvisos()
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [editando, setEditando] = useState<AvisoProgramado | 'novo' | null>(null)
  const [mensagem, setMensagem] = useState<string | null>(null)
  const [erroAcao, setErroAcao] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [baixando, setBaixando] = useState<NonNullable<AvisoPlataforma['baixa']> | null>(null)

  async function confirmarBaixa(b: NonNullable<AvisoPlataforma['baixa']>) {
    if (b.sugerido === null) return
    setErroAcao(null)
    setMensagem(null)
    setOcupado(true)
    const res = await mudarPreco(b.vitrineId, b.sugerido)
    setOcupado(false)
    setBaixando(null)
    if (res.erro) return setErroAcao(res.erro)
    setMensagem(`Preço do ${b.codigo} baixado para ${reaisCurto(b.sugerido)}.`)
    await s.recarregar()
  }
  const navigate = useNavigate()
  const agora = Date.now()
  const [pref, setPref] = useState(lerPrefResumo)
  const salvarPref = (p: typeof pref) => {
    guardarPrefResumo(p)
    setPref(p)
  }

  async function quitar(c: NonNullable<AvisoPlataforma['conta']>) {
    const pagar = c.tipo === 'pagar'
    if (!window.confirm(`${pagar ? 'Marcar como paga' : 'Marcar como recebida'} hoje: ${c.descricao}, ${reaisCurto(Math.round(c.valor * 100))}?`)) return
    setErroAcao(null)
    setMensagem(null)
    setOcupado(true)
    // Os mesmos campos das telas de Pagar e Receber.
    const { error } = pagar
      ? await supabase.from('contas_pagar').update({ status: 'quitada', data_pagamento: todayISO() }).eq('id', c.id)
      : await supabase.from('contas_receber').update({ status: 'quitada', data_recebimento: todayISO() }).eq('id', c.id)
    setOcupado(false)
    if (error) return setErroAcao(mensagemErroAmigavel(error))
    setMensagem(pagar ? 'Conta marcada como paga.' : 'Conta marcada como recebida.')
    await s.recarregar()
  }

  async function acaoReserva(r: NonNullable<AvisoPlataforma['reserva']>, tipo: 'disponivel' | 'manter') {
    setErroAcao(null)
    setMensagem(null)
    setOcupado(true)
    const res = tipo === 'disponivel' ? await salvarAparelhoVitrine(r.vitrineId, { status: 'disponivel' }) : await manterReserva(r.vitrineId)
    setOcupado(false)
    if (res.erro) return setErroAcao(res.erro)
    setMensagem(tipo === 'disponivel' ? `${r.codigo} voltou para disponível.` : `Reserva do ${r.codigo} mantida por mais 24 horas.`)
    await s.recarregar()
  }

  const porAssunto = useMemo(() => {
    const m = new Map<Assunto, AvisoPlataforma[]>()
    for (const a of ASSUNTOS) m.set(a, [])
    for (const a of s.avisos) m.get(assuntoDoAviso(a))!.push(a)
    for (const lista of m.values()) lista.sort((x, y) => PESO_NIVEL[x.nivel] - PESO_NIVEL[y.nivel])
    return m
  }, [s.avisos])
  const urgentes = s.avisos.filter((a) => a.nivel === 'urgente').length
  const futuros = s.programados.filter((p) => Date.parse(p.quando) > agora)
  const visiveis = filtro === 'todos' ? ASSUNTOS : [filtro]
  const horaAgora = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Araguaina', hour: '2-digit', minute: '2-digit' }).format(agora)
  const resumoNaTela = !s.carregando && s.avisos.length > 0 && mostrarResumo(pref, hojeNaLoja(agora), horaAgora)

  async function marcarFeito(a: AvisoPlataforma) {
    setErroAcao(null)
    const p = s.programados.find((x) => x.id === a.programadoId)
    if (!p) return
    const r = await s.feito(p)
    if (r.error) setErroAcao(r.error)
    else setMensagem(p.repetir === 'nunca' ? 'Aviso concluído.' : `Feito. Ele volta ${ROTULO_REPETICAO[p.repetir].toLowerCase()}.`)
  }

  async function apagar(p: AvisoProgramado) {
    if (!window.confirm(`Excluir o aviso "${p.titulo}"?`)) return
    setErroAcao(null)
    const r = await s.apagar(p.id)
    if (r.error) setErroAcao(r.error)
    else setMensagem('Aviso excluído.')
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-grafite">Avisos</h2>
          <p className="mt-1 text-[14px] text-suave">
            {s.carregando
              ? 'O que pede sua atenção agora, separado por área.'
              : s.avisos.length === 0
                ? 'Tudo em dia. Nenhum aviso agora.'
                : `${s.avisos.length} ${s.avisos.length === 1 ? 'aviso' : 'avisos'}${urgentes > 0 ? ` · ${urgentes} ${urgentes === 1 ? 'pede' : 'pedem'} ação primeiro` : ''}`}
          </p>
        </div>
        <Button variant="primary" className="shrink-0 whitespace-nowrap" onClick={() => setEditando('novo')}>
          + Programar aviso
        </Button>
      </div>

      {(s.erro || erroAcao) && <ErrorMessage message={(erroAcao || s.erro)!} />}
      {mensagem && (
        <p role="status" className="rounded-2xl border border-ok/30 bg-ok/5 px-4 py-3 text-[14px] text-ok">
          {mensagem}
        </p>
      )}

      <div className="-mx-4 overflow-x-auto px-4">
        <div className="flex w-max gap-2" role="group" aria-label="Área dos avisos">
          {(['todos', ...ASSUNTOS.filter((a) => porAssunto.get(a)!.length > 0 || a === filtro)] as Filtro[]).map((f) => {
            const n = f === 'todos' ? s.avisos.length : porAssunto.get(f)!.length
            return (
              <button
                key={f}
                type="button"
                aria-pressed={filtro === f}
                onClick={() => setFiltro(f)}
                className={`inline-flex h-10 items-center gap-2 rounded-full border px-4 text-[14px] font-medium transition-colors ${
                  filtro === f ? 'border-grafite bg-grafite text-creme' : 'border-linha bg-papel text-suave hover:text-grafite'
                }`}
              >
                {f === 'todos' ? 'Todos' : ROTULO_ASSUNTO[f]}
                <span className={`tabular-nums ${filtro === f ? 'text-creme/80' : 'text-suave'}`}>({n})</span>
              </button>
            )
          })}
        </div>
      </div>

      {s.carregando ? (
        <LoadingSpinner />
      ) : (
        <>
          {resumoNaTela && (
            <section className="rounded-3xl bg-grafite p-5 text-creme" data-resumo-dia>
              <h3 className="text-[16px] font-semibold">Resumo de hoje</h3>
              <p className="mt-1 text-[14px] text-creme/80">{frasePorAssunto(s.avisos)}</p>
              <ul className="mt-2 space-y-1 text-[14px]">
                {[...s.avisos]
                  .sort((x, y) => PESO_NIVEL[x.nivel] - PESO_NIVEL[y.nivel])
                  .slice(0, 3)
                  .map((a) => (
                    <li key={a.chave}>{a.titulo}</li>
                  ))}
              </ul>
              <button type="button" className="mt-3 inline-flex min-h-9 items-center rounded-full border border-creme/40 px-3 text-[13px] font-medium" onClick={() => salvarPref({ ...pref, visto: hojeNaLoja(agora) })}>
                Entendi
              </button>
            </section>
          )}

          {visiveis.every((a) => porAssunto.get(a)!.length === 0) && (
            <p className="rounded-3xl border border-linha bg-papel p-5 text-[15px] text-suave">
              {filtro === 'todos' ? 'Tudo em dia por aqui. Nenhum aviso agora.' : `Nenhum aviso de ${ROTULO_ASSUNTO[filtro].toLowerCase()} agora.`}
            </p>
          )}

          {visiveis.map((area) => {
            const itens = porAssunto.get(area)!
            if (itens.length === 0) return null
            return (
              <section key={area} aria-labelledby={`area-${area}`} className="space-y-2.5">
                <h3 id={`area-${area}`} className="px-1 text-[13px] font-semibold uppercase tracking-[0.06em] text-suave">
                  {ROTULO_ASSUNTO[area]} ({itens.length})
                </h3>
                <ul className="divide-y divide-linha overflow-hidden rounded-3xl border border-linha bg-papel">
                  {itens.map((a) => (
                    <li key={a.chave} className="px-4 py-4">
                      <div className="flex gap-3">
                        <span className={`mt-[7px] size-2.5 shrink-0 rounded-full ${COR_NIVEL[a.nivel]}`} aria-hidden="true" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline justify-between gap-3">
                            <p className="text-[15.5px] font-medium leading-snug text-grafite">{a.titulo}</p>
                            {(() => {
                              const quando = tempoRelativo(a.quando, agora)
                              return quando !== 'agora' && !a.texto.includes(quando) && !/^(incompleto|sem-imei|prazo|data-forte|concentrado|oportunidade)/.test(a.chave) ? <span className="shrink-0 text-[12.5px] text-suave">{quando}</span> : null
                            })()}
                          </div>
                          <p className="mt-1 text-[14px] leading-snug text-suave">{a.texto}</p>
                          {a.baixa && (
                            <div className="mt-3 flex flex-wrap gap-2">
                              {a.baixa.sugerido !== null && (
                                <Button size="sm" disabled={ocupado} onClick={() => setBaixando(a.baixa!)}>
                                  Baixar para {reaisCurto(a.baixa.sugerido)}
                                </Button>
                              )}
                              <Link
                                to={`/estoque/vitrine/${a.baixa.vitrineId}`}
                                className="inline-flex min-h-9 items-center rounded-full border border-slate-300 px-3 text-[13px] font-medium text-slate-700 hover:border-slate-400 hover:bg-slate-50"
                              >
                                {a.baixa.sugerido !== null ? 'Outro preço' : 'Editar'}
                              </Link>
                            </div>
                          )}
                          {a.reserva && (
                            <div className="mt-3 flex flex-wrap gap-2">
                              <Button size="sm" disabled={ocupado} onClick={() => void acaoReserva(a.reserva!, 'disponivel')}>
                                Voltar para disponível
                              </Button>
                              <Button size="sm" disabled={ocupado} onClick={() => navigate('/vendas/nova', { state: { aparelhoId: a.reserva!.aparelhoId } })}>
                                Vendido
                              </Button>
                              <Button size="sm" disabled={ocupado} onClick={() => void acaoReserva(a.reserva!, 'manter')}>
                                Manter reservado
                              </Button>
                            </div>
                          )}
                          {(
                            <div className="mt-3 flex flex-wrap items-center gap-2">
                              {a.conta && (
                                <Button size="sm" variant="primary" disabled={ocupado} onClick={() => void quitar(a.conta!)}>
                                  {a.conta.tipo === 'pagar' ? 'Marcar como paga' : 'Recebi'}
                                </Button>
                              )}
                              {a.externo && (
                                <a
                                  href={a.externo.href}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex min-h-9 items-center rounded-full bg-grafite px-3 text-[13px] font-medium text-creme hover:bg-grafite/90"
                                >
                                  {a.externo.rotulo}
                                </a>
                              )}
                              {a.programadoId && (
                                <Button size="sm" variant="primary" onClick={() => void marcarFeito(a)}>
                                  Feito
                                </Button>
                              )}
                              {a.link && (
                                <Link
                                  to={a.link}
                                  className="inline-flex min-h-9 items-center rounded-full border border-slate-300 px-3 text-[13px] font-medium text-slate-700 hover:border-slate-400 hover:bg-slate-50"
                                >
                                  {a.rotuloLink ?? 'Abrir'}
                                </Link>
                              )}
                              {a.programadoId && a.repetir && a.repetir !== 'nunca' && (
                                <span className="inline-flex min-h-9 items-center text-[12.5px] text-suave">Repete: {ROTULO_REPETICAO[a.repetir].toLowerCase()}</span>
                              )}
                              <button type="button" className="inline-flex min-h-9 items-center px-1 text-[12.5px] text-suave underline-offset-2 hover:text-grafite hover:underline" onClick={() => s.adiar(a.chave)}>
                                Lembrar amanhã
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )
          })}

          {futuros.length > 0 && (
            <section aria-labelledby="programados" className="space-y-2.5">
              <h3 id="programados" className="px-1 text-[13px] font-semibold uppercase tracking-[0.06em] text-suave">
                Agendados por você ({futuros.length})
              </h3>
              <ul className="divide-y divide-linha rounded-3xl border border-linha bg-papel px-4">
                {futuros.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-[15px] font-medium text-grafite">{p.titulo}</p>
                      <p className="text-[13px] text-suave">
                        {dataHora(p.quando)} · {ROTULO_AREA[p.area]}
                        {p.repetir !== 'nunca' && ` · ${ROTULO_REPETICAO[p.repetir].toLowerCase()}`}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-1.5">
                      <Button size="sm" onClick={() => setEditando(p)}>
                        Editar
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => void apagar(p)} aria-label={`Excluir ${p.titulo}`}>
                        Excluir
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {s.adiados.length > 0 && (
            <Recolhido titulo={`Adiados para amanhã (${s.adiados.length})`}>
              {s.adiados.map((a) => (
                <li key={a.chave} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="min-w-0 text-[14px] text-grafite">{a.titulo}</span>
                  <Button size="sm" onClick={() => s.acordar(a.chave)}>
                    Trazer de volta
                  </Button>
                </li>
              ))}
            </Recolhido>
          )}

          {s.historico.length > 0 && (
            <Recolhido titulo={`Resolvidos neste aparelho (${s.historico.length})`}>
              {s.historico.slice(0, 30).map((h) => (
                <li key={h.chave + h.quando} className="py-2.5">
                  <p className="text-[14px] text-grafite">{h.titulo}</p>
                  <p className="text-[12.5px] text-suave">
                    Saiu da lista em {dataHora(h.quando)} · {h.texto}
                  </p>
                </li>
              ))}
            </Recolhido>
          )}

          <Recolhido titulo={pref.hora ? `Resumo do dia: a partir das ${pref.hora}` : 'Resumo do dia: desligado'}>
            <li className="py-2.5">
              <label className="flex items-center justify-between gap-3 text-[14px] text-grafite">
                Mostrar a partir de
                <select className={`${inputClass} max-w-40`} value={pref.hora} onChange={(ev) => salvarPref({ hora: ev.target.value, visto: '' })}>
                  <option value="">Desligado</option>
                  {['07:00', '08:00', '09:00', '12:00', '18:00', '20:00'].map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </label>
              <p className="mt-2 text-[12.5px] leading-snug text-suave">Aparece aqui dentro quando você abre os Avisos. No celular com o app fechado, esse resumo ainda não chega.</p>
            </li>
          </Recolhido>

          <NotificacoesNoCelular />

        </>
      )}

      {baixando && baixando.sugerido !== null && (
        <Modal title="Baixar o preço" onClose={() => setBaixando(null)}>
          <div className="space-y-4">
            <p className="text-[14.5px] text-suave">
              <span className="font-medium text-grafite">{baixando.codigo}</span> · {baixando.nome}
            </p>
            <p className="text-[17px] leading-snug text-grafite">
              Tem certeza que quer baixar de <span className="font-medium">{reaisCurto(baixando.atual)}</span> para{' '}
              <span className="font-semibold text-terracota">{reaisCurto(baixando.sugerido)}</span>?
            </p>
            <div className="rounded-xl bg-vitrine px-3.5 py-3 text-[14px] leading-relaxed text-grafite">
              <p>O preço muda na loja na hora.</p>
              <p className="mt-1">
                O anúncio passa a mostrar: <span className="text-suave line-through">{reaisCurto(baixando.atual)}</span>{' '}
                <span className="font-medium text-terracota">{reaisCurto(baixando.sugerido)}</span>
              </p>
              {baixando.lucro !== null && (
                <p className={`mt-1 ${baixando.lucro < baixando.lucroMinimo ? 'text-alerta' : ''}`}>
                  Seu lucro fica em {reaisCurto(baixando.lucro)}
                  {baixando.lucro < baixando.lucroMinimo ? `, abaixo do mínimo de ${reaisCurto(baixando.lucroMinimo)}.` : '.'}
                </p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button onClick={() => setBaixando(null)} disabled={ocupado}>
                Não, voltar
              </Button>
              <Button variant="primary" disabled={ocupado} onClick={() => void confirmarBaixa(baixando)}>
                {ocupado ? 'Baixando…' : 'Sim, baixar'}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {editando && (
        <FormAviso
          inicial={editando === 'novo' ? null : editando}
          aoFechar={() => setEditando(null)}
          aoSalvar={async (dados) => {
            const r = editando === 'novo' ? await s.criar(dados) : await s.editar(editando.id, dados)
            if (!r.error) {
              setEditando(null)
              setMensagem(`Aviso programado para ${dataHora(dados.quando)}.`)
            }
            return r
          }}
        />
      )}
    </div>
  )
}

function Recolhido({ titulo, children }: { titulo: string; children: ReactNode }) {
  const [aberto, setAberto] = useState(false)
  return (
    <details className="group rounded-3xl border border-linha bg-papel px-4" onToggle={(ev) => setAberto(ev.currentTarget.open)}>
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 text-[14.5px] font-medium text-grafite [&::-webkit-details-marker]:hidden">
        {titulo}
        <span aria-hidden="true" className="text-suave transition-transform group-open:rotate-180">
          ▾
        </span>
      </summary>
      {aberto && <ul className="divide-y divide-linha border-t border-linha">{children}</ul>}
    </details>
  )
}

/* ---------- Ligar as notificações neste celular ---------- */

function NotificacoesNoCelular() {
  const { suporte, ativo, carregando, processando, erro, negada, ativar, desativar, enviarTeste, tentarDeNovo } = usePushNotifications()
  const [teste, setTeste] = useState<string | null>(null)

  return (
    <section aria-labelledby="no-celular" className="rounded-3xl border border-linha bg-papel p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 id="no-celular" className="text-[16px] font-semibold text-grafite">
            Notificações no celular
          </h3>
          <p className="mt-0.5 text-[13.5px] leading-snug text-suave">
            {carregando
              ? 'Verificando este aparelho…'
              : suporte === 'suportado' && ativo
                ? 'Ligadas neste aparelho. Chegam mesmo com o app fechado.'
                : negada
                  ? 'Bloqueadas neste aparelho. Veja como liberar.'
                  : 'Ligue para receber os avisos mesmo com o app fechado.'}
          </p>
        </div>
        {!carregando && suporte === 'suportado' && !(negada && !ativo) && (
          <Button size="sm" variant={ativo ? 'secondary' : 'primary'} disabled={processando} onClick={ativo ? desativar : ativar}>
            {ativo ? 'Desligar' : 'Ligar'}
          </Button>
        )}
      </div>

      {!carregando && suporte === 'suportado' && negada && !ativo && (
        <GuiaLiberarNotificacoes processando={processando} onTentarDeNovo={() => void tentarDeNovo()} />
      )}

      {!carregando && suporte === 'ios_precisa_instalar' && (
        <p className="mt-3 rounded-2xl bg-vitrine px-4 py-3 text-[13.5px] leading-snug text-grafite">
          No iPhone, as notificações só funcionam com o app instalado: abra este site no <strong className="font-semibold">Safari</strong>, toque em{' '}
          <strong className="font-semibold">Compartilhar</strong> (o quadrado com a seta) e depois em{' '}
          <strong className="font-semibold">Adicionar à Tela de Início</strong>. Abra pelo ícone novo e volte aqui para ligar.
        </p>
      )}
      {!carregando && suporte === 'nao_suportado' && <p className="mt-3 text-[13.5px] text-suave">Este navegador não recebe notificações. No celular, use o app instalado.</p>}

      <details className="group mt-3">
        <summary className="inline-flex min-h-9 cursor-pointer list-none items-center gap-1.5 text-[13.5px] font-medium text-grafite [&::-webkit-details-marker]:hidden">
          O que chega no celular
          <span aria-hidden="true" className="text-suave transition-transform group-open:rotate-180">
            ▾
          </span>
        </summary>
        <ul className="mt-1 space-y-1 text-[13px] leading-snug text-suave">
          <li>Contas a pagar: 3 dias antes, no dia e se atrasar (às 9h).</li>
          <li>Dia de receber e recebimento atrasado (às 9h).</li>
          <li>Aparelho parado no estoque (1 vez por semana).</li>
          <li>Cliente pediu aviso de um modelo na loja (na hora).</li>
          <li>Os avisos que você programar (na hora marcada).</li>
        </ul>
      </details>

      {!carregando && suporte === 'suportado' && ativo && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button
            size="sm"
            disabled={processando}
            onClick={async () => {
              setTeste(null)
              const r = await enviarTeste()
              if (!r.error) setTeste('Teste enviado. Deve chegar em instantes.')
            }}
          >
            Mandar um teste
          </Button>
          {teste && <span className="text-[13px] text-ok">{teste}</span>}
        </div>
      )}
      {erro && (
        <div className="mt-3">
          <ErrorMessage message={erro} />
        </div>
      )}
    </section>
  )
}

/* ---------- Criar ou editar um aviso programado ---------- */

function paraCampos(iso: string | null): { dia: string; hora: string } {
  const d = iso ? new Date(iso) : new Date(Date.now() + 60 * 60_000)
  if (!iso) d.setMinutes(0, 0, 0)
  const p = (n: number) => String(n).padStart(2, '0')
  return { dia: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, hora: `${p(d.getHours())}:${p(d.getMinutes())}` }
}

function FormAviso({
  inicial,
  aoFechar,
  aoSalvar,
}: {
  inicial: AvisoProgramado | null
  aoFechar: () => void
  aoSalvar: (a: NovoAviso) => Promise<{ error: string | null }>
}) {
  const campos = paraCampos(inicial?.quando ?? null)
  const [titulo, setTitulo] = useState(inicial?.titulo ?? '')
  const [detalhe, setDetalhe] = useState(inicial?.detalhe ?? '')
  const [area, setArea] = useState<AreaAviso>(inicial?.area ?? 'tarefas')
  const [dia, setDia] = useState(campos.dia)
  const [hora, setHora] = useState(campos.hora)
  const [repetir, setRepetir] = useState<RepeticaoAviso>(inicial?.repetir ?? 'nunca')
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)

  useEffect(() => setErro(null), [titulo, dia, hora])

  async function enviar(e: FormEvent) {
    e.preventDefault()
    const t = titulo.trim()
    if (t.length < 2) return setErro('Escreva o que você quer lembrar.')
    if (!dia || !hora) return setErro('Escolha o dia e a hora.')
    const quando = new Date(`${dia}T${hora}`)
    if (Number.isNaN(quando.getTime())) return setErro('Dia ou hora inválidos.')
    if (repetir === 'nunca' && quando.getTime() < Date.now() - 60_000) return setErro('Esse horário já passou. Escolha um daqui pra frente.')
    setSalvando(true)
    const r = await aoSalvar({ titulo: t, detalhe: detalhe.trim() || null, area, quando: quando.toISOString(), repetir })
    setSalvando(false)
    if (r.error) setErro(r.error)
  }

  return (
    <Modal title={inicial ? 'Editar aviso' : 'Programar aviso'} onClose={aoFechar}>
      <form onSubmit={enviar} className="space-y-4">
        <Field label="O que lembrar">
          <input className={inputClass} maxLength={80} value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ex.: Pagar o João do iPhone 13" autoFocus />
        </Field>
        <Field label="Detalhe (opcional)">
          <textarea className={inputClass} rows={2} maxLength={300} value={detalhe} onChange={(e) => setDetalhe(e.target.value)} placeholder="Aparece na notificação" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Dia">
            <DateInput value={dia} onChange={(e) => setDia(e.target.value)} aria-label="Dia" />
          </Field>
          <Field label="Hora">
            <input type="time" className={inputClass} value={hora} onChange={(e) => setHora(e.target.value)} aria-label="Hora" />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Repetir">
            <select className={inputClass} value={repetir} onChange={(e) => setRepetir(e.target.value as RepeticaoAviso)} aria-label="Repetir">
              {(Object.keys(ROTULO_REPETICAO) as RepeticaoAviso[]).map((r) => (
                <option key={r} value={r}>
                  {ROTULO_REPETICAO[r]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Área">
            <select className={inputClass} value={area} onChange={(e) => setArea(e.target.value as AreaAviso)} aria-label="Área">
              {AREAS.map((a) => (
                <option key={a} value={a}>
                  {ROTULO_AREA[a]}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <p className="text-[13px] leading-snug text-suave">
          Na hora marcada ele aparece aqui em Avisos e chega como notificação no celular (pode levar até 5 minutos). Para chegar, ligue as notificações neste celular.
        </p>
        {erro && <ErrorMessage message={erro} />}
        <div className="flex gap-2">
          <Button type="button" fullWidth onClick={aoFechar}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" fullWidth disabled={salvando}>
            {salvando ? 'Salvando…' : inicial ? 'Salvar' : 'Programar'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
