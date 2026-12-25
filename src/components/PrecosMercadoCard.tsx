import { useEffect, useState, type FormEvent } from 'react'
import { useLocation } from 'react-router-dom'
import { Card, CardLabel } from './Card'
import { Button } from './Button'
import { ErrorMessage } from './ErrorMessage'
import { inputClass } from './Field'
import { MODELOS_APPLE } from '../loja/lib/catalogo-apple'
import { DIAS_LEITURA_ANTIGA } from '../lib/precoInteligente'
import { centavosParaCampo, hojeNoBrasil, lerReais } from '../lib/vitrine'
import { usePrecosMercado, type LinhaPrecoMercado } from '../hooks/usePrecosMercado'
import { textoVariacao, type SerieMercado } from '../lib/mercadoHistorico'

const reais = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })
const dataBr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`
const nomeDo = (slug: string) => MODELOS_APPLE.find((m) => m.slug === slug)?.nome ?? slug
const cap = (gb: number) => (gb >= 1024 ? `${gb / 1024} TB` : `${gb} GB`)
const dias = (de: string, ate: string) => Math.round((Date.parse(`${ate}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86_400_000)

/**
 * Preços de mercado (base do preço inteligente). Vêm da Tabela Semanal de Preços; aqui o dono confere,
 * corrige ou acrescenta. Só o painel vê.
 */
export function PrecosMercadoCard() {
  const m = usePrecosMercado()
  const [editando, setEditando] = useState<LinhaPrecoMercado | 'novo' | null>(null)
  const [aberto, setAberto] = useState<string | null>(null)
  const { hash } = useLocation()
  useEffect(() => {
    if (hash !== '#precos-mercado' || m.carregando) return
    const ir = (suave: boolean) => document.getElementById('precos-mercado')?.scrollIntoView({ behavior: suave ? 'smooth' : 'auto', block: 'start' })
    ir(true)
    // O resto de Ajustes pode terminar de carregar depois e empurrar o cartão para baixo:
    // confere de novo e, se saiu da vista, volta a rolar.
    const conferir = () => {
      const el = document.getElementById('precos-mercado')
      if (!el) return
      const r = el.getBoundingClientRect()
      if (r.top < 0 || r.top > window.innerHeight * 0.6) ir(false)
    }
    const t1 = window.setTimeout(conferir, 700)
    const t2 = window.setTimeout(conferir, 1600)
    return () => {
      window.clearTimeout(t1)
      window.clearTimeout(t2)
    }
  }, [hash, m.carregando])
  const hoje = hojeNoBrasil()
  const ordenados = [...m.precos].sort(
    (a, b) => (MODELOS_APPLE.find((x) => x.slug === a.modelo_slug)?.ordem ?? 0) - (MODELOS_APPLE.find((x) => x.slug === b.modelo_slug)?.ordem ?? 0) || a.capacidade_gb - b.capacidade_gb,
  )

  return (
    <Card>
      <div id="precos-mercado" className="scroll-mt-24">
        <CardLabel>Preços de mercado</CardLabel>
        <p className="-mt-1 mb-3 text-[13px] leading-snug text-suave">
          Mediana dos anúncios de Imperatriz, da Tabela Semanal de Preços. É a base do preço inteligente. O cliente não vê. Toque no modelo para ver semana a semana.
        </p>
        {m.erro && <ErrorMessage message={m.erro} />}
        {!m.carregando && ordenados.length === 0 && <p className="text-[14px] text-suave">Nenhum preço de mercado ainda.</p>}
        <ul className="divide-y divide-linha" data-precos-mercado>
          {ordenados.map((p) => {
            const idade = dias(p.lido_em, hoje)
            const serie = m.series.get(`${p.modelo_slug}|${p.capacidade_gb}`)
            const variacao = serie ? textoVariacao(serie) : null
            const estaAberto = aberto === p.id
            return (
              <li key={p.id} className="py-2.5 text-[14px]" data-preco-modelo={`${p.modelo_slug}|${p.capacidade_gb}`}>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setAberto(estaAberto ? null : p.id)}
                    aria-expanded={estaAberto}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="truncate text-grafite">
                      {nomeDo(p.modelo_slug)} · {cap(p.capacidade_gb)}
                    </p>
                    <p className={`text-[12.5px] ${idade > DIAS_LEITURA_ANTIGA ? 'text-alerta' : 'text-suave'}`}>
                      {p.amostras ? `${p.amostras} anúncios · ` : ''}
                      {dataBr(p.lido_em)}
                      {idade > DIAS_LEITURA_ANTIGA ? ` · ${idade} dias` : ''}
                    </p>
                    {variacao && (
                      <p data-variacao className={`text-[12.5px] ${serie!.delta! < 0 ? 'text-loss' : serie!.delta! > 0 ? 'text-profit' : 'text-suave'}`}>
                        {variacao}
                      </p>
                    )}
                  </button>
                  {serie && serie.pontos.length >= 2 && <Linha serie={serie} largura={52} altura={18} className="hidden shrink-0 sm:block" />}
                  <span className="shrink-0 font-medium tabular-nums text-grafite">{reais(p.mediana_centavos)}</span>
                  {m.dono && (
                    <button type="button" onClick={() => setEditando(p)} className="shrink-0 rounded-full px-2 py-1 text-[13px] font-medium text-suave hover:bg-vitrine hover:text-grafite">
                      Editar
                    </button>
                  )}
                </div>
                {estaAberto && <Semanas serie={serie} />}
              </li>
            )
          })}
        </ul>
        {m.dono && !editando && (
          <button type="button" onClick={() => setEditando('novo')} className="mt-2 text-[13.5px] font-medium text-grafite underline decoration-linha-forte underline-offset-4">
            + Adicionar modelo
          </button>
        )}
        {editando && (
          <EditarPreco
            linha={editando === 'novo' ? null : editando}
            aoFechar={() => setEditando(null)}
            aoSalvar={m.salvar}
            aoApagar={m.apagar}
          />
        )}
      </div>
    </Card>
  )
}

