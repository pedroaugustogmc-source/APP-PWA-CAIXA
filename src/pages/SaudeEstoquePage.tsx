import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { useAparelhos } from '../hooks/useAparelhos'
import { useVendas } from '../hooks/useVendas'
import { useConfiguracoes } from '../hooks/useConfiguracoes'
import { usePrecosMercado } from '../hooks/usePrecosMercado'
import { useValoresOcultos } from '../hooks/useValoresOcultos'
import { EstoqueSubNav } from '../components/EstoqueSubNav'
import { LoadingSpinner } from '../components/LoadingSpinner'
import { formatBRL } from '../lib/format'
import { todayISO } from '../lib/calculations'
import { custoDeSegurar, diasParaVenderPorModelo, idadeDoEstoque, notaDeLiquidez, TAXA_CAPITAL_PADRAO, type Depreciacao, type FaixaIdade } from '../lib/saudeEstoque'

// Saúde do estoque (aprovado pelo Pedro, 25/12/2026, noite): idade em faixas, custo de segurar parado
// (com o capital investido) e nota de liquidez de cada aparelho. Só o painel vê; o cliente nunca.

const COR_FAIXA: Record<FaixaIdade['id'], string> = { novo: 'bg-profit', atencao: 'bg-stale', parado: 'bg-terracota', encalhado: 'bg-loss' }
const pctTexto = (v: number) => `${(v * 100).toLocaleString('pt-BR', { maximumFractionDigits: 0 })}%`

interface LinhaVitrine {
  aparelho_id: string | null
  modelo_slug: string | null
  capacidade_gb: number | null
  preco_centavos: number | null
  status: string
}

