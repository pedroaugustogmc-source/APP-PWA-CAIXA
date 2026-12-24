import { useState } from 'react'
import { PessoalLinkCard } from '../components/PessoalLinkCard'
import { useContasPagar } from '../hooks/useContasPagar'
import { useFornecedores } from '../hooks/useFornecedores'
import { resumoContas } from '../lib/financeiro'
import { todayISO } from '../lib/calculations'
import { formatBRL, formatDate } from '../lib/format'
import { FinanceiroSubNav } from '../components/FinanceiroSubNav'
import { StatusContaBadge } from '../components/StatusContaBadge'
import { ContaPagarFormModal } from '../components/ContaPagarFormModal'
import { Card } from '../components/Card'
import { Button } from '../components/Button'
import { LoadingSpinner } from '../components/LoadingSpinner'
import { ErrorMessage } from '../components/ErrorMessage'
import { IconPlus, IconTrash } from '../components/icons'

export function ContasPagarPage() {
  const { contas, loading, error, criar, editar, marcarQuitada, reabrir, cancelar, remover } = useContasPagar()
  const { fornecedores } = useFornecedores()
  const [mostrarQuitadas, setMostrarQuitadas] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [erroAcao, setErroAcao] = useState<string | null>(null)

  const resumo = resumoContas(contas)
  const visiveis = contas.filter((c) => (mostrarQuitadas ? true : c.status !== 'cancelada'))
  const editando = contas.find((c) => c.id === editandoId) ?? null

  function fechar() {
    setShowForm(false)
    setEditandoId(null)
  }

  async function executarAcao(acao: () => Promise<{ error: string | null }>) {
    setErroAcao(null)
    const { error } = await acao()
    if (error) setErroAcao(error)
  }

  async function handleExcluir(id: string, descricao: string) {
    if (!confirm(`Excluir "${descricao}" definitivamente?`)) return
    await executarAcao(() => remover(id))
  }

  return (
    <div>
      <FinanceiroSubNav />

      <div className="mb-4 grid grid-cols-2 gap-3">
        <Card>
          <p className="text-xs font-medium text-slate-500">Total pendente</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">{formatBRL(resumo.totalPendente)}</p>
        </Card>
        <Card>
          <p className="text-xs font-medium text-slate-500">Atrasado ({resumo.quantidadeAtrasada})</p>
          <p className={`mt-1 text-xl font-bold tabular-nums ${resumo.quantidadeAtrasada > 0 ? 'text-loss' : 'text-slate-900'}`}>
            {formatBRL(resumo.totalAtrasado)}
          </p>
        </Card>
      </div>

      <div className="mb-4 flex items-center justify-between">
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={mostrarQuitadas} onChange={(e) => setMostrarQuitadas(e.target.checked)} className="h-4 w-4 accent-slate-900" />
          Mostrar canceladas
        </label>
        <Button variant="primary" size="sm" onClick={() => setShowForm(true)}>
          <IconPlus className="h-3.5 w-3.5" /> Nova
        </Button>
      </div>

      {loading && <LoadingSpinner />}
      {error && <ErrorMessage message={error} />}
      {erroAcao && <ErrorMessage message={erroAcao} />}
      {!loading && visiveis.length === 0 && <p className="py-8 text-center text-sm text-slate-400">Nenhuma conta a pagar cadastrada.</p>}

      <ul className="space-y-3">
        {visiveis.map((conta) => (
          <li key={conta.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-semibold text-slate-900">{conta.descricao}</p>
                <p className="text-xs text-slate-500">
                  {conta.fornecedor?.nome ? `${conta.fornecedor.nome} · ` : ''}
                  {conta.categoria ? `${conta.categoria} · ` : ''}
                  Vence {formatDate(conta.data_vencimento)}
                  {conta.data_pagamento ? ` · pago em ${formatDate(conta.data_pagamento)}` : ''}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="font-semibold tabular-nums text-slate-900">{formatBRL(conta.valor)}</p>
                <StatusContaBadge status={conta.status} dataVencimento={conta.data_vencimento} />
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              {conta.status === 'pendente' && (
                <>
                  <Button variant="primary" size="sm" onClick={() => executarAcao(() => marcarQuitada(conta.id, todayISO()))}>
                    Marcar paga
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => setEditandoId(conta.id)}>
                    Editar
                  </Button>
                  <Button variant="danger" size="sm" onClick={() => executarAcao(() => cancelar(conta.id))}>
                    Cancelar
                  </Button>
                </>
              )}
              {conta.status === 'quitada' && (
                <Button variant="secondary" size="sm" onClick={() => executarAcao(() => reabrir(conta.id))}>
                  Reabrir
                </Button>
              )}
              <button
                type="button"
                onClick={() => handleExcluir(conta.id, conta.descricao)}
                aria-label="Excluir"
                className="ml-auto rounded-md p-1.5 text-slate-400 transition-colors hover:bg-loss/10 hover:text-loss"
              >
                <IconTrash className="h-4 w-4" />
              </button>
            </div>
          </li>
        ))}
      </ul>

      <div className="pt-2">
        <PessoalLinkCard />
      </div>

      {(showForm || editando) && (
        <ContaPagarFormModal
          fornecedores={fornecedores}
          contaInicial={editando}
          onClose={fechar}
          onSubmit={(input) => (editando ? editar(editando.id, input) : criar(input))}
        />
      )}
    </div>
  )
}
