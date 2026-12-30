import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { useAparelhos } from '../hooks/useAparelhos'
import { useVendas } from '../hooks/useVendas'
import { useFornecedores } from '../hooks/useFornecedores'
import { useValoresOcultos } from '../hooks/useValoresOcultos'
import { EstoqueSubNav } from '../components/EstoqueSubNav'
import { LoadingSpinner } from '../components/LoadingSpinner'
import { formatBRL, formatDate } from '../lib/format'
import { fichasDosVendedores, type ConferenciaResumo, type FichaVendedor } from '../lib/saudeEstoque'

// Ficha de quem te vendeu (procedência), aprovada pelo Pedro em 25/12/2026 (noite): histórico de compras,
// conferências, recibos, problemas e uma nota de confiança com os motivos à mostra. Só o dono vê.

const STATUS: Record<string, string> = { em_estoque: 'na loja', reservado: 'reservado', vendido: 'vendido', devolvido: 'devolvido', baixado: 'baixado', perdido_danificado: 'perdido ou danificado' }

function Selo({ f }: { f: FichaVendedor }) {
  const cor = f.rotulo === 'Confiável' ? 'bg-profit text-papel' : f.rotulo === 'Atenção' ? 'bg-stale/20 text-grafite ring-1 ring-stale/60' : 'bg-loss text-papel'
  return (
    <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full text-[15px] font-semibold tabular-nums ${cor}`} aria-label={`Nota de confiança ${f.nota} de 100`} data-vendedor-nota={f.nota}>
      {f.nota}
    </span>
  )
}

export function VendedoresPage() {
  const { moeda } = useValoresOcultos()
  const { aparelhos, loading: a1 } = useAparelhos()
  const { vendas, loading: a2 } = useVendas()
  const { fornecedores, loading: a3 } = useFornecedores()
  const [conferencias, setConferencias] = useState<ConferenciaResumo[] | null>(null)
  const [aberta, setAberta] = useState<string | null>(null)
  const [busca, setBusca] = useState('')

  useEffect(() => {
    const db = supabase as unknown as SupabaseClient
    void Promise.all([
      db.from('conferencias_compra').select('id, aparelho_id, vendedor, itens, concluida_em'),
      db.from('conferencia_fotos').select('conferencia_id, item').eq('item', 'recibo'),
    ]).then(([c, f]) => {
      const recibos = new Map<string, number>()
      for (const x of (f.data ?? []) as { conferencia_id: string }[]) recibos.set(x.conferencia_id, (recibos.get(x.conferencia_id) ?? 0) + 1)
      setConferencias(
        ((c.data ?? []) as { id: string; aparelho_id: string | null; vendedor: string | null; itens: Record<string, boolean>; concluida_em: string | null }[]).map((x) => ({
          aparelho_id: x.aparelho_id,
          vendedor: x.vendedor,
          itens: x.itens ?? {},
          concluida_em: x.concluida_em,
          fotosRecibo: recibos.get(x.id) ?? 0,
        })),
      )
    })
  }, [])

  const fichas = useMemo(() => (conferencias ? fichasDosVendedores({ aparelhos, fornecedores, conferencias, vendas }) : []), [aparelhos, fornecedores, conferencias, vendas])
  const filtradas = busca.trim() ? fichas.filter((f) => f.nome.toLowerCase().includes(busca.trim().toLowerCase())) : fichas

  if (a1 || a2 || a3 || !conferencias) return <LoadingSpinner label="Montando as fichas…" />
  return (
    <div className="space-y-4">
      <EstoqueSubNav />
      <div>
        <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-grafite">Quem te vendeu</h2>
        <p className="mt-0.5 text-[13.5px] leading-snug text-suave">
          Ficha de cada pessoa que te vendeu aparelho: o que comprou, se a conferência foi completa, se tem recibo e se deu problema. A nota vai de 0 a 100 e mostra os motivos.
        </p>
      </div>
      {fichas.length > 4 && <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar pelo nome" className="w-full rounded-xl border border-linha-forte bg-papel px-3.5 py-2.5 text-[15px] text-grafite" />}
      {fichas.length === 0 ? (
        <div className="rounded-3xl border border-linha bg-papel p-6 text-center" data-vendedores-vazio>
          <p className="text-[15px] font-medium text-grafite">Nenhuma ficha ainda.</p>
          <p className="mt-1 text-[13.5px] text-suave">A ficha nasce quando você marca o fornecedor no cadastro do aparelho ou escreve o nome do vendedor na conferência de compra.</p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {filtradas.map((f) => (
            <li key={f.chave} className="rounded-3xl border border-linha bg-papel p-4" data-vendedor={f.nome}>
              <button type="button" onClick={() => setAberta(aberta === f.chave ? null : f.chave)} className="flex w-full items-center gap-3 text-left" aria-expanded={aberta === f.chave}>
                <Selo f={f} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold text-grafite">{f.nome}</p>
                  <p className="text-[12.5px] text-suave">
                    {f.rotulo} · {f.compras} {f.compras === 1 ? 'compra' : 'compras'} · {moeda(formatBRL(f.totalPago))}
                    {f.lucroMedio !== null ? ` · lucro médio ${moeda(formatBRL(f.lucroMedio))}` : ''}
                  </p>
                </div>
              </button>
              {aberta === f.chave && (
                <div className="mt-3 space-y-2 border-t border-linha pt-3 text-[13px]" data-vendedor-detalhe>
                  {f.contato && <p className="text-suave">Contato: <span className="text-grafite">{f.contato}</span></p>}
                  <ul className="list-disc space-y-0.5 pl-5 text-grafite">
                    {f.motivos.map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                    {f.diasMedios !== null && <li>Vendeu em {f.diasMedios} dias, em média</li>}
                  </ul>
                  <ul className="divide-y divide-linha rounded-2xl bg-creme px-3">
                    {f.aparelhos.map((x) => (
                      <li key={x.id} className="flex items-center justify-between gap-3 py-2">
                        <Link to={`/estoque/aparelhos/${x.id}/conferencia`} className="min-w-0 truncate text-grafite underline-offset-2 hover:underline">
                          {x.nome}
                        </Link>
                        <span className="shrink-0 text-[12.5px] text-suave">
                          {formatDate(x.data_compra)} · {STATUS[x.status] ?? x.status}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