export function SaudeEstoquePage() {
  const { moeda, ocultos } = useValoresOcultos()
  const { aparelhos, loading: carregandoAparelhos } = useAparelhos()
  const { vendas, loading: carregandoVendas } = useVendas()
  const { config, salvar, loading: carregandoConfig } = useConfiguracoes()
  const mercado = usePrecosMercado()
  const taxaConfig = (config as { taxa_capital_anual?: number | null }).taxa_capital_anual ?? null
  const [depreciacoes, setDepreciacoes] = useState<Depreciacao[]>([])
  const [vitrine, setVitrine] = useState<LinhaVitrine[]>([])
  const [aberta, setAberta] = useState<FaixaIdade['id'] | null>(null)
  const [taxaTexto, setTaxaTexto] = useState('')
  const [taxaAviso, setTaxaAviso] = useState<string | null>(null)
  const [verTodos, setVerTodos] = useState(false)

  useEffect(() => {
    const db = supabase as unknown as SupabaseClient
    void db.from('depreciacao_modelos').select('modelo, condicao, valor_base, depreciacao_mensal_pct').then(({ data }) => setDepreciacoes((data ?? []) as Depreciacao[]))
    void db
      .from('vitrine_aparelhos')
      .select('aparelho_id, modelo_slug, capacidade_gb, preco_centavos, status')
      .is('excluido_em', null)
      .then(({ data }) => setVitrine((data ?? []) as LinhaVitrine[]))
  }, [])
  useEffect(() => {
    setTaxaTexto(String((taxaConfig ?? TAXA_CAPITAL_PADRAO).toLocaleString('pt-BR')))
  }, [taxaConfig])

  const hoje = todayISO()
  const idade = useMemo(() => idadeDoEstoque(aparelhos, hoje), [aparelhos, hoje])
  const segurar = useMemo(() => custoDeSegurar(aparelhos, { hoje, taxaAnual: taxaConfig ?? null, depreciacoes }), [aparelhos, hoje, taxaConfig, depreciacoes])
  const porModelo = useMemo(() => diasParaVenderPorModelo(vendas), [vendas])
  const liquidez = useMemo(() => {
    const porAparelho = new Map(vitrine.filter((v) => v.aparelho_id).map((v) => [v.aparelho_id!, v]))
    return aparelhos
      .filter((a) => (a.status === 'em_estoque' || a.status === 'reservado') && Number(a.custo_compra) > 0)
      .map((a) => {
        const v = porAparelho.get(a.id)
        const m = v?.modelo_slug && v.capacidade_gb ? mercado.precos.find((p) => p.modelo_slug === v.modelo_slug && p.capacidade_gb === v.capacidade_gb) : null
        const preco = v?.preco_centavos ? v.preco_centavos / 100 : a.preco_sugerido ? Number(a.preco_sugerido) : null
        return { a, l: notaDeLiquidez(a, { hoje, precoAnuncio: preco, medianaMercado: m ? m.mediana_centavos / 100 : null, diasPorModelo: porModelo }) }
      })
      .sort((x, y) => x.l.nota - y.l.nota)
  }, [aparelhos, vitrine, mercado.precos, porModelo, hoje])

  async function salvarTaxa() {
    const v = Number(taxaTexto.replace(/\./g, '').replace(',', '.'))
    if (!Number.isFinite(v) || v < 0 || v > 100) return setTaxaAviso('Use um número entre 0 e 100.')
    const { error } = await salvar({ taxa_capital_anual: Math.round(v * 100) / 100 })
    setTaxaAviso(error ?? 'Salvo.')
  }

  if (carregandoAparelhos || carregandoVendas || carregandoConfig) return <LoadingSpinner label="Calculando a saúde do estoque…" />
  const maxCapital = Math.max(1, ...idade.faixas.map((f) => f.capital))

  return (
    <div className="space-y-5">
      <EstoqueSubNav />
      <div>
        <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-grafite">Saúde do estoque</h2>
        <p className="mt-0.5 text-[13.5px] text-suave">
          {idade.total} {idade.total === 1 ? 'aparelho seu' : 'aparelhos seus'} na loja · {moeda(formatBRL(idade.capital))} de custo. Consignados ficam de fora (o dinheiro não é seu).
        </p>
      </div>

      {/* 1. Idade do estoque */}
      <section className="rounded-3xl border border-linha bg-papel p-4 sm:p-5" aria-label="Idade do estoque" data-idade-estoque>
        <h3 className="text-[15px] font-semibold text-grafite">Idade do estoque</h3>
        <p className="text-[12.5px] text-suave">Quanto tempo cada aparelho está parado, quanto dinheiro está em cada faixa e o que fazer.</p>
        <ul className="mt-3 space-y-2.5">
          {idade.faixas.map((f) => (
            <li key={f.id} data-faixa={f.id}>
              <button type="button" onClick={() => setAberta(aberta === f.id ? null : f.id)} className="w-full text-left" aria-expanded={aberta === f.id} disabled={!f.qtd}>
                <div className="flex items-baseline justify-between gap-3 text-[13.5px]">
                  <span className="font-medium text-grafite">
                    {f.titulo} <span className="font-normal text-suave">· {f.qtd} {f.qtd === 1 ? 'aparelho' : 'aparelhos'}</span>
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums text-grafite" data-faixa-capital>
                    {moeda(formatBRL(f.capital))}
                  </span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-vitrine">
                  <div className={`h-full rounded-full ${COR_FAIXA[f.id]}`} style={{ width: `${ocultos ? 0 : f.capital ? Math.max(3, (f.capital / maxCapital) * 100) : 0}%` }} />
                </div>
                {f.qtd > 0 && <p className="mt-1 text-[12.5px] leading-snug text-suave" data-faixa-acao>{f.acao}</p>}
              </button>
              {aberta === f.id && (
                <ul className="mt-2 divide-y divide-linha rounded-2xl bg-creme px-3" data-faixa-lista>
                  {f.aparelhos.map((x) => (
                    <li key={x.id} className="flex items-center justify-between gap-3 py-2 text-[13px]">
                      <span className="min-w-0 truncate text-grafite">{x.nome}</span>
                      <span className="shrink-0 tabular-nums text-suave">
                        {x.dias} dias · {moeda(formatBRL(x.custo))}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      </section>

      {/* 2. Quanto custa segurar parado */}
      <section className="rounded-3xl border border-linha bg-papel p-4 sm:p-5" aria-label="Quanto custa segurar o aparelho parado" data-custo-parado>
        <h3 className="text-[15px] font-semibold text-grafite">Quanto custa segurar parado</h3>
        <p className="text-[12.5px] leading-snug text-suave">
          O dinheiro preso no aparelho deixa de render e o modelo perde valor com o tempo. Conta com o seu capital rendendo {segurar.taxaAnual.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}% ao ano
          {taxaConfig == null ? ' (CDI, com a Selic em 13,75% desde o Copom de 09/12/2026)' : ''}.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <div className="rounded-2xl bg-creme px-3 py-2.5">
            <p className="text-[11.5px] text-suave">Já custou até hoje</p>
            <p className="text-[17px] font-semibold tabular-nums text-grafite" data-custo-total>
              {moeda(formatBRL(segurar.total))}
            </p>
          </div>
          <div className="rounded-2xl bg-creme px-3 py-2.5">
            <p className="text-[11.5px] text-suave">Cada dia a mais</p>
            <p className="text-[17px] font-semibold tabular-nums text-grafite" data-custo-dia>
              {moeda(formatBRL(segurar.porDia))}
            </p>
          </div>
        </div>
        <ul className="mt-3 divide-y divide-linha">
          {(verTodos ? segurar.itens : segurar.itens.slice(0, 5)).map((i) => (
            <li key={i.id} className="py-2.5" data-custo-item>
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate text-[13.5px] font-medium text-grafite">{i.nome}</span>
                <span className="shrink-0 text-[13.5px] font-semibold tabular-nums text-grafite">{moeda(formatBRL(i.total))}</span>
              </div>
              <p className="mt-0.5 text-[12px] leading-snug text-suave">
                {i.dias} dias · {moeda(formatBRL(i.capital))} presos ({pctTexto(i.fatiaDoCapital)} do dinheiro do estoque) · rendimento perdido {moeda(formatBRL(i.rendimentoPerdido))}
                {i.desvalorizacao !== null ? ` · desvalorização ${moeda(formatBRL(i.desvalorizacao))}` : ''} · mais 30 dias: {moeda(formatBRL(i.em30Dias))}
              </p>
            </li>
          ))}
        </ul>
        {segurar.itens.length > 5 && (
          <button type="button" onClick={() => setVerTodos((v) => !v)} className="mt-1 text-[13px] font-medium text-grafite underline underline-offset-2">
            {verTodos ? 'Mostrar menos' : `Ver todos (${segurar.itens.length})`}
          </button>
        )}
        {!depreciacoes.length && (
          <p className="mt-2 text-[12px] text-suave">
            A desvalorização entra quando o modelo tem regra em{' '}
            <Link to="/estoque/vitrine/depreciacao" className="font-medium text-grafite underline underline-offset-2">
              Depreciação
            </Link>
            .
          </p>
        )}
        <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-linha pt-3">
          <label className="text-[12.5px] text-suave">
            Seu capital renderia ao ano (%)
            <input
              inputMode="decimal"
              value={taxaTexto}
              onChange={(e) => (setTaxaTexto(e.target.value), setTaxaAviso(null))}
              className="mt-1 block w-28 rounded-xl border border-linha-forte bg-papel px-3 py-2 text-[15px] tabular-nums text-grafite"
              data-taxa-capital
            />
          </label>
          <button type="button" onClick={() => void salvarTaxa()} className="min-h-10 rounded-full border border-linha px-4 text-[13.5px] font-medium text-grafite">
            Salvar taxa
          </button>
          {taxaAviso && <span className={`text-[12.5px] ${taxaAviso === 'Salvo.' ? 'text-profit' : 'text-loss'}`}>{taxaAviso}</span>}
        </div>
      </section>

      {/* 3. Nota de liquidez */}
      <section className="rounded-3xl border border-linha bg-papel p-4 sm:p-5" aria-label="Nota de liquidez" data-liquidez>
        <h3 className="text-[15px] font-semibold text-grafite">Nota de liquidez</h3>
        <p className="text-[12.5px] leading-snug text-suave">De 0 a 100: a chance de cada aparelho vender rápido, pelo preço contra o mercado da cidade, o ritmo do modelo na sua loja, a bateria e o tempo parado. Os mais lentos primeiro.</p>
        {liquidez.length === 0 ? (
          <p className="mt-2 text-[13px] text-suave">Nenhum aparelho seu na loja agora.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {liquidez.map(({ a, l }) => (
              <li key={a.id} className="flex gap-3 rounded-2xl bg-creme px-3 py-2.5" data-liquidez-item={a.id}>
                <span
                  className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-[14px] font-semibold tabular-nums ${l.nota >= 70 ? 'bg-profit text-papel' : l.nota >= 45 ? 'bg-stale/20 text-grafite ring-1 ring-stale/60' : 'bg-loss text-papel'}`}
                  aria-label={`Nota ${l.nota} de 100`}
                  data-liquidez-nota={l.nota}
                >
                  {l.nota}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[13.5px] font-medium text-grafite">
                    {a.nome} <span className="font-normal text-suave">· {l.rotulo}</span>
                  </p>
                  <p className="text-[12px] leading-snug text-suave">{l.motivos.join(' · ')}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
