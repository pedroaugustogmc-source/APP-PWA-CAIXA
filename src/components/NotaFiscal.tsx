import { useAoMudarDados } from '../lib/sincronia'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { inputClass } from './Field'
import { CampoReais } from './CampoReais'
import { useVendas } from '../hooks/useVendas'
import { useClientes } from '../hooks/useClientes'
import { supabase } from '../lib/supabase'
import { MODELOS_APPLE } from '../loja/lib/catalogo-apple'
import { formatarCpf, soDigitos } from '../lib/integracoes'
import {
  dadosDaNota,
  fmtImei,
  fmtReal,
  FORMAS_PAGAMENTO,
  FORMAS_PARCELADAS,
  notaDaVenda,
  problemasDaNota,
  type AnuncioDaNota,
  type FormaPagamento,
  type NotaForm,
} from '../lib/notaFiscal'
import {
  abrirPdf,
  baixarArquivoNota,
  baixarPdf,
  cancelarNota,
  compartilharPdf,
  conferirArquivo,
  emitirNota,
  gerarESalvar,
  listarNotas,
  type ComprovanteRegistro,
  type NotaEmitida,
} from '../lib/notaFiscalApi'

// Nota fiscal da Loja (pedido do Pedro, 25/12/2026): escolhe a venda, tudo vem preenchido com o que a
// plataforma tem, dá para mudar a forma de pagamento e o valor, e o botão já entrega o PDF pronto no
// modelo da conversa NOTA FISCAL. Embaixo fica o histórico das notas para abrir, mandar e baixar de novo.

const CHAVE_ACOMPANHA = 'phoneitz.nota.acompanha'
const ITENS_ACOMPANHA = ['Cabo', 'Carregador', 'Película', 'Capa', 'Caixa']

const ler = (k: string) => {
  try {
    return localStorage.getItem(k) ?? ''
  } catch {
    return ''
  }
}
const guardar = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v)
  } catch {
    /* sem armazenamento */
  }
}

function dataCurta(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  return m ? `${m[3]}/${m[2]}` : iso
}

function Grupo({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-linha bg-papel px-3 pb-3">
      <p className="pt-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500">{titulo}</p>
      <div className="mt-1 space-y-2.5">{children}</div>
    </div>
  )
}

function Campo({ rotulo, dica, children }: { rotulo: string; dica?: string; children: ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-[13px] font-medium text-slate-600">{rotulo}</span>
      {children}
      {dica && <span className="mt-0.5 block text-[12px] text-suave">{dica}</span>}
    </label>
  )
}

const botaoPrincipal =
  'inline-flex min-h-12 w-full items-center justify-center gap-1.5 rounded-full bg-grafite px-5 py-2.5 text-[15px] font-semibold text-creme transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50'
const botaoSecundario = 'inline-flex min-h-10 items-center justify-center rounded-full border border-linha-forte bg-papel px-4 text-[13.5px] font-medium text-grafite hover:border-grafite disabled:opacity-50'

