import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAparelhos } from '../hooks/useAparelhos'
import { useCategorias } from '../hooks/useCategorias'
import { useFornecedores } from '../hooks/useFornecedores'
import { useConfiguracoes } from '../hooks/useConfiguracoes'
import { AparelhoCard } from '../components/AparelhoCard'
import { AparelhoFormModal, type PreenchimentoAparelho } from '../components/AparelhoFormModal'
import { useAbrirPeloEstado } from '../hooks/useAbrirPeloEstado'
import { ImportarCsvModal } from '../components/ImportarCsvModal'
import { EstoqueSubNav } from '../components/EstoqueSubNav'
import { LoadingSpinner } from '../components/LoadingSpinner'
import { ErrorMessage } from '../components/ErrorMessage'
import { Button } from '../components/Button'
import { IconPlus } from '../components/icons'
import { inputClass } from '../components/Field'
import { TEMPLATE_CSV_APARELHOS, validarAparelhos } from '../lib/csvImport'
import type { CondicaoAparelho, StatusAparelho } from '../types/domain'
import { supabase } from '../lib/supabase'
import { INTERVALO_PAINEL, useAtualizacaoAutomatica } from '../lib/sincronia'
import type { StatusVitrine } from '../lib/vitrine'
import { souDonoDaLoja } from '../lib/donoDaLoja'
import { lerSituacaoConferencias } from '../hooks/useConferenciaCompra'

/** Filtro extra (pedido do Pedro, 24/12/2026): ver os aparelhos que já foram enviados para a Loja online. */
type FiltroStatus = StatusAparelho | 'todos' | 'na_loja'

const SITUACAO_NA_LOJA: Record<StatusVitrine, string> = {
  rascunho: 'rascunho',
  disponivel: 'publicado',
  reservado: 'reservado',
  vendido: 'vendido',
}

const STATUS_OPTIONS: { value: FiltroStatus; label: string }[] = [
  { value: 'todos', label: 'Todos os status' },
  { value: 'em_estoque', label: 'Em estoque' },
  { value: 'reservado', label: 'Reservado' },
  { value: 'vendido', label: 'Vendido' },
  { value: 'devolvido', label: 'Devolvido' },
  { value: 'baixado', label: 'Vendido (baixa manual)' },
  { value: 'perdido_danificado', label: 'Perdido/danificado' },
  { value: 'na_loja', label: 'Enviados para a Loja' },
]

// Tipo do aparelho (pedido do Pedro, 23/12/2026: poder ver só os lacrados).
const CONDICAO_OPTIONS: { value: CondicaoAparelho | 'todas'; label: string }[] = [
  { value: 'todas', label: 'Todos os tipos' },
  { value: 'novo', label: 'Lacrados' },
  { value: 'seminovo', label: 'Seminovos' },
  { value: 'vitrine', label: 'Vitrine' },
  { value: 'defeito', label: 'Com defeito' },
]

// Aba Seminovos: tudo o que não é lacrado (seminovo, vitrine e com defeito), com filtro só desses tipos.
const CONDICAO_SEMINOVOS: { value: CondicaoAparelho | 'todas'; label: string }[] = [
  { value: 'todas', label: 'Todos os seminovos' },
  { value: 'seminovo', label: 'Seminovo' },
  { value: 'vitrine', label: 'Vitrine' },
  { value: 'defeito', label: 'Com defeito' },
]

/**
 * Abas do estoque (pedido do Pedro, 23/12/2026): Aparelhos (todos), Lacrados e Seminovos.
 * `aba` = 'lacrados' mostra só os lacrados; 'seminovos' mostra todos os que não são lacrados.
 */
