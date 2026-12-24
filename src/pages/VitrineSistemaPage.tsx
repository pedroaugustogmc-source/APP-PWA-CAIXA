import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { LoadingSpinner } from '../components/LoadingSpinner'
import { ErrorMessage } from '../components/ErrorMessage'
import { useVitrine } from '../hooks/useVitrine'
import { supabase } from '../lib/supabase'
import { compararCodigo, rotuloCapacidade } from '../lib/vitrine'
import { tempoRelativo } from '../lib/avisosPlataforma'

/**
 * Sistema PHONEITZ, em Loja › Mais (pedido do Pedro, 24/12/2026, trazido da Prévia).
 * Na Prévia o site lia o estoque a cada 5 minutos; aqui a Loja e o estoque são o mesmo banco,
 * então a página mostra a ligação na hora e o que ainda precisa de você.
 */
export function VitrineSistemaPage() {
  const v = useVitrine(true, true)
  const [emEstoque, setEmEstoque] = useState<number | null>(null)
  const [lidoEm, setLidoEm] = useState<string | null>(null)
  const [buscando, setBuscando] = useState(false)
  const [agora, setAgora] = useState(() => Date.now())

  const contarEstoque = useCallback(async () => {
    const { count } = await supabase.from('aparelhos').select('id', { count: 'exact', head: true }).eq('status', 'em_estoque')
    setEmEstoque(count ?? 0)
    setLidoEm(new Date().toISOString())
    setAgora(Date.now())
  }, [])

  // Recontar sempre que a Loja se atualiza sozinha (a cada 30 s, ao voltar para o app e quando a internet volta).
  useEffect(() => {
    void contarEstoque()
  }, [contarEstoque, v.painel])
  useEffect(() => {
    const t = window.setInterval(() => setAgora(Date.now()), 30_000)
    return () => window.clearInterval(t)
  }, [])

  async function buscarAgora() {
    setBuscando(true)
    await Promise.all([v.recarregar(), contarEstoque()])
    setBuscando(false)
  }

  const p = v.painel
  const nomeModelo = (slug: string) => p?.modelos.get(slug)?.nome ?? slug
  const fotosPor = new Map<string, number>()
  for (const f of p?.fotos ?? []) fotosPor.set(f.vitrine_aparelho_id, (fotosPor.get(f.vitrine_aparelho_id) ?? 0) + 1)
  const esperando = (p?.aparelhos ?? []).filter((a) => a.status === 'rascunho').sort((x, y) => compararCodigo(x.codigo, y.codigo))
  const ligados = (p?.aparelhos ?? []).length
  const pendencias = p?.pendencias ?? []

  return (
    <div className="mx-auto max-w-2xl space-y-6 pb-8">
      <Link to="/estoque/vitrine" className="-ml-1 inline-flex min-h-11 items-center rounded-2xl px-1 text-[17px] font-semibold text-slate-700 hover:text-slate-900">
        ← Loja
      </Link>
      <div>
        <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-grafite">Sistema PHONEITZ</h2>
        <p className="mt-1 text-[14px] leading-relaxed text-suave">
          A Loja e o estoque são o mesmo sistema. Aparelho que entra em estoque aparece aqui como rascunho, com modelo, cor, capacidade e bateria. Você põe as
          fotos e o preço e publica. Reservou ou vendeu no estoque, muda na Loja sozinho, na hora.
        </p>
      </div>

      {v.erro && <ErrorMessage message={v.erro} />}

      {!p || emEstoque === null ? (
        <LoadingSpinner />
      ) : (
        <>
          <div role="status" className="rounded-2xl border border-ok/30 bg-ok/5 px-4 py-3 text-[14.5px] text-ok">
            <p className="font-medium">Ligado direto ao estoque · lido {lidoEm ? tempoRelativo(lidoEm, agora) : 'agora'}</p>
            <p className="mt-0.5">
              {emEstoque} {emEstoque === 1 ? 'aparelho em estoque' : 'aparelhos em estoque'} · {ligados} {ligados === 1 ? 'ligado' : 'ligados'} à Loja
            </p>
          </div>

          <button
            type="button"
            onClick={() => void buscarAgora()}
            disabled={buscando}
            className="inline-flex h-12 w-full items-center justify-center rounded-full border border-linha-forte bg-papel px-5 text-[15px] font-medium text-grafite hover:border-grafite disabled:opacity-60"
          >
            {buscando ? 'Buscando…' : 'Buscar agora'}
          </button>

          <section aria-labelledby="esperando" className="space-y-3">
            <h3 id="esperando" className="text-[13px] font-medium uppercase tracking-[0.12em] text-suave">
              Esperando fotos e preço ({esperando.length})
            </h3>
            {esperando.length === 0 ? (
              <p className="text-[14.5px] text-suave">Nenhum. Tudo que veio do estoque já está completo.</p>
            ) : (
              <ul className="divide-y divide-linha overflow-hidden rounded-3xl border border-linha bg-papel">
                {esperando.map((a) => {
                  const qtd = fotosPor.get(a.id) ?? 0
                  return (
                    <li key={a.id}>
                      <Link to={`/estoque/vitrine/${a.id}`} className="flex items-center gap-3 px-4 py-3.5 hover:bg-vitrine/60">
                        <span className="w-12 shrink-0 text-[13px] text-suave">{a.codigo}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[15px] font-medium text-grafite">
                            {nomeModelo(a.modelo_slug)} {rotuloCapacidade(a.capacidade_gb)} {a.cor}
                          </span>
                          <span className="block text-[13.5px] text-suave">
                            {a.bateria_saude ? `Bateria ${a.bateria_saude}% · ` : ''}
                            {a.cor === 'A conferir' ? 'cor a conferir · ' : ''}
                            {qtd === 0 ? 'sem fotos' : `${qtd} ${qtd === 1 ? 'foto' : 'fotos'}`}
                            {a.preco_centavos ? '' : ' · sem preço'}
                          </span>
                        </span>
                        <span aria-hidden="true" className="text-suave">
                          ›
                        </span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          <section aria-labelledby="fora" className="space-y-3">
            <h3 id="fora" className="text-[13px] font-medium uppercase tracking-[0.12em] text-suave">
              Não entraram na Loja ({pendencias.length})
            </h3>
            {pendencias.length === 0 ? (
              <p className="text-[14.5px] text-suave">Nenhum. Tudo que está em estoque entrou na Loja.</p>
            ) : (
              <ul className="divide-y divide-linha overflow-hidden rounded-3xl border border-linha bg-papel">
                {pendencias.map((x) => (
                  <li key={x.aparelho_id} className="flex items-center gap-3 px-4 py-3.5">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-medium text-grafite">{x.nome ?? 'Aparelho'}</span>
                      <span className="block text-[13.5px] text-alerta">{x.motivo}</span>
                    </span>
                    <Link to="/estoque/aparelhos" className="shrink-0 text-[14px] text-suave underline underline-offset-4 hover:text-grafite">
                      Corrigir
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  )
}