/** Linha das últimas 12 leituras (só o desenho; os números estão em "semana a semana"). */
function Linha({ serie, largura, altura, className, esticar = false }: { serie: SerieMercado; largura: number; altura: number; className: string; esticar?: boolean }) {
  const pts = serie.pontos.slice(-12)
  const valores = pts.map((x) => x.mediana)
  const min = Math.min(...valores)
  const max = Math.max(...valores)
  const W = largura
  const H = altura
  const xy = pts.map((x, i) => {
    const px = pts.length === 1 ? W / 2 : (i / (pts.length - 1)) * (W - 4) + 2
    const py = max === min ? H / 2 : H - 2 - ((x.mediana - min) / (max - min)) * (H - 4)
    return [Math.round(px * 10) / 10, Math.round(py * 10) / 10] as const
  })
  const ultimo = xy[xy.length - 1]!
  const cor = (serie.delta ?? 0) < 0 ? 'var(--color-loss)' : (serie.delta ?? 0) > 0 ? 'var(--color-profit)' : 'var(--color-suave)'
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio={esticar ? 'none' : undefined} aria-hidden="true" className={className} data-linha-preco>
      <polyline points={xy.map(([x, y]) => `${x},${y}`).join(' ')} fill="none" stroke={cor} strokeWidth={esticar ? 2 : 1.5} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
      {!esticar && <circle cx={ultimo[0]} cy={ultimo[1]} r={2} fill={cor} />}
    </svg>
  )
}

/** Semana a semana, da mais nova para a mais antiga, com a diferença para a leitura anterior. */
function Semanas({ serie }: { serie: SerieMercado | undefined }) {
  if (!serie || serie.pontos.length === 0) {
    return <p className="mt-2 rounded-xl bg-vitrine/60 px-3 py-2 text-[13px] text-suave">Ainda sem histórico. Cada nova Tabela Semanal fica guardada aqui.</p>
  }
  const linhas = [...serie.pontos].reverse().slice(0, 12)
  return (
    <div className="mt-2 rounded-xl bg-vitrine/60 px-3 py-2 sm:max-w-sm" data-semanas>
      <p className="mb-1 text-[12px] font-medium uppercase tracking-[0.08em] text-suave">Semana a semana</p>
      {serie.pontos.length >= 2 && <Linha serie={serie} largura={240} altura={44} esticar className="mb-1.5 block h-11 w-full sm:hidden" />}
      <ul className="space-y-0.5 text-[13px]">
        {linhas.map((x, i) => {
          const anterior = linhas[i + 1]
          const dif = anterior ? x.mediana - anterior.mediana : null
          return (
            <li key={x.lidoEm} className="flex items-center justify-between gap-3 tabular-nums">
              <span className="text-suave">{dataBr(x.lidoEm)}</span>
              <span className="flex items-center gap-2">
                {dif !== null && dif !== 0 && (
                  <span className={dif < 0 ? 'text-loss' : 'text-profit'}>
                    {dif < 0 ? '↓' : '↑'} {reais(Math.abs(dif))}
                  </span>
                )}
                <span className="font-medium text-grafite">{reais(x.mediana)}</span>
              </span>
            </li>
          )
        })}
      </ul>
      {serie.pontos.length > 12 && <p className="mt-1 text-[12px] text-suave">Mostrando as 12 leituras mais recentes.</p>}
    </div>
  )
}