export function EstoqueAparelhosPage({ aba = 'todos' }: { aba?: 'todos' | 'lacrados' | 'seminovos' }) {
  const soLacrados = aba === 'lacrados'
  const soSeminovos = aba === 'seminovos'
  const navigate = useNavigate()
  const location = useLocation()
  const { aparelhos, loading, error, criar, editar, alterarStatus, remover, importarVarios } = useAparelhos()
  const { categorias, criar: criarCategoria } = useCategorias()
  const { fornecedores, criar: criarFornecedor } = useFornecedores()
  const { config } = useConfiguracoes()

  const [statusFiltro, setStatusFiltro] = useState<FiltroStatus>('em_estoque')
  // aparelho_id -> status na Loja online (só os que ainda estão lá, fora da lixeira)
  const [naLoja, setNaLoja] = useState<Map<string, StatusVitrine>>(new Map())
  const lerNaLoja = useCallback(async () => {
    const { data: lojaId } = await supabase.rpc('phoneitz_current_loja_id')
    if (!lojaId) return
    const { data, error } = await supabase.from('vitrine_aparelhos').select('aparelho_id, status').eq('loja_id', lojaId).is('excluido_em', null)
    if (!error && data) setNaLoja(new Map(data.map((v) => [v.aparelho_id, v.status as StatusVitrine])))
  }, [])
  useEffect(() => {
    void lerNaLoja()
  }, [lerNaLoja])
  useAtualizacaoAutomatica(lerNaLoja, INTERVALO_PAINEL)
  // Conferência de compra (0053): só o dono vê a etiqueta; para a equipe fica null (escondido).
  const [conferencias, setConferencias] = useState<Map<string, 'concluida' | 'aberta'> | null>(null)
  const lerConferencias = useCallback(async () => {
    if (!(await souDonoDaLoja())) return
    setConferencias(await lerSituacaoConferencias())
  }, [])
  useEffect(() => {
    void lerConferencias()
  }, [lerConferencias])
  useAtualizacaoAutomatica(lerConferencias, INTERVALO_PAINEL)
  const [categoriaFiltro, setCategoriaFiltro] = useState('')
  const [condicaoFiltro, setCondicaoFiltro] = useState<CondicaoAparelho | 'todas'>('todas')
  // "Cadastrar aparelho" da Vitrine abre o formulário direto.
  // Atalho do ícone do app ("Cadastrar aparelho") chega com ?novo=1.
  const [showForm, setShowForm] = useState(() => !!(location.state as { novo?: boolean } | null)?.novo || new URLSearchParams(location.search).get('novo') === '1')
  // JARVIS: "cadastra iPhone 13 128 azul bateria 89 por 2100" abre o formulário já preenchido.
  const [preenchimento, setPreenchimento] = useState(() => (location.state as { preenchimento?: PreenchimentoAparelho } | null)?.preenchimento ?? null)
  // Já usado: tira do histórico, para recarregar a página ou voltar não reabrir o formulário preenchido.
  useEffect(() => {
    const estado = location.state as { novo?: boolean; preenchimento?: unknown } | null
    const busca = new URLSearchParams(location.search)
    const veioDoAtalho = busca.get('novo') === '1'
    if (veioDoAtalho) busca.delete('novo')
    const resto = busca.toString()
    if ((estado && (estado.novo || estado.preenchimento)) || veioDoAtalho) navigate(`${location.pathname}${resto ? `?${resto}` : ''}`, { replace: true, state: null })
    // Só ao abrir a tela.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const [showImportar, setShowImportar] = useState(false)
  const [aparelhoEditandoId, setAparelhoEditandoId] = useState<string | null>(null)
  // Busca universal: abre a ficha do aparelho escolhido.
  useAbrirPeloEstado('editar', setAparelhoEditandoId)
  const [erroExclusao, setErroExclusao] = useState<string | null>(null)

  async function handleExcluir(id: string, nome: string) {
    if (!confirm(`Excluir "${nome}" definitivamente? Essa ação não pode ser desfeita.`)) return
    setErroExclusao(null)
    const { error } = await remover(id)
    if (error) setErroExclusao(error)
  }

  const aparelhosFiltrados = aparelhos.filter((aparelho) => {
    if (statusFiltro === 'na_loja') {
      if (!naLoja.has(aparelho.id)) return false
    } else if (statusFiltro !== 'todos' && aparelho.status !== statusFiltro) return false
    if (categoriaFiltro && aparelho.categoria_id !== categoriaFiltro) return false
    if (soLacrados && aparelho.condicao !== 'novo') return false
    if (soSeminovos && aparelho.condicao === 'novo') return false
    if (!soLacrados && condicaoFiltro !== 'todas' && aparelho.condicao !== condicaoFiltro) return false
    return true
  })

  const aparelhoEditando = aparelhos.find((a) => a.id === aparelhoEditandoId) ?? null

  function fecharFormulario() {
    setShowForm(false)
    setAparelhoEditandoId(null)
    setPreenchimento(null)
  }

  return (
    <div>
      <EstoqueSubNav />

      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-slate-900">{soLacrados ? 'Lacrados' : soSeminovos ? 'Seminovos' : 'Aparelhos'}</h2>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => setShowImportar(true)}>
            Importar CSV
          </Button>
          <Link to="/estoque/aparelhos/lote" className="inline-flex min-h-9 items-center rounded-full border border-linha-forte bg-papel px-3 text-[13px] font-medium text-grafite hover:border-grafite" data-cadastro-lote>
            Vários por print
          </Link>
          <Button variant="primary" size="sm" onClick={() => setShowForm(true)}>
            <IconPlus className="h-3.5 w-3.5" /> Novo
          </Button>
        </div>
      </div>

      <div className={`mb-3 grid grid-cols-2 gap-2 ${soLacrados ? '' : 'sm:grid-cols-3'}`}>
        <select value={statusFiltro} onChange={(e) => setStatusFiltro(e.target.value as FiltroStatus)} className={inputClass} aria-label="Status do aparelho">
          {STATUS_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.value === 'na_loja' ? `${opt.label} (${aparelhos.filter((a) => naLoja.has(a.id)).length})` : opt.label}
            </option>
          ))}
        </select>
        {!soLacrados && (
          <select
            value={condicaoFiltro}
            onChange={(e) => setCondicaoFiltro(e.target.value as CondicaoAparelho | 'todas')}
            className={inputClass}
            aria-label="Tipo do aparelho"
          >
            {(soSeminovos ? CONDICAO_SEMINOVOS : CONDICAO_OPTIONS).map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        )}
        <select
          value={categoriaFiltro}
          onChange={(e) => setCategoriaFiltro(e.target.value)}
          className={`${inputClass} ${soLacrados ? '' : 'col-span-2 sm:col-span-1'}`}
          aria-label="Categoria"
        >
          <option value="">Todas as categorias</option>
          {categorias.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </select>
      </div>

      {loading && <LoadingSpinner />}
      {error && <ErrorMessage message={error} />}
      {erroExclusao && <ErrorMessage message={erroExclusao} />}
      {!loading && aparelhosFiltrados.length > 0 && (
        <p className="mb-3 px-1 text-[13px] text-suave">
          {aparelhosFiltrados.length} {aparelhosFiltrados.length === 1 ? 'aparelho' : 'aparelhos'}
        </p>
      )}
      {!loading && aparelhosFiltrados.length === 0 && (
        <p className="rounded-3xl border border-linha bg-papel p-6 text-center text-[15px] text-suave">Nenhum aparelho encontrado com esse filtro.</p>
      )}

      <ul className="space-y-3">
        {aparelhosFiltrados.map((aparelho) => (
          <AparelhoCard
            key={aparelho.id}
            aparelho={aparelho}
            diasAlerta={config.dias_estoque_parado_alerta}
            naLoja={naLoja.has(aparelho.id) ? SITUACAO_NA_LOJA[naLoja.get(aparelho.id)!] : null}
            onAlterarStatus={(status) => alterarStatus(aparelho.id, status)}
            onVender={() => navigate('/vendas/nova', { state: { aparelhoId: aparelho.id } })}
            onEditar={() => setAparelhoEditandoId(aparelho.id)}
            onExcluir={() => handleExcluir(aparelho.id, aparelho.nome)}
            conferencia={conferencias ? (conferencias.get(aparelho.id) ?? 'nenhuma') : null}
          />
        ))}
      </ul>

      {(showForm || aparelhoEditando) && (
        <AparelhoFormModal
          categorias={categorias}
          fornecedores={fornecedores}
          aparelhoInicial={aparelhoEditando}
          preenchimento={aparelhoEditando ? null : preenchimento}
          conhecidos={aparelhos}
          onClose={fecharFormulario}
          onSubmit={(input, categoria, fornecedor) =>
            aparelhoEditando ? editar(aparelhoEditando.id, input) : criar(input, categoria, fornecedor)
          }
          onCriarCategoria={criarCategoria}
          onCriarFornecedor={(i) => criarFornecedor({ ...i, tipo: 'aparelhos' })}
        />
      )}

      {showImportar && (
        <ImportarCsvModal
          titulo="Importar aparelhos via CSV"
          templateCsv={TEMPLATE_CSV_APARELHOS}
          templateNomeArquivo="aparelhos-modelo.csv"
          colunasAjuda="nome, modelo, cor, capacidade_gb, bateria_saude, imei, imei2, condicao (novo/seminovo/vitrine/defeito), data_compra (AAAA-MM-DD), custo_compra, preco_sugerido, observacoes. Só nome, modelo, imei, data_compra e custo_compra são obrigatórios."
          validar={validarAparelhos}
          onImportar={importarVarios}
          onClose={() => setShowImportar(false)}
        />
      )}
    </div>
  )
}
