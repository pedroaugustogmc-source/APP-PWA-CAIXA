import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { useVendas } from '../hooks/useVendas'
import { souDonoDaLoja } from '../lib/donoDaLoja'
import { lerLojaAtual } from '../lib/vitrineApi'
import { lucroDaVenda, totalDaVenda } from '../lib/vendaNumeros'
import { hojeNaLoja } from '../lib/avisosPlataforma'
import { LoadingSpinner } from '../components/LoadingSpinner'
import { ErrorMessage } from '../components/ErrorMessage'
import { formatBRL } from '../lib/format'
import { CANAIS, funilDoSite, origemDasVendas, resumoPorCanal, type EventoSite, type PedidoAviso, type VendaComOrigem } from '../lib/origemVenda'
import { desempenho, linhaDoModelo, type Desempenho } from '../lib/vendaExtras'
import { diasEntre } from '../lib/calculations'

const pct = (m: number | null) => (m === null ? '—' : `${(m * 100).toLocaleString('pt-BR', { maximumFractionDigits: 0 })}%`)
/** Valor médio, margem e prazo (pedido do Pedro, 25/12/2026, noite). */
function LinhaDesempenho({ d }: { d: Desempenho }) {
  return (
    <p className="mt-0.5 text-[12.5px] tabular-nums text-grafite" data-desempenho>
      valor médio {formatBRL(d.ticketMedio)} · margem {pct(d.margem)} · {d.diasMedios === null ? 'sem prazo' : `vende em ${d.diasMedios} ${d.diasMedios === 1 ? 'dia' : 'dias'}`}
    </p>
  )
}

type Periodo = 'mes' | '90' | 'tudo'
const ROTULO_PERIODO: Record<Periodo, string> = { mes: 'Este mês', '90': 'Últimos 90 dias', tudo: 'Tudo' }
const ROTULO_ORIGEM: Record<string, string> = { bio: 'Bio do Instagram', story: 'Story', whatsapp: 'Status do WhatsApp', outro: 'Google e outros sites', direto: 'Direto' }
const TITULO = new Map(CANAIS.map((c) => [c.canal, c.titulo]))
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

function somarDias(iso: string, d: number): string {
  const x = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10) + d))
  return x.toISOString().slice(0, 10)
}

/** O que o site guardou (anônimo): anúncios, toques e visitas, pedidos de aviso. Só da loja de quem está logado. */
function useDadosDoSite() {
  const [dados, setDados] = useState<{ anuncioDoAparelho: Map<string, string>; eventos: EventoSite[]; pedidosAviso: PedidoAviso[] } | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  useEffect(() => {
    let vivo = true
    void (async () => {
      try {
        const { lojaId } = await lerLojaAtual()
        if (!lojaId) throw new Error('sem loja')
        const db = supabase as unknown as SupabaseClient
        const [a, ev, av] = await Promise.all([
          db.from('vitrine_aparelhos').select('id, aparelho_id').eq('loja_id', lojaId),
          db.from('vitrine_eventos').select('tipo, origem, vitrine_aparelho_id, criado_em').eq('loja_id', lojaId).order('criado_em', { ascending: false }).limit(20000),
          db.from('vitrine_avisos').select('whatsapp, criado_em').eq('loja_id', lojaId),
        ])
        if (a.error || ev.error || av.error) throw new Error('leitura')
        if (!vivo) return
        setDados({
          anuncioDoAparelho: new Map(((a.data ?? []) as { id: string; aparelho_id: string | null }[]).filter((x) => x.aparelho_id).map((x) => [x.aparelho_id!, x.id])),
          eventos: (ev.data ?? []) as EventoSite[],
          pedidosAviso: (av.data ?? []) as PedidoAviso[],
        })
      } catch {
        if (vivo) setErro('Não consegui ler os números do site agora. As vendas aparecem, mas sem o canal do site.')
        if (vivo) setDados({ anuncioDoAparelho: new Map(), eventos: [], pedidosAviso: [] })
      }
    })()
    return () => {
      vivo = false
    }
  }, [])
  return { dados, erro }
}

