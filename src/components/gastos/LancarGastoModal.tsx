import { useMemo, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Modal } from '../Modal'
import { Field, inputClass } from '../Field'
import { DateInput } from '../DateInput'
import { ErrorMessage } from '../ErrorMessage'
import { lerValor } from '../../lib/buscaUniversal'
import { formatBRL, formatDate } from '../../lib/format'
import { somarDias } from '../../lib/previsaoCaixa'
import { CATEGORIAS_GASTO, categoriaDoGasto, EXEMPLO_CATEGORIA, FORMAS_PAGAMENTO, naoEGasto, pareceConserto, pareceRepetido, rotuloForma, sugerirCategoria, type CategoriaGasto, type FormaPagamento } from '../../lib/gastos'
import type { NovoGasto } from '../../lib/gastosApi'
import { diaDaFatura, planejarGasto, totalPlanejado, type CartaoLoja, type LinhaPlanejada, type TipoGasto } from '../../lib/gastosPlano'
import type { ContaPagar } from '../../types/domain'
import { ConsertoNoAparelho } from './ConsertoNoAparelho'

// Lançar um gasto em 10 segundos (pedido do Pedro, 26/12/2026): valor, em quê, como pagou e pronto.
// Hoje já vem marcado, a forma de pagamento lembra a última usada, e o resto é opcional.

const CHAVE_FORMA = 'phoneitz.gastos.forma'

function formaLembrada(): FormaPagamento {
  try {
    const f = localStorage.getItem(CHAVE_FORMA)
    if (FORMAS_PAGAMENTO.some((x) => x.id === f)) return f as FormaPagamento
  } catch {
    /* sem armazenamento */
  }
  return 'pix'
}
function lembrarForma(f: FormaPagamento | null) {
  try {
    if (f) localStorage.setItem(CHAVE_FORMA, f)
  } catch {
    /* sem armazenamento */
  }
}

const valorEmTexto = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 })

interface Props {
  hoje: string
  /** Todos os gastos, para avisar quando parece repetido. */
  existentes: ContaPagar[]
  /** Editando um gasto já lançado. */
  inicial?: ContaPagar | null
  onClose: () => void
  /** Editar um gasto já lançado. */
  onSalvar: (g: NovoGasto, comprovante: File | null) => Promise<{ error: string | null }>
  /** Lançar: as contas que o gasto vira (uma, as parcelas, ou a primeira do fixo). */
  onLancar: (linhas: LinhaPlanejada[], comprovante: File | null) => Promise<{ error: string | null }>
  /** Vendas recentes, para ligar um gasto de Garantia à venda (e ao cliente) que deu o problema. */
  vendas?: { id: string; titulo: string }[]
  /** Cartão de crédito da loja, para saber em que dia a compra sai do caixa. */
  cartao?: CartaoLoja | null
  /** Nomes já usados em "Para quem", para sugerir. */
  nomes?: string[]
  /** Conserto somado no custo de um aparelho (não vira gasto). */
  onConsertoSomado: (texto: string) => void
}

