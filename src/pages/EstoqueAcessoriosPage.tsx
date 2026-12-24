import { useState } from 'react'
import { useAcessorios } from '../hooks/useAcessorios'
import { useCategorias } from '../hooks/useCategorias'
import { useFornecedores } from '../hooks/useFornecedores'
import { AcessorioCard } from '../components/AcessorioCard'
import { AcessorioFormModal } from '../components/AcessorioFormModal'
import { EstoqueSubNav } from '../components/EstoqueSubNav'
import { LoadingSpinner } from '../components/LoadingSpinner'
import { ErrorMessage } from '../components/ErrorMessage'
import { Button } from '../components/Button'
import { IconPlus } from '../components/icons'

export function EstoqueAcessoriosPage() {
  const { acessorios, loading, error, criar, editar, remover } = useAcessorios()
  const { categorias, criar: criarCategoria } = useCategorias()
  const { fornecedores, criar: criarFornecedor } = useFornecedores()

  const [showForm, setShowForm] = useState(false)
  const [acessorioEditandoId, setAcessorioEditandoId] = useState<string | null>(null)
  const [erroExclusao, setErroExclusao] = useState<string | null>(null)

  const acessorioEditando = acessorios.find((a) => a.id === acessorioEditandoId) ?? null

  function fecharFormulario() {
    setShowForm(false)
    setAcessorioEditandoId(null)
  }

  async function handleExcluir(id: string, nome: string) {
    if (!confirm(`Excluir "${nome}" definitivamente? Essa ação não pode ser desfeita.`)) return
    setErroExclusao(null)
    const { error } = await remover(id)
    if (error) setErroExclusao(error)
  }

  return (
    <div>
      <EstoqueSubNav />

      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-slate-900">Acessórios</h2>
        <Button variant="primary" size="sm" onClick={() => setShowForm(true)}>
          <IconPlus className="h-3.5 w-3.5" /> Novo
        </Button>
      </div>

      {loading && <LoadingSpinner />}
      {error && <ErrorMessage message={error} />}
      {erroExclusao && <ErrorMessage message={erroExclusao} />}
      {!loading && acessorios.length === 0 && (
        <p className="py-8 text-center text-sm text-slate-400">Nenhum acessório cadastrado ainda.</p>
      )}

      <ul className="space-y-3">
        {acessorios.map((acessorio) => (
          <AcessorioCard
            key={acessorio.id}
            acessorio={acessorio}
            onEditar={() => setAcessorioEditandoId(acessorio.id)}
            onExcluir={() => handleExcluir(acessorio.id, acessorio.nome)}
          />
        ))}
      </ul>

      {(showForm || acessorioEditando) && (
        <AcessorioFormModal
          categorias={categorias}
          fornecedores={fornecedores}
          acessorioInicial={acessorioEditando}
          onClose={fecharFormulario}
          onSubmit={(input) => (acessorioEditando ? editar(acessorioEditando.id, input) : criar(input))}
          onCriarCategoria={criarCategoria}
          onCriarFornecedor={(i) => criarFornecedor({ ...i, tipo: 'acessorios' })}
        />
      )}
    </div>
  )
}
