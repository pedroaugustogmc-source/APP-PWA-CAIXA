import { useState, type FormEvent, type ReactNode } from 'react'
import { Modal } from './Modal'
import { Field, inputClass } from './Field'
import { DateInput } from './DateInput'
import { ErrorMessage } from './ErrorMessage'
import { Button } from './Button'
import { CampoReais } from './CampoReais'
import { todayISO } from '../lib/calculations'
import {
  AVISOS_PADRAO,
  AVISOS_RECEBER,
  EXPLICACAO_TIPO,
  descricaoPadrao,
  descricaoParcela,
  gerarParcelas,
  resumoEntrada,
  semSufixoParcela,
  type AvisoReceber,
  type TipoEntrada,
} from '../lib/receberForm'
import type { ContaReceber } from '../types/domain'
import type { ContaReceberInput } from '../hooks/useContasReceber'

// A receber no modelo novo (pedido do Pedro, 25/12/2026): quem vai pagar, do quê, valor, primeiro mês,
// tipo Mensal, Avulsa ou Parcelada, valor sempre igual ou que muda, e quando avisar.

interface Props {
  contaInicial?: (Omit<ContaReceber, 'data_vencimento'> & { data_vencimento: string | null }) | null
  /** Valores sugeridos para uma entrada nova (ex.: o que falta receber de uma venda). */
  padrao?: Partial<ContaReceberInput>
  onClose: () => void
  onSubmit: (input: ContaReceberInput | ContaReceberInput[]) => Promise<{ error: string | null }>
}

function Segmento<T extends string>({ opcoes, valor, onChange, rotulo }: { opcoes: { valor: T; titulo: string }[]; valor: T; onChange: (v: T) => void; rotulo: string }) {
  return (
    <div
      role="radiogroup"
      aria-label={rotulo}
      className="grid gap-1 rounded-2xl bg-vitrine p-1"
      style={{ gridTemplateColumns: `repeat(${opcoes.length}, minmax(0, 1fr))` }}
    >
      {opcoes.map((o) => {
        const ativo = o.valor === valor
        return (
          <button
            key={o.valor}
            type="button"
            role="radio"
            aria-checked={ativo}
            onClick={() => onChange(o.valor)}
            className={`min-h-11 rounded-xl px-2 text-[14.5px] transition-colors ${
              ativo ? 'bg-papel font-semibold text-grafite shadow-[0_1px_3px_rgba(44,45,43,0.14)]' : 'font-medium text-suave hover:text-grafite'
            }`}
          >
            {o.titulo}
          </button>
        )
      })}
    </div>
  )
}

function Rotulo({ children }: { children: ReactNode }) {
  return <p className="mb-1.5 text-sm text-slate-600">{children}</p>
}