/** Os dados do anúncio da Loja daquele aparelho (marcas, o que acompanha, cor, bateria). */
async function anuncioDoAparelho(aparelhoId: string): Promise<AnuncioDaNota | null> {
  const { data } = await supabase
    .from('vitrine_aparelhos')
    .select('detalhe_estado, acompanha, cor, capacidade_gb, bateria_saude, modelo_slug')
    .eq('aparelho_id', aparelhoId)
    .order('criado_em', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (!data) return null
  const d = data as { detalhe_estado: string | null; acompanha: string[] | null; cor: string | null; capacidade_gb: number | null; bateria_saude: number | null; modelo_slug: string | null }
  return { ...d, modelo_nome: MODELOS_APPLE.find((m) => m.slug === d.modelo_slug)?.nome ?? null }
}

export function NotaFiscal() {
  const { vendas, loading } = useVendas()
  const { clientes } = useClientes()
  const [vendaId, setVendaId] = useState('')
  const [form, setForm] = useState<NotaForm | null>(null)
  const [preenchendo, setPreenchendo] = useState(false)
  const [gerando, setGerando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [mostrarProblemas, setMostrarProblemas] = useState(false)
  const [emitida, setEmitida] = useState<NotaEmitida | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [historico, setHistorico] = useState<ComprovanteRegistro[]>([])
  const [carregandoHistorico, setCarregandoHistorico] = useState(true)
  const topo = useRef<HTMLDivElement>(null)

  const comAparelho = useMemo(() => vendas.filter((v) => v.status === 'concluida' && v.itens.some((i) => i.aparelho)).slice(0, 80), [vendas])
  const venda = comAparelho.find((v) => v.id === vendaId) ?? null

  const recarregarHistorico = useCallback(async () => {
    try {
      setHistorico(await listarNotas())
    } catch {
      /* sem histórico agora: a emissão continua funcionando */
    } finally {
      setCarregandoHistorico(false)
    }
  }, [])
  useAoMudarDados(recarregarHistorico)
  useEffect(() => {
    void recarregarHistorico()
  }, [recarregarHistorico])

  // Escolheu a venda: preenche com tudo que a plataforma tem.
  useEffect(() => {
    let vivo = true
    setEmitida(null)
    setErro(null)
    setAviso(null)
    setMostrarProblemas(false)
    if (!venda) {
      setForm(null)
      return
    }
    const cliente = venda.cliente_id ? clientes.find((c) => c.id === venda.cliente_id) ?? null : null
    const aparelhoId = venda.itens.find((i) => i.aparelho)?.aparelho?.id ?? null
    setForm(notaDaVenda(venda, cliente, null, ler(CHAVE_ACOMPANHA)))
    if (!aparelhoId) return
    setPreenchendo(true)
    void anuncioDoAparelho(aparelhoId)
      .then((anuncio) => {
        if (vivo && anuncio) setForm(notaDaVenda(venda, cliente, anuncio, ler(CHAVE_ACOMPANHA)))
      })
      .finally(() => vivo && setPreenchendo(false))
    return () => {
      vivo = false
    }
    // clientes muda de referência a cada leitura; a venda escolhida é o que importa
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vendaId, venda?.id, clientes.length])

  const problemas = form ? problemasDaNota(form) : []
  const jaTem = venda ? historico.filter((h) => h.venda_id === venda.id && h.situacao === 'emitido') : []
  const mudar = <K extends keyof NotaForm>(k: K, v: NotaForm[K]) => {
    setForm((f) => (f ? { ...f, [k]: v } : f))
    setErro(null)
  }
  const alternarForma = (id: FormaPagamento) =>
    setForm((f) => (f ? { ...f, formas: f.formas.includes(id) ? f.formas.filter((x) => x !== id) : [...f.formas, id] } : f))
  const alternarItem = (item: string) =>
    setForm((f) => {
      if (!f) return f
      const atuais = f.acompanha
        .split(/,| e /)
        .map((x) => x.trim())
        .filter(Boolean)
      const tem = atuais.some((x) => x.toLowerCase() === item.toLowerCase())
      const lista = tem ? atuais.filter((x) => x.toLowerCase() !== item.toLowerCase()) : [...atuais, item]
      const texto = lista.length <= 1 ? lista.join('') : `${lista.slice(0, -1).join(', ')} e ${lista.at(-1)}`
      return { ...f, acompanha: texto.charAt(0).toUpperCase() + texto.slice(1).toLowerCase() }
    })

  async function gerar() {
    if (!form || gerando) return
    if (problemas.length) {
      setMostrarProblemas(true)
      return
    }
    setGerando(true)
    setErro(null)
    try {
      const { numero: _n, ...dados } = dadosDaNota(form)
      void _n
      const r = await emitirNota(venda?.id ?? null, dados)
      guardar(CHAVE_ACOMPANHA, form.acompanha)
      setEmitida(r)
      setAviso(r.arquivoSalvo ? null : 'O PDF foi gerado, mas não consegui guardar uma cópia no histórico agora. Baixe este arquivo; depois toque em "Guardar o arquivo" no histórico.')
      void recarregarHistorico()
      // Entrega o PDF na hora (pedido do Pedro: "na hora de copiar, já me dê o PDF criado").
      const resultado = await compartilharPdf(r.blob, r.nomeArquivo)
      if (resultado === 'baixado') setAviso((a) => a ?? 'PDF baixado. Mande no WhatsApp do cliente como arquivo.')
    } catch (e) {
      setErro((e as Error).message || 'Não consegui gerar agora. Confira a internet e tente de novo.')
    } finally {
      setGerando(false)
    }
  }

  if (loading) return <p className="text-xs text-slate-500">Carregando as vendas…</p>

  return (
    <div className="space-y-4" ref={topo}>
      {comAparelho.length === 0 ? (
        <p className="text-sm text-slate-600">Ainda não tem venda de aparelho registrada no app.</p>
      ) : (
        <Campo rotulo="Venda">
          <select className={inputClass} value={vendaId} onChange={(e) => setVendaId(e.target.value)} data-nota-venda>
            <option value="">Escolha a venda</option>
            {comAparelho.map((v) => {
              const a = v.itens.find((i) => i.aparelho)?.aparelho
              return (
                <option key={v.id} value={v.id}>
                  {dataCurta(v.data_venda)} · {a?.nome ?? a?.modelo ?? 'Aparelho'} · {v.cliente_nome || 'cliente não informado'}
                </option>
              )
            })}
          </select>
        </Campo>
      )}

      {form && (
        <div className="space-y-3" data-nota-form>
          <p className="rounded-2xl bg-vitrine px-3 py-2 text-[12.5px] text-grafite" data-nota-preenchida>
            {preenchendo ? 'Preenchendo com o que a plataforma tem…' : 'Preenchido com o que a plataforma tem (venda, cliente, cadastro e anúncio). Confira e complete o que faltar.'}
          </p>
          {jaTem.length > 0 && (
            <p className="rounded-2xl bg-stale/10 px-3 py-2 text-[12.5px] text-grafite" data-nota-ja-tem>
              Esta venda já tem a nota {jaTem.map((h) => h.numero).join(', ')}. Gerar outra cria um número novo. Para corrigir uma nota, cancele a antiga no histórico.
            </p>
          )}

          <Grupo titulo="Cliente">
            <Campo rotulo="Nome completo do cliente">
              <input className={inputClass} value={form.nome} onChange={(e) => mudar('nome', e.target.value)} placeholder="Nome e sobrenome" autoComplete="off" data-nota="nome" />
            </Campo>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <Campo rotulo="CPF (opcional)">
                <input className={inputClass} value={form.cpf} onChange={(e) => mudar('cpf', formatarCpf(e.target.value))} placeholder="000.000.000-00" inputMode="numeric" autoComplete="off" data-nota="cpf" />
              </Campo>
              <Campo rotulo="Telefone (opcional)">
                <input className={inputClass} value={form.telefone} onChange={(e) => mudar('telefone', e.target.value)} placeholder="(99) 99999-9999" inputMode="tel" autoComplete="off" data-nota="telefone" />
              </Campo>
            </div>
            <Campo rotulo="Data da venda" dica="É a única data do documento e também a da consulta do IMEI na Anatel.">
              <input className={inputClass} value={form.data} onChange={(e) => mudar('data', e.target.value)} placeholder="DD/MM/AAAA" inputMode="numeric" autoComplete="off" data-nota="data" />
            </Campo>
          </Grupo>

          <Grupo titulo="Aparelho">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <Campo rotulo="Modelo">
                <input className={inputClass} value={form.modelo} onChange={(e) => mudar('modelo', e.target.value)} placeholder="iPhone 13" autoComplete="off" data-nota="modelo" />
              </Campo>
              <Campo rotulo="Capacidade">
                <input className={inputClass} value={form.capacidade} onChange={(e) => mudar('capacidade', e.target.value)} placeholder="128 GB" autoComplete="off" data-nota="capacidade" />
              </Campo>
              <Campo rotulo="Cor">
                <input className={inputClass} value={form.cor} onChange={(e) => mudar('cor', e.target.value)} placeholder="Meia-noite" autoComplete="off" data-nota="cor" />
              </Campo>
            </div>
            <div>
              <span className="mb-1 block text-[13px] font-medium text-slate-600">Estado</span>
              <div className="inline-flex rounded-full border border-linha bg-papel p-1" role="radiogroup" aria-label="Estado">
                {[
                  [false, 'Seminovo'],
                  [true, 'Lacrado'],
                ].map(([v, r]) => (
                  <button
                    key={String(v)}
                    type="button"
                    role="radio"
                    aria-checked={form.lacrado === v}
                    onClick={() => mudar('lacrado', v as boolean)}
                    data-nota-estado={r as string}
                    className={`min-h-9 rounded-full px-4 text-[13.5px] font-medium ${form.lacrado === v ? 'bg-grafite text-creme' : 'text-suave'}`}
                  >
                    {r as string}
                  </button>
                ))}
              </div>
            </div>
            {!form.lacrado && (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_9rem]">
                <Campo rotulo="Detalhe das marcas">
                  <input className={inputClass} value={form.marcas} onChange={(e) => mudar('marcas', e.target.value)} placeholder="risquinho leve na lateral, tela sem marcas" autoComplete="off" data-nota="marcas" />
                </Campo>
                <Campo rotulo="Saúde da bateria (%)">
                  <input className={inputClass} value={form.bateria} onChange={(e) => mudar('bateria', soDigitos(e.target.value).slice(0, 3))} placeholder="88" inputMode="numeric" autoComplete="off" data-nota="bateria" />
                </Campo>
              </div>
            )}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <Campo rotulo="IMEI 1">
                <input className={`${inputClass} tabular-nums`} value={form.imei1} onChange={(e) => mudar('imei1', soDigitos(e.target.value).slice(0, 15))} placeholder="15 números" inputMode="numeric" autoComplete="off" data-nota="imei1" />
              </Campo>
              <Campo rotulo="IMEI 2 (se tiver)">
                <input className={`${inputClass} tabular-nums`} value={form.imei2} onChange={(e) => mudar('imei2', soDigitos(e.target.value).slice(0, 15))} placeholder="15 números" inputMode="numeric" autoComplete="off" data-nota="imei2" />
              </Campo>
            </div>
            <Campo rotulo="Acompanha">
              <input className={inputClass} value={form.acompanha} onChange={(e) => mudar('acompanha', e.target.value)} placeholder="Cabo, película e capa" autoComplete="off" data-nota="acompanha" />
            </Campo>
            <div className="flex flex-wrap gap-1.5">
              {ITENS_ACOMPANHA.map((item) => {
                const marcado = form.acompanha.toLowerCase().includes(item.toLowerCase())
                return (
                  <button key={item} type="button" onClick={() => alternarItem(item)} aria-pressed={marcado} data-nota-item={item} className={`min-h-9 rounded-full px-3 text-[12.5px] font-medium ${marcado ? 'bg-grafite text-creme' : 'border border-linha bg-papel text-grafite'}`}>
                    {marcado ? '✓ ' : '+ '}
                    {item}
                  </button>
                )
              })}
            </div>
          </Grupo>

          <Grupo titulo="Pagamento">
            <Campo rotulo="Valor">
              <CampoReais valor={form.valorCentavos / 100} onValor={(v) => mudar('valorCentavos', Math.round(v * 100))} data-nota="valor" />
            </Campo>
            <div>
              <span className="mb-1 block text-[13px] font-medium text-slate-600">Forma de pagamento</span>
              <div className="flex flex-wrap gap-1.5" data-nota-formas>
                {FORMAS_PAGAMENTO.map((f) => {
                  const marcada = form.formas.includes(f.id)
                  return (
                    <button key={f.id} type="button" onClick={() => alternarForma(f.id)} aria-pressed={marcada} data-nota-forma={f.id} className={`min-h-10 rounded-full px-3.5 text-[13.5px] font-medium ${marcada ? 'bg-grafite text-creme' : 'border border-linha bg-papel text-grafite'}`}>
                      {marcada ? '✓ ' : ''}
                      {f.rotulo}
                    </button>
                  )
                })}
              </div>
              <span className="mt-0.5 block text-[12px] text-suave">Pode marcar mais de uma (ex.: Pix + Troca).</span>
            </div>
            {FORMAS_PARCELADAS.some((x) => form.formas.includes(x)) && (
              <Campo rotulo={form.formas.includes('cartao_credito') ? 'Parcelas no cartão de crédito' : 'Parcelas no link de pagamento'}>
                <select className={inputClass} value={form.parcelas} onChange={(e) => mudar('parcelas', Number(e.target.value))} data-nota="parcelas">
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      {n === 1 ? 'À vista (1x)' : `${n}x`}
                    </option>
                  ))}
                </select>
              </Campo>
            )}
            {form.formas.includes('troca') && (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_11rem]">
                <Campo rotulo="Aparelho recebido na troca">
                  <input className={inputClass} value={form.trocaAparelho} onChange={(e) => mudar('trocaAparelho', e.target.value)} placeholder="iPhone 11 64 GB" autoComplete="off" data-nota="troca" />
                </Campo>
                <Campo rotulo="Valor da troca">
                  <CampoReais valor={form.trocaValorCentavos / 100} onValor={(v) => mudar('trocaValorCentavos', Math.round(v * 100))} data-nota="troca-valor" />
                </Campo>
              </div>
            )}
            <Campo rotulo="Observações (opcional)">
              <input className={inputClass} value={form.observacoes} onChange={(e) => mudar('observacoes', e.target.value)} placeholder="Ex.: número da nota do MEI" autoComplete="off" data-nota="observacoes" />
            </Campo>
          </Grupo>

          {problemas.length > 0 ? (
            <p className={`rounded-2xl px-3 py-2 text-[12.5px] ${mostrarProblemas ? 'bg-loss/10 text-loss' : 'bg-stale/10 text-slate-700'}`} data-nota-falta>
              Falta ou está errado: {problemas.join(', ')}.
            </p>
          ) : (
            <p className="rounded-2xl bg-profit/10 px-3 py-2 text-[12.5px] font-medium text-profit" data-nota-ok>
              Tudo certo para gerar.
            </p>
          )}
          <button type="button" className={botaoPrincipal} onClick={() => void gerar()} disabled={gerando} data-nota-gerar>
            {gerando ? 'Gerando a nota…' : 'Gerar a nota fiscal em PDF'}
          </button>
          {erro && (
            <p className="rounded-2xl bg-loss/10 px-3 py-2 text-[12.5px] text-loss" role="alert" data-nota-erro>
              {erro}
            </p>
          )}
        </div>
      )}

      {emitida && (
        <div className="space-y-2 rounded-2xl border border-profit/30 bg-profit/5 p-3" data-nota-emitida={emitida.registro.numero}>
          <p className="text-[15px] font-semibold text-grafite">Nota {emitida.registro.numero} pronta</p>
          <p className="text-[13px] text-grafite">
            Código de conferência <span className="font-mono tracking-wider">{emitida.registro.codigo}</span>
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={botaoSecundario} onClick={() => abrirPdf(emitida.blob, emitida.nomeArquivo)} data-nota-abrir>
              Abrir o PDF
            </button>
            <button type="button" className={botaoSecundario} onClick={() => void compartilharPdf(emitida.blob, emitida.nomeArquivo)} data-nota-compartilhar>
              Mandar no WhatsApp
            </button>
            <button type="button" className={botaoSecundario} onClick={() => baixarPdf(emitida.blob, emitida.nomeArquivo)} data-nota-baixar>
              Baixar
            </button>
          </div>
          <p className="text-[12px] text-suave">Mande o PDF como arquivo (não print, não foto) e guarde a conversa. Consulte o IMEI na Anatel no dia da venda.</p>
          {aviso && <p className="text-[12px] text-grafite">{aviso}</p>}
        </div>
      )}

      <p className="text-xs text-slate-500">
        Enquanto a loja não tem CNPJ, este é o Comprovante de Venda da PhoneItz, sem valor fiscal: o documento diz isso. Nota fiscal oficial só depois de abrir o MEI. O CPF do cliente é opcional.
      </p>

      <HistoricoNotas historico={historico} carregando={carregandoHistorico} aoMudar={recarregarHistorico} />
    </div>
  )
}

