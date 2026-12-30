import { useLocation, useNavigate } from 'react-router-dom'
import { useAparelhos } from '../hooks/useAparelhos'
import { useAcessorios } from '../hooks/useAcessorios'
import { useCategorias } from '../hooks/useCategorias'
import { useDepreciacaoModelos } from '../hooks/useDepreciacaoModelos'
import { useConfiguracoes } from '../hooks/useConfiguracoes'
import { useVendas } from '../hooks/useVendas'
import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useClientes } from '../hooks/useClientes'
import { totalDaVenda } from '../lib/vendaNumeros'
import type { VendaHistorico } from '../lib/vendaExtras'
import { NovaVendaWizard, type VendaConcluida } from '../components/vendas/NovaVendaWizard'
import { Modal } from '../components/Modal'
import { Button } from '../components/Button'
import { ContaReceberFormModal } from '../components/ContaReceberFormModal'
import { useContasReceber } from '../hooks/useContasReceber'
import { formatBRL } from '../lib/format'
import { LoadingSpinner } from '../components/LoadingSpinner'

export function NovaVendaPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const aparelhoInicialId = (location.state as { aparelhoId?: string } | null)?.aparelhoId
  const { aparelhos, loading: loadingAparelhos } = useAparelhos()
  const { acessorios, loading: loadingAcessorios } = useAcessorios()
  const { categorias } = useCategorias()
  const { depreciacoes } = useDepreciacaoModelos()
  const { config, loading: loadingConfig } = useConfiguracoes()
  const { vendas, concluirVenda } = useVendas()
  const { clientes } = useClientes()
  // Preço anunciado na Loja de cada aparelho: base do desconto dado (pedido do Pedro, 25/12/2026, noite).
  const [precosAnunciados, setPrecosAnunciados] = useState<Record<string, number>>({})
  useEffect(() => {
    let vivo = true
    void (async () => {
      try {
        const { data } = await supabase.from('vitrine_aparelhos').select('aparelho_id, preco_centavos, status').is('excluido_em', null)
        if (!vivo || !Array.isArray(data)) return
        const m: Record<string, number> = {}
        for (const v of data as { aparelho_id: string | null; preco_centavos: number | null; status: string }[]) {
          if (v.aparelho_id && v.preco_centavos && v.preco_centavos > 0 && v.status !== 'vendido') m[v.aparelho_id] = v.preco_centavos / 100
        }
        setPrecosAnunciados(m)
      } catch {
        /* sem a Loja: usa o preço de catálogo do estoque */
      }
    })()
    return () => {
      vivo = false
    }
  }, [])
  const historico = useMemo<VendaHistorico[]>(
    () =>
      vendas.map((v) => ({
        id: v.id,
        data_venda: v.data_venda,
        cliente_nome: v.cliente_nome,
        cliente_contato: v.cliente_contato,
        total: totalDaVenda(v),
        itens: v.itens.map((i) => i.aparelho?.nome ?? i.acessorio?.nome ?? '').filter(Boolean),
      })),
    [vendas],
  )
  const clientesParaReconhecer = useMemo(() => clientes.map((c) => ({ nome: c.nome, contato: c.contato ?? null })), [clientes])
  const { criar: criarContaReceber } = useContasReceber()
  const [concluida, setConcluida] = useState<VendaConcluida | null>(null)
  const [lancando, setLancando] = useState(false)

  const loading = loadingAparelhos || loadingAcessorios || loadingConfig

  return (
    <div>
      <h2 className="mb-4 text-[22px] font-semibold tracking-[-0.01em] text-slate-900">Nova venda</h2>

      {loading && <LoadingSpinner />}

      {!loading && (
        <NovaVendaWizard
          aparelhosDisponiveis={aparelhos.filter((a) => a.status === 'em_estoque' || a.id === aparelhoInicialId)}
          acessoriosDisponiveis={acessorios}
          categorias={categorias}
          depreciacoes={depreciacoes}
          comissaoPctPadrao={config.comissao_vendedor_pct_padrao}
          cashbackPctPadrao={config.cashback_pct_padrao}
          aparelhoInicialId={aparelhoInicialId}
          precosAnunciados={precosAnunciados}
          historico={historico}
          clientes={clientesParaReconhecer}
          onConcluir={concluirVenda}
          onSucesso={(v) => (v ? setConcluida(v) : navigate('/vendas'))}
        />
      )}

      {concluida && !lancando && (
        <Modal title="Venda registrada" onClose={() => navigate('/vendas')}>
          <p className="text-sm text-slate-700">
            Pronto: {formatBRL(concluida.total)}. Se tinha aparelho na loja do cliente, ele já aparece como vendido lá.
          </p>
          {concluida.extrasSalvos === false && (
            <p className="mt-2 text-[13px] font-medium text-loss" data-extras-nao-salvos>
              A venda entrou, mas o checklist de entrega não foi salvo (internet). Confira a venda em Vendas.
            </p>
          )}
          <p className="mt-3 text-sm font-medium text-slate-900">Vai receber alguma parte depois (fiado ou combinado)?</p>
          <div className="mt-4 grid gap-2">
            <Button variant="primary" fullWidth onClick={() => setLancando(true)}>
              Sim, lançar em A receber
            </Button>
            <Button variant="secondary" fullWidth onClick={() => navigate('/vendas')}>
              Não, já recebi tudo
            </Button>
          </div>
        </Modal>
      )}

      {concluida && lancando && (
        <ContaReceberFormModal
          padrao={{
            venda_id: concluida.vendaId ?? null,
            cliente_nome: concluida.clienteNome,
            cliente_contato: concluida.clienteContato,
            descricao: concluida.descricao,
            valor: concluida.total,
          }}
          onClose={() => navigate('/vendas')}
          onSubmit={criarContaReceber}
        />
      )}
    </div>
  )
}