export function LancarGastoModal({ hoje, existentes, inicial, onClose, onSalvar, onLancar, onConsertoSomado, vendas = [], cartao = null, nomes = [] }: Props) {
  const editando = !!inicial
  const [valorTexto, setValorTexto] = useState(inicial ? valorEmTexto(Number(inicial.valor)) : '')
  const [categoria, setCategoria] = useState<CategoriaGasto | null>(inicial ? categoriaDoGasto(inicial) : null)
  const [categoriaEscolhida, setCategoriaEscolhida] = useState(editando)
  const [descricao, setDescricao] = useState(inicial?.descricao ?? '')
  const [forma, setForma] = useState<FormaPagamento | null>(inicial ? ((inicial.forma_pagamento as FormaPagamento | null) ?? null) : formaLembrada())
  const [data, setData] = useState(inicial?.data_pagamento ?? hoje)
  const [tipo, setTipo] = useState<TipoGasto>('unico')
  const [parcelas, setParcelas] = useState(3)
  const [valorEhDaParcela, setValorEhDaParcela] = useState(false)
  const [automatico, setAutomatico] = useState(false)
  const [pagoA, setPagoA] = useState(inicial?.pago_a ?? '')
  const [vendaId, setVendaId] = useState(inicial?.venda_id ?? '')
  const [lendo, setLendo] = useState(false)
  const [lido, setLido] = useState<string | null>(null)
  const [observacoes, setObservacoes] = useState(inicial?.observacoes ?? '')
  const [verObs, setVerObs] = useState(!!inicial?.observacoes)
  const [comprovante, setComprovante] = useState<File | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [repetido, setRepetido] = useState<ContaPagar | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [conserto, setConserto] = useState(false)
  const arquivo = useRef<HTMLInputElement>(null)

  const valor = lerValor(valorTexto)
  const futuro = data > hoje
  const descFinal = (() => {
    const escrita = descricao.trim()
    return escrita ? escrita.charAt(0).toUpperCase() + escrita.slice(1) : (categoria ?? '')
  })()
  // O que o gasto vira: uma conta, as parcelas ou a primeira do fixo (mostrado antes de lançar).
  const plano = useMemo(
    () =>
      !editando && valor && categoria && data
        ? planejarGasto({ valor, categoria, descricao: descFinal, forma, data, tipo, parcelas, valorEhDaParcela, automatico, pagoA, vendaId: categoria === 'Garantia' ? vendaId || null : null, observacoes }, hoje, cartao)
        : [],
    [editando, valor, categoria, data, descFinal, forma, tipo, parcelas, valorEhDaParcela, automatico, pagoA, vendaId, observacoes, hoje, cartao],
  )
  const faturaEm = forma === 'credito' && cartao && data ? diaDaFatura(data, cartao.fecha, cartao.vence) : null

  /** Lê a foto do comprovante e preenche o que estiver vazio (valor, data, para quem). */
  async function lerFoto(f: File) {
    setLendo(true)
    setLido(null)
    try {
      const [{ prepararPrintParaLeitura }, { lerTextoLivre }, { lerComprovante }] = await Promise.all([import('../../lib/fotosVitrine'), import('../../lib/leitorTexto'), import('../../lib/comprovantePix')])
      const l = lerComprovante(await lerTextoLivre(await prepararPrintParaLeitura(f)))
      const achou: string[] = []
      if (l.valor && !valor) {
        setValorTexto(valorEmTexto(l.valor))
        achou.push(`valor ${formatBRL(l.valor)}`)
      }
      if (l.data && l.data <= hoje && l.data !== data && /^\d{4}-\d{2}-\d{2}$/.test(l.data)) {
        setData(l.data)
        achou.push(`data ${formatDate(l.data)}`)
      }
      if (l.recebedor && !pagoA.trim()) {
        setPagoA(l.recebedor.slice(0, 80))
        achou.push(`para ${l.recebedor.slice(0, 40)}`)
      }
      setLido(achou.length ? `Li no comprovante: ${achou.join(', ')}. Confira antes de lançar.` : 'Não consegui ler o comprovante. Preencha à mão; a foto fica anexada do mesmo jeito.')
    } catch {
      setLido('Não consegui ler o comprovante. Preencha à mão; a foto fica anexada do mesmo jeito.')
    } finally {
      setLendo(false)
    }
  }
  const aviso = useMemo(() => naoEGasto(descricao), [descricao])
  const ehConserto = !editando && categoria !== 'Garantia' && pareceConserto(descricao)

  function mudarDescricao(t: string) {
    setDescricao(t)
    setRepetido(null)
    // Enquanto a categoria não foi tocada, ela acompanha o que foi escrito.
    if (!categoriaEscolhida) setCategoria(sugerirCategoria(t))
  }

  async function salvar(e?: FormEvent, mesmoAssim = false) {
    e?.preventDefault()
    setErro(null)
    if (!valor) return setErro('Informe o valor do gasto.')
    if (valor > 1_000_000) return setErro('Valor alto demais. Confira o número.')
    if (!categoria) return setErro('Escolha em quê foi o gasto.')
    if (!data) return setErro('Informe a data.')
    if (editando && data > hoje) return setErro('Gasto já pago não pode ter data no futuro.')
    if (!editando && tipo === 'parcelado' && (!Number.isInteger(parcelas) || parcelas < 2 || parcelas > 48)) return setErro('Parcelado é de 2 a 48 vezes.')
    if (!editando && data > somarDias(hoje, 400)) return setErro('Data longe demais. Confira o dia da cobrança.')
    const desc = descFinal
    if (!mesmoAssim && !editando && data <= hoje) {
      const igual = pareceRepetido({ valor, categoria, descricao: desc, data }, existentes)
      if (igual) {
        setRepetido(igual)
        return
      }
    }
    setSalvando(true)
    const r = editando
      ? await onSalvar({ valor, categoria, descricao: desc, forma, data, recorrente: false, observacoes: observacoes.trim() || null, pagoA: pagoA.trim() || null, vendaId: vendaId || null }, comprovante)
      : await onLancar(plano, comprovante)
    setSalvando(false)
    if (r.error) return setErro(r.error)
    lembrarForma(forma)
    onClose()
  }

  if (conserto && valor) {
    return (
      <Modal title="Conserto no custo do aparelho" onClose={onClose}>
        <ConsertoNoAparelho
          valor={valor}
          descricao={descricao.trim() || 'Conserto'}
          onVoltar={() => setConserto(false)}
          onSomado={(texto) => {
            onConsertoSomado(texto)
            onClose()
          }}
        />
      </Modal>
    )
  }

  return (
    <Modal title={editando ? 'Editar gasto' : 'Lançar gasto'} onClose={onClose}>
      {/* noValidate: quem avisa é a mensagem clara daqui de baixo, não o balão do navegador. */}
      <form noValidate onSubmit={(e) => void salvar(e)} className="space-y-4" data-lancar-gasto>
        {/* Valor */}
        <label className="block">
          <span className="mb-1.5 block text-[14px] font-medium text-grafite">Valor</span>
          <span className="flex min-h-14 items-center gap-2 rounded-2xl border border-linha-forte bg-papel px-4 transition-colors focus-within:border-grafite focus-within:ring-2 focus-within:ring-grafite/10">
            <span className="text-[17px] font-medium text-suave">R$</span>
            <input
              type="text"
              inputMode="decimal"
              autoFocus={!editando}
              placeholder="0,00"
              value={valorTexto}
              onChange={(e) => {
                setValorTexto(e.target.value.replace(/[^\d.,]/g, ''))
                setRepetido(null)
              }}
              className="w-full bg-transparent text-[26px] font-semibold tabular-nums text-grafite placeholder:text-slate-300"
              style={{ outline: 'none' }}
              aria-label="Valor do gasto"
              data-gasto-valor
            />
          </span>
        </label>

        {/* Único, parcelado ou fixo */}
        {!editando && (
          <div>
            <span className="mb-1.5 block text-[14px] font-medium text-grafite">Como é cobrado</span>
            <div className="grid grid-cols-3 gap-1 rounded-full border border-linha-forte bg-papel p-1" role="radiogroup" aria-label="Como é cobrado">
              {(
                [
                  { id: 'unico', rotulo: 'Uma vez' },
                  { id: 'parcelado', rotulo: 'Parcelado' },
                  { id: 'fixo', rotulo: 'Todo mês' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={tipo === t.id}
                  onClick={() => {
                    setTipo(t.id)
                    setRepetido(null)
                  }}
                  className={`h-10 rounded-full text-[13.5px] font-medium transition-colors ${tipo === t.id ? 'bg-grafite text-creme' : 'text-grafite [@media(hover:hover)]:hover:bg-vitrine'}`}
                  data-gasto-tipo={t.id}
                >
                  {t.rotulo}
                </button>
              ))}
            </div>
            {tipo === 'parcelado' && (
              <div className="mt-3 space-y-3 rounded-2xl border border-linha bg-vitrine px-4 py-3" data-gasto-parcelado>
                <div className="flex flex-wrap items-center gap-2">
                  {[2, 3, 4, 5, 6, 10, 12].map((n) => (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={parcelas === n}
                      onClick={() => setParcelas(n)}
                      className={`h-9 min-w-11 rounded-full border px-3 text-[13.5px] font-medium tabular-nums transition-colors ${parcelas === n ? 'border-grafite bg-grafite text-creme' : 'border-linha-forte bg-papel text-grafite hover:border-grafite'}`}
                      data-gasto-parcelas={n}
                    >
                      {n}x
                    </button>
                  ))}
                  <label className="flex h-9 items-center gap-1.5 rounded-full border border-linha-forte bg-papel px-3 text-[13.5px] text-suave">
                    Outro
                    <input
                      type="number"
                      inputMode="numeric"
                      min={2}
                      max={48}
                      value={parcelas}
                      onChange={(e) => setParcelas(Math.round(Number(e.target.value) || 0))}
                      className="w-11 bg-transparent text-right font-medium tabular-nums text-grafite"
                      style={{ outline: 'none' }}
                      aria-label="Número de parcelas"
                      data-gasto-parcelas-outro
                    />
                    x
                  </label>
                </div>
                <div className="flex gap-1 rounded-full border border-linha-forte bg-papel p-1 text-[13px]" role="radiogroup" aria-label="O valor digitado é">
                  {[
                    { v: false, rotulo: 'O valor é o total' },
                    { v: true, rotulo: 'O valor é de cada parcela' },
                  ].map((o) => (
                    <button
                      key={o.rotulo}
                      type="button"
                      role="radio"
                      aria-checked={valorEhDaParcela === o.v}
                      onClick={() => setValorEhDaParcela(o.v)}
                      className={`h-8 flex-1 rounded-full font-medium transition-colors ${valorEhDaParcela === o.v ? 'bg-grafite text-creme' : 'text-grafite'}`}
                      data-gasto-valor-parcela={o.v ? 'parcela' : 'total'}
                    >
                      {o.rotulo}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Em quê */}
        <fieldset>
          <legend className="mb-1.5 block text-[14px] font-medium text-grafite">Em quê</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Categoria">
            {CATEGORIAS_GASTO.map((c) => {
              const ativo = categoria === c
              return (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={ativo}
                  onClick={() => {
                    setCategoria(c)
                    setCategoriaEscolhida(true)
                    setRepetido(null)
                  }}
                  className={`min-h-12 rounded-2xl border px-3 py-2 text-left text-[13.5px] font-medium leading-snug transition-colors ${
                    ativo ? 'border-grafite bg-grafite text-creme' : 'border-linha-forte bg-papel text-grafite hover:border-grafite'
                  }`}
                  data-gasto-categoria={c}
                >
                  {c}
                </button>
              )
            })}
          </div>
          {categoria && <p className="mt-1.5 text-[12.5px] text-suave">{EXEMPLO_CATEGORIA[categoria]}</p>}
        </fieldset>

        {categoria === 'Garantia' && (
          <Field label="De qual venda (opcional)">
            <select value={vendaId} onChange={(e) => setVendaId(e.target.value)} className={inputClass} data-gasto-venda>
              <option value="">Não ligar a uma venda</option>
              {vendas.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.titulo}
                </option>
              ))}
            </select>
          </Field>
        )}

        {/* O que foi */}
        <Field label="O que foi (opcional)">
          <input
            type="text"
            maxLength={120}
            placeholder={categoria ? `Ex.: ${EXEMPLO_CATEGORIA[categoria].split(',')[0]}` : 'Ex.: Gasolina da entrega'}
            value={descricao}
            onChange={(e) => mudarDescricao(e.target.value)}
            className={inputClass}
            data-gasto-descricao
          />
        </Field>

        {aviso && (
          <div className="rounded-2xl border border-stale/30 bg-stale/10 px-4 py-3" role="note" data-gasto-nao-e>
            <p className="text-[14px] font-medium text-grafite">{aviso.titulo}</p>
            <p className="mt-0.5 text-[13px] text-suave">{aviso.texto}</p>
            {aviso.para && (
              <Link to={aviso.para} onClick={onClose} className="mt-2 inline-flex h-9 items-center rounded-full border border-linha-forte bg-papel px-3.5 text-[13.5px] font-medium text-grafite hover:border-grafite">
                {aviso.rotulo}
              </Link>
            )}
          </div>
        )}

        {ehConserto && (
          <div className="rounded-2xl border border-linha bg-vitrine px-4 py-3" role="note" data-gasto-conserto>
            <p className="text-[14px] font-medium text-grafite">É conserto de um aparelho do estoque?</p>
            <p className="mt-0.5 text-[13px] text-suave">Some no custo dele: assim o lucro da venda daquele aparelho sai certo. Conserto de aparelho já vendido é Garantia.</p>
            <button
              type="button"
              disabled={!valor}
              onClick={() => setConserto(true)}
              className="mt-2 inline-flex h-9 items-center rounded-full bg-grafite px-3.5 text-[13.5px] font-medium text-creme disabled:opacity-50"
              data-gasto-ir-conserto
            >
              {valor ? 'Escolher o aparelho' : 'Informe o valor primeiro'}
            </button>
          </div>
        )}

        {/* Como pagou */}
        <fieldset>
          <legend className="mb-1.5 block text-[14px] font-medium text-grafite">Como pagou</legend>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Forma de pagamento">
            {FORMAS_PAGAMENTO.map((f) => {
              const ativo = forma === f.id
              return (
                <button
                  key={f.id}
                  type="button"
                  role="radio"
                  aria-checked={ativo}
                  onClick={() => setForma(ativo && editando ? null : f.id)}
                  className={`h-10 rounded-full border px-4 text-[13.5px] font-medium transition-colors ${ativo ? 'border-grafite bg-grafite text-creme' : 'border-linha-forte bg-papel text-grafite hover:border-grafite'}`}
                  data-gasto-forma={f.id}
                >
                  {f.rotulo}
                </button>
              )
            })}
          </div>
          {forma === 'credito' && !cartao && (
            <p className="mt-1.5 text-[12.5px] text-suave">Se for o cartão da loja, informe em Gastos › Cartão da loja o dia que a fatura fecha e vence: o caixa passa a descontar no dia da fatura.</p>
          )}
        </fieldset>

        <Field label="Para quem (opcional)">
          <input
            type="text"
            maxLength={80}
            list="gasto-nomes"
            placeholder="Ex.: Posto Ipiranga, Gráfica, Contador"
            value={pagoA}
            onChange={(e) => setPagoA(e.target.value)}
            className={inputClass}
            data-gasto-pago-a
          />
          <datalist id="gasto-nomes">
            {nomes.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
        </Field>

        {/* Quando */}
        <div>
          <span className="mb-1.5 block text-[14px] font-medium text-grafite">
            {editando ? 'Quando pagou' : tipo === 'unico' ? 'Quando pagou (ou vai ser cobrado)' : tipo === 'parcelado' ? 'Dia da 1ª parcela' : 'Dia da cobrança (a 1ª)'}
          </span>
          <div className="flex items-center gap-2">
            {[
              { rotulo: 'Hoje', dia: hoje },
              { rotulo: 'Ontem', dia: somarDias(hoje, -1) },
            ].map((o) => (
              <button
                key={o.rotulo}
                type="button"
                aria-pressed={data === o.dia}
                onClick={() => setData(o.dia)}
                className={`h-11 shrink-0 rounded-full border px-4 text-[13.5px] font-medium transition-colors ${data === o.dia ? 'border-grafite bg-grafite text-creme' : 'border-linha-forte bg-papel text-grafite hover:border-grafite'}`}
              >
                {o.rotulo}
              </button>
            ))}
            <div className="min-w-0 flex-1">
              <DateInput value={data} max={editando ? hoje : undefined} onChange={(e) => setData(e.target.value)} aria-label="Data do gasto" />
            </div>
          </div>
          {!editando && tipo !== 'unico' && data && <p className="mt-1.5 text-[12.5px] text-suave">Cobrado todo dia {Number(data.slice(8, 10))}{Number(data.slice(8, 10)) > 28 ? ' (ou no último dia, nos meses mais curtos)' : ''}.</p>}
          {faturaEm && <p className="mt-1.5 text-[12.5px] text-suave" data-gasto-fatura>No cartão da loja: sai do caixa no dia {formatDate(faturaEm)}, com a fatura.</p>}
        </div>

        {!editando && (tipo !== 'unico' || futuro) && (
          <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-2xl border border-linha px-4 py-3">
            <input type="checkbox" checked={automatico} onChange={(e) => setAutomatico(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-grafite" data-gasto-automatico />
            <span>
              <span className="block text-[14px] font-medium text-grafite">Cobrado sozinho no dia</span>
              <span className="block text-[12.5px] text-suave">Cartão ou débito automático: no dia, vira pago sem você precisar marcar. Sem isso, fica em A pagar até você pagar.</span>
            </span>
          </label>
        )}

        {!editando && plano.length > 0 && (tipo !== 'unico' || futuro) && (
          <div className="rounded-2xl border border-linha bg-vitrine px-4 py-3 text-[13.5px]" data-gasto-plano>
            {tipo === 'parcelado' ? (
              <>
                <p className="font-medium text-grafite">
                  {plano.length}x de {formatBRL(plano[plano.length - 1]!.valor)}
                  {plano[0]!.valor !== plano[plano.length - 1]!.valor ? ` (a 1ª de ${formatBRL(plano[0]!.valor)})` : ''} · total {formatBRL(totalPlanejado(plano))}
                </p>
                <p className="mt-0.5 text-suave">
                  {plano.filter((l) => l.status === 'quitada').length > 0 ? `${plano.filter((l) => l.status === 'quitada').length} já paga(s), entram nos gastos. ` : ''}
                  {plano.filter((l) => l.status === 'pendente').length > 0
                    ? `${plano.filter((l) => l.status === 'pendente').length} a pagar, de ${formatDate(plano.find((l) => l.status === 'pendente')!.data_vencimento)} a ${formatDate(plano[plano.length - 1]!.data_vencimento)}.`
                    : ''}
                </p>
              </>
            ) : tipo === 'fixo' ? (
              <p className="text-grafite">
                <span className="font-medium">{formatBRL(plano[0]!.valor)} todo mês.</span>{' '}
                <span className="text-suave">{futuro ? `A 1ª cobrança é em ${formatDate(data)}; ` : 'A deste mês entra nos gastos; '}a do mês seguinte aparece sozinha em A pagar.</span>
              </p>
            ) : (
              <p className="text-grafite">
                <span className="font-medium">Vai ser cobrado em {formatDate(data)}.</span> <span className="text-suave">Fica nas próximas cobranças e entra nos gastos quando for pago.</span>
              </p>
            )}
          </div>
        )}


        {/* Comprovante */}
        {!editando && (
          <div>
            <input
              ref={arquivo}
              type="file"
              accept="image/*,.heic,.heif"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null
                setComprovante(f)
                setLido(null)
                if (f) void lerFoto(f)
              }}
              data-gasto-arquivo
            />
            {comprovante ? (
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-linha px-4 py-2.5 text-[13.5px]">
                <span className="min-w-0 truncate text-grafite">{lendo ? 'Lendo o comprovante…' : `Comprovante: ${comprovante.name}`}</span>
                <button
                  type="button"
                  onClick={() => {
                    setComprovante(null)
                    if (arquivo.current) arquivo.current.value = ''
                  }}
                  className="shrink-0 font-medium text-loss"
                >
                  Tirar
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => arquivo.current?.click()} className="inline-flex h-10 items-center gap-1.5 rounded-full border border-linha-forte bg-papel px-4 text-[13.5px] font-medium text-grafite hover:border-grafite" data-gasto-anexar>
                + Foto do comprovante (opcional)
              </button>
            )}
            {lido && (
              <p className="mt-1.5 text-[12.5px] text-suave" role="status" data-gasto-lido>
                {lido}
              </p>
            )}
          </div>
        )}

        {verObs ? (
          <Field label="Observação">
            <textarea value={observacoes} maxLength={500} onChange={(e) => setObservacoes(e.target.value)} className={inputClass} rows={2} data-gasto-obs />
          </Field>
        ) : (
          <button type="button" onClick={() => setVerObs(true)} className="text-[13.5px] font-medium text-suave underline underline-offset-2">
            + Observação
          </button>
        )}

        {!editando && (
          <details className="rounded-2xl bg-vitrine px-4 py-3 text-[13px] text-suave">
            <summary className="cursor-pointer font-medium text-grafite">O que não entra em gastos</summary>
            <ul className="mt-2 list-disc space-y-1 pl-4">
              <li>Compra de aparelho: vai no Estoque, com o custo dele.</li>
              <li>Dinheiro que você tira para você: é retirada (Resumo).</li>
              <li>Repasse ao dono de um consignado: é marcado na consignação.</li>
              <li>Taxa do cartão de cada venda: já sai do lucro da venda.</li>
              <li>Conserto de aparelho do estoque: soma no custo do aparelho.</li>
            </ul>
          </details>
        )}

        {erro && <ErrorMessage message={erro} />}

        {repetido && (
          <div className="rounded-2xl border border-stale/40 bg-stale/10 px-4 py-3" role="alert" data-gasto-repetido>
            <p className="text-[14px] font-medium text-grafite">Parece repetido</p>
            <p className="mt-0.5 text-[13px] text-suave">
              Já tem {formatBRL(repetido.valor)} em {categoriaDoGasto(repetido)} no dia {formatDate(repetido.data_pagamento!)}
              {repetido.descricao ? ` (${repetido.descricao})` : ''}
              {repetido.forma_pagamento ? `, no ${rotuloForma(repetido.forma_pagamento)?.toLowerCase()}` : ''}. Lançar outro igual?
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" onClick={() => void salvar(undefined, true)} disabled={salvando} className="inline-flex h-9 items-center rounded-full bg-grafite px-3.5 text-[13.5px] font-medium text-creme disabled:opacity-50" data-gasto-mesmo-assim>
                Lançar mesmo assim
              </button>
              <button type="button" onClick={onClose} className="inline-flex h-9 items-center rounded-full border border-linha-forte bg-papel px-3.5 text-[13.5px] font-medium text-grafite" data-gasto-nao-lancar>
                Não, é o mesmo
              </button>
            </div>
          </div>
        )}

        {!repetido && (
          <button type="submit" disabled={salvando || lendo} className="min-h-12 w-full rounded-full bg-grafite px-4 text-[15.5px] font-medium text-creme transition-opacity disabled:opacity-50" data-gasto-salvar>
            {salvando || lendo ? (lendo ? 'Lendo o comprovante…' : 'Salvando…') : editando ? 'Salvar alterações' : !valor ? 'Lançar gasto' : tipo === 'parcelado' && plano.length ? `Lançar ${plano.length}x · ${formatBRL(totalPlanejado(plano))}` : tipo === 'fixo' ? `Lançar ${formatBRL(valor)} todo mês` : `Lançar ${formatBRL(valor)}`}
          </button>
        )}
      </form>
    </Modal>
  )
}
