import { useAoMudarDados } from '../lib/sincronia'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAparelhos } from '../hooks/useAparelhos'
import { FilaEntregas } from '../components/vendas/FilaEntregas'
import { lerExtrasVendas, lerFotosEntrega, type FotoEntrega, type VendaExtra } from '../lib/vendaExtrasApi'
import { formatDate } from '../lib/format'
import { diaNaLoja } from '../lib/origemVenda'
import { Link, useNavigate } from 'react-router-dom'
import { souDonoDaLoja } from '../lib/donoDaLoja'
import { useVendas } from '../hooks/useVendas'
import { useConfiguracoes } from '../hooks/useConfiguracoes'
import { useAbrirPeloEstado } from '../hooks/useAbrirPeloEstado'
import { VendaResumoCard } from '../components/vendas/VendaResumoCard'
import { lucroDaVenda, totalDaVenda } from '../lib/vendaNumeros'
import { LoadingSpinner } from '../components/LoadingSpinner'
import { ErrorMessage } from '../components/ErrorMessage'
import { Button } from '../components/Button'
import { IconPlus } from '../components/icons'
import { formatBRL } from '../lib/format'
import { nomeDoMes } from '../lib/resumoFinanceiro'
import type { VendaCompleta } from '../types/domain'

interface GrupoMes {
  chave: string
  titulo: string
  vendas: VendaCompleta[]
  total: number
  lucro: number
}

/** Vendas separadas por mês (o mais recente primeiro), com o total e o lucro de cada mês. */
function agruparPorMes(vendas: VendaCompleta[]): GrupoMes[] {
  const grupos = new Map<string, GrupoMes>()
  for (const v of vendas) {
    const chave = v.data_venda.slice(0, 7)
    let g = grupos.get(chave)
    if (!g) {
      const titulo = nomeDoMes({ inicio: `${chave}-01`, fim: `${chave}-28` })
      g = { chave, titulo: titulo.charAt(0).toUpperCase() + titulo.slice(1), vendas: [], total: 0, lucro: 0 }
      grupos.set(chave, g)
    }
    g.vendas.push(v)
    g.total += totalDaVenda(v)
    g.lucro += lucroDaVenda(v)
  }
  return [...grupos.values()].sort((a, b) => b.chave.localeCompare(a.chave)).map((g) => ({
    ...g,
    vendas: g.vendas.sort((a, b) => b.data_venda.localeCompare(a.data_venda)),
  }))
}

const CHAVE_MESES = 'phoneitz-vendas-meses'

function lerMesesAbertos(): Record<string, boolean> {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(CHAVE_MESES) ?? '{}')
    return v && typeof v === 'object' ? (v as Record<string, boolean>) : {}
  } catch {
    return {}
  }
}