/** Histórico das notas emitidas: abrir, mandar, baixar, guardar o arquivo, cancelar e conferir um PDF. */
export function HistoricoNotas({ historico, carregando, aoMudar }: { historico: ComprovanteRegistro[]; carregando: boolean; aoMudar: () => Promise<void> | void }) {
  const [busca, setBusca] = useState('')
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [mensagem, setMensagem] = useState<{ id: string; texto: string; tom: 'ok' | 'erro' } | null>(null)
  const [cancelando, setCancelando] = useState<string | null>(null)
  const [motivo, setMotivo] = useState('')
  const [conferencia, setConferencia] = useState<{ texto: string; tom: 'ok' | 'erro' } | null>(null)
  const arquivo = useRef<HTMLInputElement>(null)

  const termo = busca.trim().toLowerCase()
  const lista = termo
    ? historico.filter((h) => [h.numero, h.dados.cliente_nome, h.dados.modelo, h.dados.imei1, h.codigo].some((x) => String(x ?? '').toLowerCase().includes(termo)))
    : historico

  async function comArquivo(h: ComprovanteRegistro, fazer: (blob: Blob, nome: string) => unknown) {
    setOcupado(h.id)
    setMensagem(null)
    try {
      const blob = await baixarArquivoNota(h)
      await fazer(blob, `Comprovante ${h.numero} - ${h.dados.cliente_nome.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9 ]/g, '').trim()}.pdf`)
    } catch (e) {
      setMensagem({ id: h.id, texto: (e as Error).message, tom: 'erro' })
    } finally {
      setOcupado(null)
    }
  }

  async function guardarArquivo(h: ComprovanteRegistro) {
    setOcupado(h.id)
    setMensagem(null)
    try {
      const r = await gerarESalvar({ id: h.id, numero: h.numero, codigo: h.codigo, dados: h.dados, loja_id: h.loja_id })
      setMensagem({ id: h.id, texto: r.arquivoSalvo ? 'Arquivo guardado.' : 'Não consegui guardar agora. Tente de novo com internet.', tom: r.arquivoSalvo ? 'ok' : 'erro' })
      if (r.arquivoSalvo) await aoMudar()
    } finally {
      setOcupado(null)
    }
  }

  async function confirmarCancelamento(h: ComprovanteRegistro) {
    setOcupado(h.id)
    try {
      await cancelarNota(h.id, motivo)
      setCancelando(null)
      setMotivo('')
      await aoMudar()
    } catch (e) {
      setMensagem({ id: h.id, texto: (e as Error).message, tom: 'erro' })
    } finally {
      setOcupado(null)
    }
  }

  async function conferir(lista: FileList | null) {
    const f = lista?.[0]
    if (arquivo.current) arquivo.current.value = ''
    if (!f) return
    setConferencia({ texto: 'Conferindo…', tom: 'ok' })
    try {
      const r = await conferirArquivo(f)
      if (!r.registro) setConferencia({ texto: 'NÃO BATE: este arquivo não é um comprovante emitido pela PhoneItz ou foi alterado depois de emitido.', tom: 'erro' })
      else if (r.registro.situacao === 'cancelado') setConferencia({ texto: `NÃO VALE: é o ${r.registro.numero}, mas ele foi cancelado (${r.registro.cancelado_motivo ?? 'sem motivo'}).`, tom: 'erro' })
      else setConferencia({ texto: `VERDADEIRO: ${r.registro.numero}, de ${r.registro.dados.cliente_nome}, ${r.registro.dados.modelo} ${r.registro.dados.capacidade}, ${fmtReal(r.registro.dados.valor_centavos)}. Arquivo original, sem alteração.`, tom: 'ok' })
    } catch {
      setConferencia({ texto: 'Não consegui conferir agora. Confira a internet.', tom: 'erro' })
    }
  }

  return (
    <section className="space-y-3 border-t border-linha pt-4" aria-label="Histórico de notas fiscais" data-nota-historico>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[16px] font-semibold text-grafite">Histórico de notas fiscais</h3>
        <button type="button" className={botaoSecundario} onClick={() => arquivo.current?.click()} data-nota-conferir>
          Conferir um PDF
        </button>
        <input ref={arquivo} type="file" accept="application/pdf" className="hidden" onChange={(e) => void conferir(e.target.files)} data-nota-conferir-arquivo />
      </div>
      {conferencia && (
        <p className={`rounded-2xl px-3 py-2 text-[12.5px] ${conferencia.tom === 'ok' ? 'bg-profit/10 text-profit' : 'bg-loss/10 text-loss'}`} data-nota-conferencia>
          {conferencia.texto}
        </p>
      )}
      {historico.length > 3 && (
        <input className={inputClass} value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Procurar por número, cliente, modelo ou IMEI" data-nota-busca />
      )}
      {carregando ? (
        <p className="text-[13px] text-suave">Carregando o histórico…</p>
      ) : historico.length === 0 ? (
        <p className="text-[13px] text-suave" data-nota-historico-vazio>
          Nenhuma nota emitida ainda. As notas que você gerar aparecem aqui para abrir e mandar de novo.
        </p>
      ) : (
        <ul className="space-y-2">
          {lista.map((h) => {
            const cancelado = h.situacao === 'cancelado'
            return (
              <li key={h.id} className={`rounded-2xl border border-linha bg-papel p-3 ${cancelado ? 'opacity-70' : ''}`} data-nota-item-historico={h.numero}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[14.5px] font-semibold text-grafite">
                      {h.numero} <span className="font-normal text-suave">· {h.dados.data_venda}</span>
                    </p>
                    <p className="truncate text-[13.5px] text-grafite">{h.dados.cliente_nome}</p>
                    <p className="truncate text-[12.5px] text-suave">
                      {h.dados.modelo} {h.dados.capacidade} · IMEI {fmtImei(h.dados.imei1).slice(-6)} · {h.dados.forma_pagamento}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-[14px] font-semibold tabular-nums text-grafite">{fmtReal(h.dados.valor_centavos)}</p>
                    <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${cancelado ? 'bg-loss/10 text-loss' : 'bg-profit/10 text-profit'}`}>{cancelado ? 'Cancelada' : 'Emitida'}</span>
                  </div>
                </div>
                <p className="mt-1 text-[12px] text-suave">
                  Código <span className="font-mono tracking-wider text-grafite">{h.codigo}</span>
                  {cancelado && h.cancelado_motivo ? ` · cancelada: ${h.cancelado_motivo}` : ''}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {h.arquivo_path ? (
                    <>
                      <button type="button" className={botaoSecundario} disabled={ocupado === h.id} onClick={() => void comArquivo(h, abrirPdf)} data-nota-ver>
                        Ver
                      </button>
                      <button type="button" className={botaoSecundario} disabled={ocupado === h.id} onClick={() => void comArquivo(h, compartilharPdf)} data-nota-mandar>
                        Mandar
                      </button>
                      <button type="button" className={botaoSecundario} disabled={ocupado === h.id} onClick={() => void comArquivo(h, baixarPdf)} data-nota-baixar-historico>
                        Baixar
                      </button>
                    </>
                  ) : (
                    <button type="button" className={botaoSecundario} disabled={ocupado === h.id} onClick={() => void guardarArquivo(h)} data-nota-guardar>
                      Guardar o arquivo
                    </button>
                  )}
                  {!cancelado && cancelando !== h.id && (
                    <button type="button" className="min-h-10 rounded-full px-3 text-[13px] font-medium text-loss hover:underline" onClick={() => { setCancelando(h.id); setMotivo('') }} data-nota-cancelar>
                      Cancelar
                    </button>
                  )}
                </div>
                {cancelando === h.id && (
                  <div className="mt-2 space-y-2 rounded-xl bg-vitrine p-2.5" data-nota-cancelar-caixa>
                    <input className={inputClass} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Motivo (ex.: erro de digitação no nome)" data-nota-motivo />
                    <p className="text-[12px] text-suave">O registro fica no histórico como cancelado e o número não é usado de novo. Para corrigir, gere uma nota nova.</p>
                    <div className="flex gap-2">
                      <button type="button" className="min-h-10 rounded-full bg-loss px-4 text-[13px] font-semibold text-white disabled:opacity-50" disabled={!motivo.trim() || ocupado === h.id} onClick={() => void confirmarCancelamento(h)} data-nota-confirmar-cancelar>
                        Cancelar a nota
                      </button>
                      <button type="button" className={botaoSecundario} onClick={() => setCancelando(null)}>
                        Voltar
                      </button>
                    </div>
                  </div>
                )}
                {mensagem?.id === h.id && <p className={`mt-1.5 text-[12px] ${mensagem.tom === 'ok' ? 'text-profit' : 'text-loss'}`}>{mensagem.texto}</p>}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