export function ContaReceberFormModal({ contaInicial, padrao, onClose, onSubmit }: Props) {
  const editando = !!contaInicial
  const eraParcela = !!contaInicial?.parcelas
  const tipoInicial: TipoEntrada = eraParcela ? 'parcelada' : (contaInicial?.recorrente ?? padrao?.recorrente) ? 'mensal' : contaInicial || padrao ? 'avulsa' : 'mensal'

  const [quem, setQuem] = useState(contaInicial?.cliente_nome ?? padrao?.cliente_nome ?? '')
  const [doQue, setDoQue] = useState(() => {
    const d = contaInicial?.descricao ?? padrao?.descricao ?? ''
    if (eraParcela) return semSufixoParcela(d)
    return d === 'Entrada mensal' || d === 'Entrada avulsa' ? '' : d
  })
  const [valor, setValor] = useState(contaInicial?.valor ?? padrao?.valor ?? 0)
  const [data, setData] = useState(contaInicial?.data_vencimento ?? todayISO())
  // Sem data (pedido do Pedro, 30/12/2026): só para entrada avulsa.
  const [semData, setSemData] = useState(!!contaInicial && !contaInicial.data_vencimento)
  const [tipo, setTipo] = useState<TipoEntrada>(tipoInicial)
  const [variavel, setVariavel] = useState(contaInicial?.valor_variavel ?? false)
  const [parcelas, setParcelas] = useState(2)
  // Vindo de uma venda, o valor é o que falta receber: na parcelada ele é o total.
  const [valorEhTotal, setValorEhTotal] = useState(!!padrao?.valor)
  const [avisar, setAvisar] = useState<AvisoReceber[]>(() => (contaInicial?.avisar ? AVISOS_RECEBER.map((o) => o.chave).filter((k) => contaInicial.avisar!.includes(k)) : AVISOS_PADRAO))
  const [contato, setContato] = useState(contaInicial?.cliente_contato ?? padrao?.cliente_contato ?? '')
  const [observacoes, setObservacoes] = useState(contaInicial?.observacoes ?? '')
  const [maisDetalhes, setMaisDetalhes] = useState(!!(contaInicial?.cliente_contato || contaInicial?.observacoes))
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const criandoParcelas = tipo === 'parcelada' && !editando
  const resumo = resumoEntrada({ tipo: eraParcela ? 'avulsa' : tipo, primeira: data || todayISO(), valor, variavel, parcelas, valorEhTotal })

  function alternarAviso(chave: AvisoReceber) {
    setAvisar((a) => (a.includes(chave) ? a.filter((x) => x !== chave) : AVISOS_RECEBER.map((o) => o.chave).filter((k) => k === chave || a.includes(k))))
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!quem.trim() && !doQue.trim()) {
      setError('Diga quem vai pagar.')
      return
    }
    if (valor <= 0) {
      setError('Informe um valor maior que zero.')
      return
    }
    const usarSemData = semData && tipo === 'avulsa' && !eraParcela
    if (!data && !usarSemData) {
      setError(tipo === 'mensal' ? 'Escolha o primeiro mês.' : 'Escolha a data.')
      return
    }
    if (criandoParcelas && (parcelas < 2 || parcelas > 120)) {
      setError('Escolha de 2 a 120 parcelas.')
      return
    }
    setSubmitting(true)
    setError(null)

    const comum = {
      venda_id: contaInicial?.venda_id ?? padrao?.venda_id ?? null,
      cliente_nome: quem.trim() || null,
      cliente_contato: contato.trim() || null,
      observacoes: observacoes.trim() || null,
      avisar,
    }
    let entrada: ContaReceberInput | ContaReceberInput[]
    if (criandoParcelas) {
      const serie = crypto.randomUUID()
      entrada = gerarParcelas(data, parcelas, valor, valorEhTotal).map((p) => ({
        ...comum,
        descricao: descricaoParcela(doQue, p.parcela, parcelas),
        valor: p.valor,
        data_vencimento: p.data,
        recorrente: false,
        valor_variavel: false,
        serie_id: serie,
        parcela: p.parcela,
        parcelas,
      }))
    } else if (eraParcela) {
      entrada = {
        ...comum,
        descricao: descricaoParcela(doQue, contaInicial!.parcela!, contaInicial!.parcelas!),
        valor,
        data_vencimento: data,
        recorrente: false,
        valor_variavel: false,
      }
    } else {
      entrada = {
        ...comum,
        descricao: doQue.trim() || descricaoPadrao(tipo),
        valor,
        data_vencimento: usarSemData ? null : data,
        recorrente: tipo === 'mensal',
        valor_variavel: tipo === 'mensal' && variavel,
      }
    }

    const { error } = await onSubmit(entrada)
    setSubmitting(false)
    if (error) setError(error)
    else onClose()
  }

  const opcoesTipo: { valor: TipoEntrada; titulo: string }[] = editando
    ? [
        { valor: 'mensal', titulo: 'Mensal' },
        { valor: 'avulsa', titulo: 'Avulsa' },
      ]
    : [
        { valor: 'mensal', titulo: 'Mensal' },
        { valor: 'avulsa', titulo: 'Avulsa' },
        { valor: 'parcelada', titulo: 'Parcelada' },
      ]

  const rotuloValor = eraParcela ? 'Valor desta parcela' : tipo === 'mensal' ? 'Valor por mês' : tipo === 'avulsa' ? 'Valor' : valorEhTotal ? 'Valor total' : 'Valor de cada parcela'
  const rotuloData = eraParcela ? 'Vencimento' : tipo === 'mensal' ? (editando ? 'Vencimento' : 'Primeiro mês') : tipo === 'avulsa' ? 'Quando' : 'Primeira parcela'

  return (
    <Modal title={editando ? 'Editar entrada' : 'Nova entrada'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4" data-form-receber>
        <Field label="Quem vai pagar">
          <input type="text" autoFocus placeholder="Ex.: João, Maria da loja, Carlos" value={quem} onChange={(e) => setQuem(e.target.value)} className={inputClass} data-campo="quem" />
        </Field>

        <Field label="Do quê (opcional)">
          <input type="text" placeholder="Ex.: iPhone 13 da Bia, aluguel, comissão" value={doQue} onChange={(e) => setDoQue(e.target.value)} className={inputClass} data-campo="do-que" />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label={rotuloValor}>
            <CampoReais valor={valor} onValor={setValor} data-campo="valor" />
          </Field>
          <Field label={rotuloData}>
            {semData && tipo === 'avulsa' && !eraParcela ? (
              <div className="flex min-h-11 items-center rounded-2xl border border-dashed border-linha-forte bg-vitrine/60 px-3.5 text-[15px] text-suave" data-campo="sem-data">
                Sem data
              </div>
            ) : (
              <DateInput required value={data} onChange={(e) => setData(e.target.value)} data-campo="data" />
            )}
          </Field>
        </div>

        {tipo === 'avulsa' && !eraParcela && (
          <button
            type="button"
            aria-pressed={semData}
            onClick={() => setSemData((v) => !v)}
            className={`-mt-1 min-h-10 rounded-full border px-4 text-[14px] font-medium transition-colors ${semData ? 'border-grafite bg-grafite text-creme' : 'border-linha-forte bg-papel text-grafite hover:border-grafite'}`}
            data-botao-sem-data
          >
            {semData ? '✓ Sem data' : 'Sem data'}
          </button>
        )}

        {eraParcela ? (
          <p className="rounded-2xl bg-vitrine px-4 py-3 text-[13.5px] text-grafite" data-aviso-parcela>
            Parcela {contaInicial!.parcela} de {contaInicial!.parcelas}. O que mudar aqui vale só para esta parcela.
          </p>
        ) : (
          <div>
            <Rotulo>Tipo da entrada</Rotulo>
            <Segmento rotulo="Tipo da entrada" opcoes={opcoesTipo} valor={tipo} onChange={setTipo} />
            <p className="mt-2.5 text-[14px] leading-relaxed text-suave" data-explicacao-tipo>
              {EXPLICACAO_TIPO[tipo]}
            </p>
          </div>
        )}

        {tipo === 'mensal' && !eraParcela && (
          <div>
            <Rotulo>O valor é sempre o mesmo?</Rotulo>
            <Segmento
              rotulo="O valor é sempre o mesmo?"
              opcoes={[
                { valor: 'igual', titulo: 'Sempre igual' },
                { valor: 'muda', titulo: 'Muda todo mês' },
              ]}
              valor={variavel ? 'muda' : 'igual'}
              onChange={(v) => setVariavel(v === 'muda')}
            />
          </div>
        )}

        {criandoParcelas && (
          <div className="grid grid-cols-[auto_1fr] items-end gap-3">
            <div>
              <Rotulo>Quantas parcelas</Rotulo>
              <div className="flex items-center rounded-2xl border border-linha-forte bg-papel">
                <button type="button" aria-label="Menos uma parcela" onClick={() => setParcelas((n) => Math.max(2, n - 1))} className="h-11 w-11 text-xl text-grafite">
                  −
                </button>
                <input
                  type="text"
                  inputMode="numeric"
                  aria-label="Quantas parcelas"
                  value={parcelas}
                  onChange={(e) => setParcelas(Math.min(120, Number(e.target.value.replace(/\D/g, '')) || 0))}
                  onBlur={() => setParcelas((n) => Math.min(120, Math.max(2, n)))}
                  className="h-11 w-10 border-0 bg-transparent text-center text-base font-semibold tabular-nums text-grafite focus:outline-none"
                  data-campo="parcelas"
                />
                <button type="button" aria-label="Mais uma parcela" onClick={() => setParcelas((n) => Math.min(120, n + 1))} className="h-11 w-11 text-xl text-grafite">
                  +
                </button>
              </div>
            </div>
            <div>
              <Rotulo>O valor digitado é</Rotulo>
              <Segmento
                rotulo="O valor digitado é"
                opcoes={[
                  { valor: 'parcela', titulo: 'De cada parcela' },
                  { valor: 'total', titulo: 'O total' },
                ]}
                valor={valorEhTotal ? 'total' : 'parcela'}
                onChange={(v) => setValorEhTotal(v === 'total')}
              />
            </div>
          </div>
        )}

        {!eraParcela && (
          <div className="rounded-2xl bg-vitrine px-4 py-3.5" data-resumo-entrada>
            {semData && tipo === 'avulsa' ? (
              <>
                <p className="text-[15px] font-semibold text-grafite">Uma vez só, sem data</p>
                <p className="mt-0.5 text-[14px] leading-relaxed text-suave">Fica na lista como &quot;Sem data&quot; e soma no total para receber. Não entra na previsão nem nos avisos de atraso. Quando combinar o dia, é só editar.</p>
              </>
            ) : (
              <>
                <p className="text-[15px] font-semibold text-grafite">{resumo.titulo}</p>
                <p className="mt-0.5 text-[14px] leading-relaxed text-suave">{resumo.texto}</p>
              </>
            )}
          </div>
        )}

        <div className="border-t border-linha pt-3.5">
          <Rotulo>Avisar</Rotulo>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Avisar">
            {AVISOS_RECEBER.map((o) => {
              const ligado = avisar.includes(o.chave)
              return (
                <button
                  key={o.chave}
                  type="button"
                  aria-pressed={ligado}
                  onClick={() => alternarAviso(o.chave)}
                  data-aviso={o.chave}
                  className={`min-h-11 rounded-full border px-4 text-[14.5px] font-medium transition-colors ${
                    ligado ? 'border-grafite bg-grafite text-creme' : 'border-linha-forte bg-papel text-grafite hover:border-grafite'
                  }`}
                >
                  {ligado ? `✓ ${o.rotulo}` : o.rotulo}
                </button>
              )
            })}
          </div>
          {avisar.length === 0 && <p className="mt-2 text-[13px] text-suave">Sem aviso no celular. A entrada continua na lista e nos Avisos.</p>}
        </div>

        <div>
          <button type="button" onClick={() => setMaisDetalhes((v) => !v)} aria-expanded={maisDetalhes} className="text-[14px] font-medium text-grafite underline underline-offset-4">
            {maisDetalhes ? 'Esconder detalhes' : 'Mais detalhes (contato e observações)'}
          </button>
          {maisDetalhes && (
            <div className="mt-3 space-y-3">
              <Field label="WhatsApp de quem paga (opcional)">
                <input type="text" inputMode="tel" placeholder="Ex.: (99) 98123-4567" value={contato} onChange={(e) => setContato(e.target.value)} className={inputClass} />
              </Field>
              <Field label="Observações (opcional)">
                <textarea value={observacoes} onChange={(e) => setObservacoes(e.target.value)} className={inputClass} rows={2} />
              </Field>
            </div>
          )}
        </div>

        {error && <ErrorMessage message={error} />}

        <Button type="submit" variant="primary" fullWidth disabled={submitting}>
          {submitting ? 'Salvando…' : editando ? 'Salvar alterações' : criandoParcelas ? `Salvar ${parcelas} parcelas` : 'Salvar entrada'}
        </Button>
      </form>
    </Modal>
  )
}