export function VendasPage() {
  const { vendas, devolvidas, loading, error, cancelarVenda, devolverVenda } = useVendas()
  const { aparelhos } = useAparelhos()
  // Lote "vendas" (0060): checklist, desconto, foto da entrega e devolução em cada venda.
  const [extras, setExtras] = useState<Map<string, VendaExtra>>(() => new Map())
  const [fotos, setFotos] = useState<{ fotos: FotoEntrega[]; urls: Record<string, string> }>({ fotos: [], urls: {} })
  const carregarPosVenda = useCallback(async () => {
    const [e, f] = await Promise.all([lerExtrasVendas(), lerFotosEntrega()])
    setExtras(e)
    setFotos(f)
  }, [])
  useAoMudarDados(carregarPosVenda)
  useEffect(() => {
    void carregarPosVenda()
  }, [carregarPosVenda, vendas.length])
  const navigate = useNavigate()
  const grupos = useMemo(() => agruparPorMes(vendas), [vendas])
  // Cada mês abre e fecha na setinha. Sem escolha salva, só o mês mais recente fica aberto.
  const [meses, setMeses] = useState<Record<string, boolean>>(lerMesesAbertos)
  const alternarMes = (chave: string, abrir: boolean) =>
    setMeses((atual) => {
      const novo = { ...atual, [chave]: abrir }
      try {
        localStorage.setItem(CHAVE_MESES, JSON.stringify(novo))
      } catch {
        // sem armazenamento, a escolha vale só enquanto a tela estiver aberta
      }
      return novo
    })
  const [dono, setDono] = useState(false)
  // Avaliação no Google: com o link salvo, todos veem o botão; sem link, só o dono (para ir colocar em Ajustes).
  const { config } = useConfiguracoes()
  const linkAvaliacao = config.link_avaliacao_google || (dono ? null : undefined)
  useEffect(() => {
    let vivo = true
    void souDonoDaLoja().then((d) => vivo && setDono(d))
    return () => {
      vivo = false
    }
  }, [])
  // Busca universal: rola até a venda escolhida e deixa ela marcada por alguns segundos.
  const [destacada, setDestacada] = useState<string | null>(null)
  useAbrirPeloEstado('destacar', setDestacada)
  const achouDestacada = destacada !== null && vendas.some((v) => v.id === destacada)
  useEffect(() => {
    if (!destacada || !achouDestacada) return
    document.getElementById(`venda-${destacada}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    const t = window.setTimeout(() => setDestacada(null), 4000)
    return () => window.clearTimeout(t)
  }, [destacada, achouDestacada])

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-grafite">Vendas</h2>
          {!loading && vendas.length > 0 && (
            <p className="mt-1 text-[14px] text-suave">
              {vendas.length} {vendas.length === 1 ? 'venda registrada' : 'vendas registradas'}
            </p>
          )}
          {/* De onde vem a venda (pedido do Pedro, 24/12/2026): só o dono vê. */}
          {dono && (
            <Link to="/vendas/origem" className="mt-1 inline-block text-[13.5px] font-medium text-terracota underline underline-offset-2" data-link-origem>
              De onde vem a venda
            </Link>
          )}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5 sm:flex-row sm:items-center">
          <Button variant="primary" size="sm" className="shrink-0" onClick={() => navigate('/vendas/nova')}>
            <IconPlus className="h-3.5 w-3.5" /> Nova venda
          </Button>
          {/* O "Conferir Pix" saiu da tela (pedido do Pedro, 25/12/2026: "não precisa colocar isso"). Os registros continuam guardados. */}
        </div>
      </div>

      {!loading && <FilaEntregas aparelhos={aparelhos} />}

      {loading && <LoadingSpinner />}
      {error && <ErrorMessage message={error} />}
      {!loading && vendas.length === 0 && (
        <div className="rounded-3xl border border-linha bg-papel p-6 text-center">
          <p className="text-[15px] font-medium text-grafite">Nenhuma venda registrada ainda.</p>
          <p className="mt-1 text-[14px] text-suave">Quando vender, toque em &quot;Nova venda&quot;: o lucro entra sozinho no Início e no Financeiro.</p>
        </div>
      )}

      {grupos.map((g, i) => {
        // Venda escolhida pela busca abre o mês dela mesmo que esteja fechado.
        const aberto = g.vendas.some((v) => v.id === destacada) || (meses[g.chave] ?? i === 0)
        return (
        <section key={g.chave} aria-labelledby={`mes-${g.chave}`} className="space-y-2.5">
          <h3 id={`mes-${g.chave}`}>
            <button
              type="button"
              aria-expanded={aberto}
              onClick={() => alternarMes(g.chave, !aberto)}
              className="flex w-full items-center gap-3 rounded-2xl border border-linha bg-papel px-4 py-3 text-left transition-colors hover:border-linha-forte"
              data-mes={g.chave}
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-semibold uppercase tracking-[0.06em] text-grafite">
                  {g.titulo} ({g.vendas.length})
                </span>
                <span className="mt-0.5 block text-[13px] tabular-nums text-suave">
                  {formatBRL(g.total)} · lucro <span className={g.lucro < 0 ? 'font-medium text-loss' : 'font-medium text-profit'}>{formatBRL(g.lucro)}</span>
                </span>
              </span>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" className={`h-5 w-5 shrink-0 text-suave transition-transform ${aberto ? 'rotate-180' : ''}`}>
                <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </h3>
          {aberto && (
          <ul className="space-y-2.5">
            {g.vendas.map((venda) => (
              <VendaResumoCard
                key={venda.id}
                venda={venda}
                onCancelar={cancelarVenda}
                destacada={venda.id === destacada}
                linkAvaliacao={linkAvaliacao}
                extra={extras.get(venda.id)}
                fotos={fotos.fotos.filter((f) => f.venda_id === venda.id)}
                urls={fotos.urls}
                dono={dono}
                aoMudarFotos={() => void carregarPosVenda()}
                onDevolver={devolverVenda}
              />
            ))}
          </ul>
          )}
        </section>
        )
      })}

      {devolvidas.length > 0 && (
        <details id="devolvidas" className="scroll-mt-24 rounded-3xl border border-linha bg-papel px-5 py-4" data-vendas-devolvidas={devolvidas.length}>
          <summary className="cursor-pointer text-[14px] font-medium text-grafite">
            Devolvidas ({devolvidas.length}) <span className="font-normal text-suave">· ficam no histórico e fora das contas</span>
          </summary>
          <ul className="mt-3 divide-y divide-linha">
            {devolvidas.map((v) => (
              <li key={v.id} className="py-2.5 text-[13.5px]" data-venda-devolvida={v.id}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate font-medium text-grafite">
                    {v.cliente_nome || 'Cliente não informado'} · {v.itens.map((i) => i.aparelho?.nome ?? i.acessorio?.nome ?? '').filter(Boolean).join(', ')}
                  </span>
                  <span className="shrink-0 tabular-nums text-suave">{formatBRL(v.devolucao_valor ?? 0)} devolvidos</span>
                </div>
                <p className="mt-0.5 text-[12.5px] text-suave">
                  Vendida em {formatDate(v.data_venda)}
                  {v.devolvida_em ? ` · devolvida em ${formatDate(diaNaLoja(v.devolvida_em))}` : ''}
                  {v.devolucao_destino === 'separado' ? ' · aparelho separado' : v.devolucao_destino === 'estoque' ? ' · aparelho voltou ao estoque' : ''}
                  {v.devolucao_motivo ? ` · ${v.devolucao_motivo}` : ''}
                </p>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}