/**
 * De onde vem a venda (pedido do Pedro, 24/12/2026: automático, só ele vê, sem nada manual).
 * Liga cada venda ao canal pelo que o site e o painel já guardam; mostra o lucro de cada canal.
 */
export default function OrigemVendasPage() {
  const [dono, setDono] = useState<boolean | null>(null)
  useEffect(() => {
    void souDonoDaLoja().then(setDono)
  }, [])
  const { vendas, loading, error } = useVendas()
  const site = useDadosDoSite()
  const [periodo, setPeriodo] = useState<Periodo>('90')
  const hoje = hojeNaLoja(Date.now())
  const inicio = periodo === 'mes' ? `${hoje.slice(0, 7)}-01` : periodo === '90' ? somarDias(hoje, -89) : '0000-01-01'

  const todas = useMemo<VendaComOrigem[]>(() => {
    if (!site.dados) return []
    return origemDasVendas({
      vendas: vendas.map((v) => ({
        id: v.id,
        data_venda: v.data_venda,
        status: v.status,
        cliente_id: v.cliente_id,
        cliente_nome: v.cliente_nome,
        cliente_contato: v.cliente_contato,
        aparelhos: v.itens.map((i) => i.aparelho_id).filter((x): x is string => !!x),
        lucro: lucroDaVenda(v),
        total: totalDaVenda(v),
      })),
      ...site.dados,
    })
  }, [vendas, site.dados])

  // Da mais recente para a mais antiga, como na tela de Vendas.
  const doPeriodo = todas
    .filter((x) => x.venda.data_venda >= inicio && x.venda.data_venda <= hoje)
    .sort((a, b) => b.venda.data_venda.localeCompare(a.venda.data_venda) || b.venda.id.localeCompare(a.venda.id))
  const resumo = resumoPorCanal(doPeriodo)
  // Dias no estoque até vender e modelo de cada venda (pelo aparelho da venda).
  const porVenda = useMemo(() => {
    const m = new Map<string, { dias: number | null; modelo: string | null }>()
    for (const v of vendas) {
      const ap = v.itens.map((i) => i.aparelho).filter((a): a is NonNullable<typeof a> => !!a)
      const dias = ap.filter((a) => a.data_compra).map((a) => diasEntre(a.data_compra, v.data_venda))
      m.set(v.id, { dias: dias.length ? Math.round(dias.reduce((t, x) => t + x, 0) / dias.length) : null, modelo: linhaDoModelo(ap[0]?.modelo || ap[0]?.nome) })
    }
    return m
  }, [vendas])
  const paraDesempenho = (lista: VendaComOrigem[]) => lista.map((x) => ({ total: x.venda.total, lucro: x.venda.lucro, dias: porVenda.get(x.venda.id)?.dias ?? null }))
  const porModelo = (() => {
    const grupos = new Map<string, VendaComOrigem[]>()
    for (const x of doPeriodo) {
      const mod = porVenda.get(x.venda.id)?.modelo
      if (!mod) continue
      grupos.set(mod, [...(grupos.get(mod) ?? []), x])
    }
    return [...grupos.entries()].map(([modelo, l]) => ({ modelo, d: desempenho(paraDesempenho(l)), lucro: l.reduce((t, x) => t + x.venda.lucro, 0) })).sort((a, b) => b.lucro - a.lucro || b.d.vendas - a.d.vendas)
  })()
  const eventosDoPeriodo = (site.dados?.eventos ?? []).filter((e) => e.criado_em.slice(0, 10) >= inicio)
  const funil = funilDoSite(eventosDoPeriodo, doPeriodo)
  const nomeAparelho = new Map(vendas.flatMap((v) => v.itens.map((i) => [v.id, i.aparelho?.nome ?? i.acessorio?.nome ?? ''] as const)))
  const doSite = doPeriodo.filter((x) => x.canal.startsWith('site_')).length

  if (dono === false) {
    return (
      <div className="space-y-3">
        <Link to="/vendas" className="text-[14px] font-medium text-suave hover:text-grafite">
          ← Vendas
        </Link>
        <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-grafite">De onde vem a venda</h2>
        <p className="text-[14px] text-suave">Só o dono da loja vê esta tela.</p>
      </div>
    )
  }
  if (dono === null || loading || !site.dados) return <LoadingSpinner label="Ligando as vendas aos canais…" />

  return (
    <div className="space-y-5" data-origem-vendas>
      <div className="space-y-1">
        <Link to="/vendas" className="text-[14px] font-medium text-suave hover:text-grafite">
          ← Vendas
        </Link>
        <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-grafite">De onde vem a venda</h2>
        <p className="text-[14px] leading-snug text-suave">
          Cada venda ganha o canal sozinha, pelo que o site e o painel já guardam. Você não precisa marcar nada. Só você vê.
        </p>
      </div>

      {error && <ErrorMessage message={error} />}
      {site.erro && <p className="rounded-2xl border border-alerta/30 bg-alerta/5 px-3 py-2 text-[13.5px] text-alerta">{site.erro}</p>}

      <div className="flex flex-wrap gap-2" role="group" aria-label="Período">
        {(Object.keys(ROTULO_PERIODO) as Periodo[]).map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={periodo === p}
            onClick={() => setPeriodo(p)}
            className={`min-h-9 rounded-full border px-3 text-[13.5px] font-medium ${periodo === p ? 'border-grafite bg-grafite text-creme' : 'border-linha bg-papel text-grafite hover:border-grafite'}`}
          >
            {ROTULO_PERIODO[p]}
          </button>
        ))}
      </div>

      {doPeriodo.length === 0 ? (
        <p className="rounded-3xl border border-linha bg-papel p-5 text-[14.5px] text-suave" data-origem-vazio>
          Nenhuma venda em {ROTULO_PERIODO[periodo].toLowerCase()}. Quando vender, a venda aparece aqui com o canal.
        </p>
      ) : (
        <section aria-label="Por canal" className="rounded-3xl border border-linha bg-papel p-5" data-origem-canais>
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <h3 className="text-[16px] font-medium text-grafite">Por canal</h3>
            <span className="text-[12.5px] text-suave">
              {doPeriodo.length} {doPeriodo.length === 1 ? 'venda' : 'vendas'} · {doSite} pelo site
            </span>
          </div>
          <ul className="space-y-3">
            {resumo.map((r) => {
              const pctVendas = Math.round((r.vendas / doPeriodo.length) * 100)
              return (
                <li key={r.canal} data-canal={r.canal}>
                  <div className="flex items-baseline justify-between gap-3 text-[14px]">
                    <span className="min-w-0 truncate font-medium text-grafite">{r.titulo}</span>
                    <span className="shrink-0 tabular-nums text-grafite">
                      {r.vendas} · <span className={r.lucro < 0 ? 'text-loss' : 'text-profit'}>{formatBRL(r.lucro)}</span>
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-vitrine" aria-hidden="true">
                    <div className="h-full rounded-full bg-terracota" style={{ width: `${Math.max(pctVendas, 3)}%` }} />
                  </div>
                  <LinhaDesempenho d={desempenho(paraDesempenho(doPeriodo.filter((x) => x.canal === r.canal)))} />
                  <p className="mt-0.5 text-[12px] text-suave">
                    {pctVendas}% das vendas · {r.detalhe}
                  </p>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {porModelo.length > 0 && (
        <section aria-label="Por modelo" className="rounded-3xl border border-linha bg-papel p-5" data-origem-modelos>
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <h3 className="text-[16px] font-medium text-grafite">Por modelo</h3>
            <span className="text-[12.5px] text-suave">do que mais deu lucro para o que menos deu</span>
          </div>
          <ul className="divide-y divide-linha">
            {porModelo.map((m) => (
              <li key={m.modelo} className="py-2.5" data-modelo={m.modelo}>
                <div className="flex items-baseline justify-between gap-3 text-[14px]">
                  <span className="min-w-0 truncate font-medium text-grafite">{m.modelo}</span>
                  <span className="shrink-0 tabular-nums text-grafite">
                    {m.d.vendas} · <span className={m.lucro < 0 ? 'text-loss' : 'text-profit'}>{formatBRL(m.lucro)}</span>
                  </span>
                </div>
                <LinhaDesempenho d={m.d} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-label="Funil do site" className="rounded-3xl border border-linha bg-papel p-5" data-origem-funil>
        <h3 className="mb-1 text-[16px] font-medium text-grafite">Funil do site</h3>
        <p className="mb-3 text-[13px] text-suave">Visitas, toques no WhatsApp e vendas, por onde a pessoa chegou.</p>
        {funil.length === 0 ? (
          <p className="text-[14px] text-suave">
            O site ainda não registrou visitas nesse período. A Loja está escondida até você dizer &quot;pode publicar&quot;; depois, use os links com ?ref=bio e ?ref=story
            para cada canal aparecer aqui.
          </p>
        ) : (
          <ul className="divide-y divide-linha text-[14px]">
            {funil.map((f) => (
              <li key={f.origem} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-2" data-funil={f.origem}>
                <span className="text-grafite">{ROTULO_ORIGEM[f.origem]}</span>
                <span className="tabular-nums text-suave">
                  {plural(f.visitas, 'visita', 'visitas')} → {plural(f.toques, 'toque', 'toques')} →{' '}
                  <span className="font-medium text-grafite">{plural(f.vendas, 'venda', 'vendas')}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {doPeriodo.length > 0 && (
        <details className="rounded-3xl border border-linha bg-papel px-5 py-4" data-origem-lista>
          <summary className="cursor-pointer text-[14.5px] font-medium text-grafite">Venda por venda ({doPeriodo.length})</summary>
          <ul className="mt-2 divide-y divide-linha text-[13.5px]">
            {doPeriodo.map((x) => (
              <li key={x.venda.id} className="py-2" data-venda-origem={x.canal}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate text-grafite">
                    {ddmm(x.venda.data_venda)} · {x.venda.cliente_nome?.trim() || 'Sem nome'}
                    {nomeAparelho.get(x.venda.id) ? ` · ${nomeAparelho.get(x.venda.id)}` : ''}
                  </span>
                  <span className="shrink-0 font-medium text-grafite">{TITULO.get(x.canal)}</span>
                </div>
                <p className="text-[12px] text-suave">{x.motivo}</p>
              </li>
            ))}
          </ul>
        </details>
      )}

      <details className="rounded-2xl bg-vitrine/60 px-4 py-3 text-[13px] leading-snug text-suave">
        <summary className="cursor-pointer font-medium text-grafite">Como a conta é feita</summary>
        <ul className="mt-2 list-disc space-y-1 pl-4">
          <li>Lista de espera: o telefone da venda pediu aviso na Loja até 90 dias antes.</li>
          <li>Site: alguém tocou no WhatsApp na página daquele aparelho até 14 dias antes da venda. Vale a origem desse toque (bio, story, status, Google).</li>
          <li>Cliente que voltou: já tinha comprado antes, pelo cadastro, pelo telefone ou pelo nome completo.</li>
          <li>Toque no botão geral do site no dia da venda ou na véspera conta como site, um toque para cada venda.</li>
          <li>O resto é fora do site: indicação, Marketplace ou conversa direta. O site não guarda nada sobre a pessoa.</li>
        </ul>
      </details>
    </div>
  )
}
