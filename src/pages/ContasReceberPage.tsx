import { useState } from 'react'
import { useContasReceber } from '../hooks/useContasReceber'
import { resumoContas } from '../lib/financeiro'
import { todayISO } from '../lib/calculations'
import { formatBRL, formatDate } from '../lib/format'
import { FinanceiroSubNav } from '../components/FinanceiroSubNav'
import { EtiquetaRepeticao } from '../components/TipoRepeticao'
import { semSufixoParcela } from '../lib/receberForm'
import { totalFixasPorMes } from '../lib/resumoFinanceiro'
import { CobrancaEParte } from '../components/FinanceiroNovo'
import { StatusContaBadge } from '../components/StatusContaBadge'
import { ContaReceberFormModal } from '../components/ContaReceberFormModal'
import { useAbrirPeloEstado } from '../hooks/useAbrirPeloEstado'
import { Card } from '../components/Card'
import { Button } from '../components/Button'
import { LoadingSpinner } from '../components/LoadingSpinner'
import { ErrorMessage } from '../components/ErrorMessage'
import { IconPlus, IconTrash } from '../components/icons'

export function ContasReceberPage() {
  const { contas, semData, loading, error, criar, editar, marcarRecebida, reabrir, cancelar, remover, refetch } = useContasReceber()
  const [mostrarCanceladas, setMostrarCanceladas] = useState(false)
  const [filtroTipo, setFiltroTipo] = useState<'todas' | 'fixas' | 'avulsas'>('todas')
  const [showForm, setShowForm] = useState(false)
  const [editandoId, setEditandoId] = useState<string | null>(null)
  // Busca universal: abre o item escolhido.
  useAbrirPeloEstado('editar', setEditandoId)
  const [erroAcao, setErroAcao] = useState<string | null>(null)

  const resumo = resumoContas(contas)
  const fixas = totalFixasPorMes(contas)
  // Sem data (0063): no fim da lista e somando no total pendente.
  const semDataPendente = semData.filter((c) => c.status === 'pendente').reduce((t, c) => t + Number(c.valor), 0)
  const todas = [...contas, ...semData] as (Omit<(typeof contas)[number], 'data_vencimento'> & { data_vencimento: string | null })[]
  const visiveis = todas.filter((c) => (mostrarCanceladas ? true : c.status !== 'cancelada')).filter((c) => (filtroTipo === 'todas' ? true : filtroTipo === 'fixas' ? !!c.recorrente : !c.recorrente))
  const editando = todas.find((c) => c.id === editandoId) ?? null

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
      <h2 className="mb-3 text-[22px] font-semibold tracking-[-0.01em] text-grafite">Contas a receber</h2>

      <div className="mb-4 grid grid-cols-2 gap-3">
        <Card>
          <p className="text-xs font-medium text-slate-500">Total pendente</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">{formatBRL(resumo.totalPendente.plus(semDataPendente))}</p>
          {semDataPendente > 0 && <p className="mt-0.5 text-[12px] text-suave">{formatBRL(semDataPendente)} sem data</p>}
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
          <input
            type="checkbox"
            checked={mostrarCanceladas}
            onChange={(e) => setMostrarCanceladas(e.target.checked)}
            className="h-4 w-4 accent-slate-900"
          />
          Mostrar canceladas
        </label>
        <Button variant="primary" size="sm" onClick={() => setShowForm(true)}>
          <IconPlus className="h-3.5 w-3.5" /> Nova
        </Button>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2" role="group" aria-label="Tipo de conta">
        {(['todas', 'fixas', 'avulsas'] as const).map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={filtroTipo === t}
            onClick={() => setFiltroTipo(t)}
            className={`h-9 rounded-full border px-3.5 text-[13.5px] font-medium transition-colors ${
              filtroTipo === t ? 'border-grafite bg-grafite text-creme' : 'border-linha-forte bg-papel text-grafite hover:border-grafite'
            }`}
          >
            {t === 'todas' ? 'Todas' : t === 'fixas' ? 'Mensais (fixas)' : 'Avulsas'}
          </button>
        ))}
        {fixas.quantidade > 0 && (
          <span className="ml-auto text-[13px] text-suave">
            {fixas.quantidade} {fixas.quantidade === 1 ? 'fixa' : 'fixas'} · {formatBRL(fixas.total)} por mês
          </span>
        )}
      </div>

      {loading && <LoadingSpinner />}
      {error && <ErrorMessage message={error} />}
      {erroAcao && <ErrorMessage message={erroAcao} />}
      {!loading && visiveis.length === 0 && <p className="py-8 text-center text-sm text-slate-500">Nenhuma conta a receber cadastrada.</p>}

      <ul className="space-y-3">
        {visiveis.map((conta) => (
          <li key={conta.id} className="rounded-3xl border border-linha bg-papel p-5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="truncate font-semibold text-slate-900">{conta.parcelas ? semSufixoParcela(conta.descricao) || 'Parcelado' : conta.descricao}</span>
                  {conta.parcelas ? (
                    <span className="inline-flex items-center rounded-full border border-linha-forte px-2 py-0.5 text-[11.5px] font-medium text-grafite" data-etiqueta-parcela>
                      Parcela {conta.parcela} de {conta.parcelas}
                    </span>
                  ) : (
                    <EtiquetaRepeticao fixa={!!conta.recorrente} />
                  )}
                  {conta.valor_variavel && conta.status === 'pendente' && (
                    <span className="inline-flex items-center rounded-full bg-stale/10 px-2 py-0.5 text-[11.5px] font-medium text-stale" data-etiqueta-variavel>
                      Valor muda · confira
                    </span>
                  )}
                </p>
                <p className="text-xs text-slate-500">
                  {conta.cliente_nome ? `${conta.cliente_nome} · ` : ''}
                  {conta.data_vencimento ? `Vence ${formatDate(conta.data_vencimento)}` : 'Sem data'}
                  {conta.data_recebimento ? ` · recebido em ${formatDate(conta.data_recebimento)}` : ''}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="font-semibold tabular-nums text-slate-900">{formatBRL(conta.valor)}</p>
                <StatusContaBadge status={conta.status} dataVencimento={conta.data_vencimento} />
              </div>
            </div>

            <CobrancaEParte conta={conta as Parameters<typeof CobrancaEParte>[0]['conta']} aoMudar={refetch} />

            <div className="mt-3 flex flex-wrap gap-2">
              {conta.status === 'pendente' && (
                <>
                  <Button variant="primary" size="sm" onClick={() => executarAcao(() => marcarRecebida(conta.id, todayISO()))}>
                    Marcar recebida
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
                className="ml-auto rounded-full p-1.5 text-slate-500 transition-colors hover:bg-loss/10 hover:text-loss"
              >
                <IconTrash className="h-4 w-4" />
              </button>
            </div>
          </li>
        ))}
      </ul>

      {(showForm || editando) && (
        <ContaReceberFormModal
          contaInicial={editando}
          onClose={fechar}
          onSubmit={(input) => (editando ? (Array.isArray(input) ? Promise.resolve({ error: 'Edite uma parcela por vez.' }) : editar(editando.id, input)) : criar(input))}
        />
      )}
    </div>
  )
}
