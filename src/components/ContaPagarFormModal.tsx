import { useState, type FormEvent } from 'react'
import { Modal } from './Modal'
import { Field, inputClass } from './Field'
import { DateInput } from './DateInput'
import { ErrorMessage } from './ErrorMessage'
import { Button } from './Button'
import { TipoRepeticao } from './TipoRepeticao'
import { todayISO } from '../lib/calculations'
import type { ContaPagar, Fornecedor } from '../types/domain'
import { CATEGORIAS_GASTO } from '../lib/gastos'
import type { ContaPagarInput } from '../hooks/useContasPagar'

interface Props {
  fornecedores: Fornecedor[]
  contaInicial?: (Omit<ContaPagar, 'data_vencimento'> & { data_vencimento: string | null }) | null
  onClose: () => void
  onSubmit: (input: ContaPagarInput) => Promise<{ error: string | null }>
}

export function ContaPagarFormModal({ fornecedores, contaInicial, onClose, onSubmit }: Props) {
  const [descricao, setDescricao] = useState(contaInicial?.descricao ?? '')
  const [categoria, setCategoria] = useState(contaInicial?.categoria ?? '')
  const [fornecedorId, setFornecedorId] = useState(contaInicial?.fornecedor_id ?? '')
  const [valor, setValor] = useState(contaInicial?.valor ?? 0)
  const [dataVencimento, setDataVencimento] = useState(contaInicial?.data_vencimento ?? todayISO())
  const [recorrente, setRecorrente] = useState(contaInicial?.recorrente ?? false)
  // Sem data (pedido do Pedro, 30/12/2026): só para conta que não se repete.
  const [semData, setSemData] = useState(!!contaInicial && !contaInicial.data_vencimento)
  const [observacoes, setObservacoes] = useState(contaInicial?.observacoes ?? '')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!descricao.trim()) {
      setError('Descreva a conta.')
      return
    }
    if (valor <= 0) {
      setError('Informe um valor maior que zero.')
      return
    }
    const usarSemData = semData && !recorrente
    if (!usarSemData && !dataVencimento) {
      setError('Escolha o vencimento ou marque Sem data.')
      return
    }
    setSubmitting(true)
    setError(null)

    const input: ContaPagarInput = {
      fornecedor_id: fornecedorId || null,
      descricao: descricao.trim(),
      categoria: categoria.trim() || null,
      valor,
      data_vencimento: usarSemData ? null : dataVencimento,
      recorrente,
      observacoes: observacoes.trim() || null,
    }

    const { error } = await onSubmit(input)
    setSubmitting(false)
    if (error) setError(error)
    else onClose()
  }

  return (
    <Modal title={contaInicial ? 'Editar conta a pagar' : 'Nova conta a pagar'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-3">
        <Field label="Descrição">
          <input
            type="text"
            required
            autoFocus
            placeholder="Ex.: Aluguel, internet, fornecedor..."
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
            className={inputClass}
          />
        </Field>

        <div className="grid grid-cols-2 gap-2">
          <Field label="Categoria">
            {/* As mesmas categorias dos Gastos: quando a conta é paga, ela entra no lugar certo. */}
            <select value={categoria} onChange={(e) => setCategoria(e.target.value)} className={inputClass} data-conta-categoria>
              <option value="">Escolher…</option>
              {CATEGORIAS_GASTO.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
              {categoria && !(CATEGORIAS_GASTO as readonly string[]).includes(categoria) && <option value={categoria}>{categoria} (antiga)</option>}
            </select>
          </Field>
          <Field label="Fornecedor">
            <select value={fornecedorId} onChange={(e) => setFornecedorId(e.target.value)} className={inputClass}>
              <option value="">Nenhum</option>
              {fornecedores.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.nome}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Field label="Valor (R$)">
            <input
              type="number"
              min={0}
              step={0.01}
              inputMode="decimal"
              value={valor || ''}
              onChange={(e) => setValor(Number(e.target.value))}
              className={inputClass}
            />
          </Field>
          <Field label="Vencimento">
            {semData && !recorrente ? (
              <div className="flex min-h-11 items-center rounded-2xl border border-dashed border-linha-forte bg-vitrine/60 px-3.5 text-[15px] text-suave" data-campo="sem-data">
                Sem data
              </div>
            ) : (
              <DateInput required value={dataVencimento} onChange={(e) => setDataVencimento(e.target.value)} />
            )}
          </Field>
        </div>
        {!recorrente && (
          <div>
            <button
              type="button"
              aria-pressed={semData}
              onClick={() => setSemData((v) => !v)}
              className={`min-h-10 rounded-full border px-4 text-[14px] font-medium transition-colors ${semData ? 'border-grafite bg-grafite text-creme' : 'border-linha-forte bg-papel text-grafite hover:border-grafite'}`}
              data-botao-sem-data
            >
              {semData ? '✓ Sem data' : 'Sem data'}
            </button>
            {semData && <p className="mt-1.5 text-[12.5px] text-suave">Fica na lista como &quot;Sem data&quot; e soma no total a pagar. Não entra no calendário nem nos avisos de atraso.</p>}
          </div>
        )}

        <TipoRepeticao tipo="pagar" fixa={recorrente} onChange={setRecorrente} />

        <Field label="Observações">
          <textarea value={observacoes} onChange={(e) => setObservacoes(e.target.value)} className={inputClass} rows={2} />
        </Field>

        {error && <ErrorMessage message={error} />}

        <Button type="submit" variant="primary" fullWidth disabled={submitting}>
          {submitting ? 'Salvando…' : contaInicial ? 'Salvar alterações' : 'Salvar conta'}
        </Button>
      </form>
    </Modal>
  )
}