function EditarPreco({
  linha,
  aoFechar,
  aoSalvar,
  aoApagar,
}: {
  linha: LinhaPrecoMercado | null
  aoFechar: () => void
  aoSalvar: ReturnType<typeof usePrecosMercado>['salvar']
  aoApagar: ReturnType<typeof usePrecosMercado>['apagar']
}) {
  const hoje = hojeNoBrasil()
  const [slug, setSlug] = useState(linha?.modelo_slug ?? 'iphone-13')
  const modelo = MODELOS_APPLE.find((x) => x.slug === slug)
  const [capacidade, setCapacidade] = useState(linha?.capacidade_gb ?? modelo?.capacidades.find((c) => c >= 128) ?? 128)
  const [mediana, setMediana] = useState(linha ? centavosParaCampo(linha.mediana_centavos) : '')
  const [amostras, setAmostras] = useState(linha?.amostras ? String(linha.amostras) : '')
  const [lojaNacional, setLojaNacional] = useState(linha?.referencia_loja_centavos ? centavosParaCampo(linha.referencia_loja_centavos) : '')
  const [data, setData] = useState(linha?.lido_em ?? hoje)
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  async function salvar(e: FormEvent) {
    e.preventDefault()
    const c = lerReais(mediana)
    if (c === null || c < 10_000) return setErro('Digite a mediana, por exemplo 2.399.')
    const ln = lojaNacional.trim() ? lerReais(lojaNacional) : null
    if (lojaNacional.trim() && (ln === null || ln < 10_000)) return setErro('Preço de loja nacional com formato inválido.')
    const n = amostras.trim() ? Number(amostras.replace(/\D/g, '')) : null
    if (!data || data > hoje) return setErro('A data da leitura não pode ser no futuro.')
    setOcupado(true)
    const { error } = await aoSalvar({ modelo_slug: slug, capacidade_gb: capacidade, mediana_centavos: c, amostras: n, referencia_loja_centavos: ln, lido_em: data, fonte: linha?.fonte ?? 'Informado no painel' })
    setOcupado(false)
    if (error) return setErro(error)
    aoFechar()
  }

  async function apagar() {
    if (!linha || !confirm(`Apagar o preço de mercado de ${nomeDo(linha.modelo_slug)} ${cap(linha.capacidade_gb)}?`)) return
    setOcupado(true)
    const { error } = await aoApagar(linha.id)
    setOcupado(false)
    if (error) return setErro(error)
    aoFechar()
  }

  return (
    <form onSubmit={salvar} className="mt-3 space-y-3 rounded-2xl border border-linha bg-vitrine/50 p-3.5" aria-label="Editar preço de mercado">
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <select value={slug} disabled={!!linha} onChange={(e) => setSlug(e.target.value)} className={inputClass} aria-label="Modelo">
          {MODELOS_APPLE.map((x) => (
            <option key={x.slug} value={x.slug}>
              {x.nome}
            </option>
          ))}
        </select>
        <select value={capacidade} disabled={!!linha} onChange={(e) => setCapacidade(Number(e.target.value))} className={inputClass} aria-label="Capacidade">
          {(modelo?.capacidades ?? [128]).map((c) => (
            <option key={c} value={c}>
              {cap(c)}
            </option>
          ))}
        </select>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="block text-[13px] text-suave">
          Mediana (R$)
          <input className={inputClass} inputMode="decimal" placeholder="2.399" value={mediana} onChange={(e) => setMediana(e.target.value)} aria-label="Mediana" />
        </label>
        <label className="block text-[13px] text-suave">
          Anúncios lidos
          <input className={inputClass} inputMode="numeric" placeholder="Opcional" value={amostras} onChange={(e) => setAmostras(e.target.value.replace(/\D/g, '').slice(0, 4))} aria-label="Anúncios lidos" />
        </label>
        <label className="block text-[13px] text-suave">
          Data da leitura
          <input className={inputClass} type="date" max={hoje} value={data} onChange={(e) => setData(e.target.value)} aria-label="Data da leitura" />
        </label>
        <label className="block text-[13px] text-suave">
          Loja nacional (R$)
          <input className={inputClass} inputMode="decimal" placeholder="Opcional" value={lojaNacional} onChange={(e) => setLojaNacional(e.target.value)} aria-label="Loja nacional" />
        </label>
      </div>
      {erro && <ErrorMessage message={erro} />}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" variant="primary" disabled={ocupado}>
          {ocupado ? 'Salvando…' : 'Salvar'}
        </Button>
        <Button type="button" variant="secondary" onClick={aoFechar} disabled={ocupado}>
          Cancelar
        </Button>
        {linha && (
          <button type="button" onClick={() => void apagar()} disabled={ocupado} className="ml-auto rounded-full px-3 py-2 text-[13px] font-medium text-loss hover:bg-loss/5">
            Apagar
          </button>
        )}
      </div>
    </form>
  )
}
