// Histórico de preço de mercado + alerta de mercado + aviso de lançamento (pedido do Pedro, 24/12/2026).
// O histórico vem da Tabela Semanal (o banco guarda cada leitura em precos_mercado_historico).
// - Alerta de mercado: quando o preço de um modelo que você TEM anunciado muda R$ 100 ou 4% ou mais
//   entre as duas últimas leituras (a mais nova com até 14 dias), avisa quanto mudou e como cada
//   anúncio seu ficou em relação ao mercado.
// - Aviso de lançamento: de 15/08 a 20/09 (época de iPhone novo), se houver no estoque aparelho das
//   linhas mais novas, avisa que elas costumam cair de preço depois do lançamento.
import { MODELOS_APPLE } from '../loja/lib/catalogo-apple'
import { modeloDoCatalogo } from './imeiCamera'
import type { AvisoPlataforma } from './avisosPlataforma'

export interface PontoHistorico {
  modelo_slug: string
  capacidade_gb: number
  mediana_centavos: number
  amostras?: number | null
  lido_em: string
}

export interface SerieMercado {
  chave: string
  modeloSlug: string
  capacidadeGb: number
  nome: string
  pontos: { lidoEm: string; mediana: number }[]
  atual: number
  lidoEm: string
  anterior: number | null
  lidoAntes: string | null
  delta: number | null
  deltaPct: number | null
}

export interface AnuncioParaMercado {
  id: string
  codigo: string
  modelo_slug: string | null
  capacidade_gb: number | null
  preco_centavos: number | null
  status: string
  condicao: string
}

const MUDANCA_MINIMA = 10_000
const MUDANCA_MINIMA_PCT = 0.04
const DIAS_RECENTE = 14

function diasEntre(de: string, ate: string): number {
  const a = Date.UTC(+de.slice(0, 4), +de.slice(5, 7) - 1, +de.slice(8, 10))
  const b = Date.UTC(+ate.slice(0, 4), +ate.slice(5, 7) - 1, +ate.slice(8, 10))
  return Math.round((b - a) / 86_400_000)
}

const reais = (c: number) => `R$ ${Math.round(c / 100).toLocaleString('pt-BR')}`
const dataCurta = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
const cap = (gb: number) => (gb >= 1024 ? `${gb / 1024} TB` : `${gb} GB`)

export function nomeDoModelo(slug: string, gb: number): string {
  const m = MODELOS_APPLE.find((x) => x.slug === slug)
  return `${m?.nome ?? slug} ${cap(gb)}`
}

/** Junta as leituras por modelo e capacidade, da mais antiga para a mais nova. */
export function seriesDeMercado(pontos: PontoHistorico[]): Map<string, SerieMercado> {
  const grupos = new Map<string, PontoHistorico[]>()
  for (const p of pontos) {
    const k = `${p.modelo_slug}|${p.capacidade_gb}`
    grupos.set(k, [...(grupos.get(k) ?? []), p])
  }
  const series = new Map<string, SerieMercado>()
  for (const [k, lista] of grupos) {
    const ordenada = [...lista].sort((a, b) => a.lido_em.localeCompare(b.lido_em))
    const ultimo = ordenada[ordenada.length - 1]!
    const penultimo = ordenada.length > 1 ? ordenada[ordenada.length - 2]! : null
    const delta = penultimo ? ultimo.mediana_centavos - penultimo.mediana_centavos : null
    series.set(k, {
      chave: k,
      modeloSlug: ultimo.modelo_slug,
      capacidadeGb: ultimo.capacidade_gb,
      nome: nomeDoModelo(ultimo.modelo_slug, ultimo.capacidade_gb),
      pontos: ordenada.map((p) => ({ lidoEm: p.lido_em, mediana: p.mediana_centavos })),
      atual: ultimo.mediana_centavos,
      lidoEm: ultimo.lido_em,
      anterior: penultimo?.mediana_centavos ?? null,
      lidoAntes: penultimo?.lido_em ?? null,
      delta,
      deltaPct: penultimo && penultimo.mediana_centavos > 0 ? delta! / penultimo.mediana_centavos : null,
    })
  }
  return series
}

/** "↓ R$ 100 desde 10/11" ou null quando não há leitura anterior. */
export function textoVariacao(s: SerieMercado): string | null {
  if (s.delta === null || !s.lidoAntes) return null
  if (s.delta === 0) return `igual desde ${dataCurta(s.lidoAntes)}`
  return `${s.delta < 0 ? '↓' : '↑'} ${reais(Math.abs(s.delta))} desde ${dataCurta(s.lidoAntes)}`
}

export function avisosDeMercado(e: { hoje: string; series: Map<string, SerieMercado>; anuncios: AnuncioParaMercado[] }): AvisoPlataforma[] {
  const saida: AvisoPlataforma[] = []
  for (const s of e.series.values()) {
    if (s.delta === null || s.anterior === null || diasEntre(s.lidoEm, e.hoje) > DIAS_RECENTE) continue
    if (Math.abs(s.delta) < MUDANCA_MINIMA && Math.abs(s.deltaPct ?? 0) < MUDANCA_MINIMA_PCT) continue
    const meus = e.anuncios.filter(
      (a) =>
        a.modelo_slug === s.modeloSlug &&
        a.capacidade_gb === s.capacidadeGb &&
        a.condicao === 'seminovo' &&
        ['rascunho', 'disponivel', 'reservado'].includes(a.status),
    )
    if (!meus.length) continue
    const caiu = s.delta < 0
    const detalhes = meus.map((a) => {
      if (a.preco_centavos === null) return `${a.codigo} ainda sem preço`
      const dif = a.preco_centavos - s.atual
      if (Math.abs(dif) < 5_000) return `${a.codigo} a ${reais(a.preco_centavos)}: no preço do mercado`
      return `${a.codigo} a ${reais(a.preco_centavos)}: ${reais(Math.abs(dif))} ${dif > 0 ? 'acima' : 'abaixo'} do mercado`
    })
    saida.push({
      chave: `mercado:${s.chave}:${s.lidoEm}`,
      area: 'loja',
      nivel: caiu ? 'atencao' : 'info',
      titulo: `Mercado do ${s.nome} ${caiu ? 'caiu' : 'subiu'} ${reais(Math.abs(s.delta))}`,
      texto: `${reais(s.anterior)} → ${reais(s.atual)} na Tabela Semanal de ${dataCurta(s.lidoEm)}. ${detalhes.join(' · ')}.`,
      quando: s.lidoEm,
      link: meus.length === 1 ? `/estoque/vitrine/${meus[0]!.id}` : '/estoque/vitrine',
      rotuloLink: meus.length === 1 ? `Abrir ${meus[0]!.codigo}` : 'Abrir a Loja',
    })
  }
  return saida
}

/**
 * As linhas mais novas, pelo catálogo: as duas últimas gerações numeradas (ex.: iPhone 18 e iPhone 17)
 * e as linhas lançadas junto com elas (ex.: iPhone Air, iPhone Duo). Muda sozinho quando o catálogo
 * ganhar a próxima geração.
 */
export function linhasMaisNovas(): string[] {
  const porLinha = new Map<string, { min: number; max: number }>()
  for (const m of MODELOS_APPLE) {
    const atual = porLinha.get(m.linha)
    porLinha.set(m.linha, { min: Math.min(atual?.min ?? m.ordem, m.ordem), max: Math.max(atual?.max ?? m.ordem, m.ordem) })
  }
  const numero = (l: string) => Number(/^iPhone (\d{1,2})$/.exec(l)?.[1] ?? NaN)
  const geracoes = [...porLinha.keys()].map(numero).filter((n) => Number.isFinite(n))
  if (!geracoes.length) return []
  const ultima = Math.max(...geracoes)
  const numeradas = [...porLinha.keys()].filter((l) => numero(l) === ultima || numero(l) === ultima - 1)
  const corte = Math.min(...numeradas.map((l) => porLinha.get(l)!.min))
  const juntas = [...porLinha.keys()].filter((l) => !Number.isFinite(numero(l)) && porLinha.get(l)!.min >= corte)
  return [...numeradas, ...juntas].sort((a, b) => porLinha.get(b)!.max - porLinha.get(a)!.max)
}

/**
 * Linhas a partir de uma geração (padrão: iPhone 16), pelo catálogo: ela, as mais novas e as lançadas junto
 * (Air, Duo). É a regra do Pedro: "iPhone 16 e 17 Pro Max ficam fora por enquanto, pela desvalorização em curso
 * e pelo risco de procedência"; o que vier depois entra sozinho.
 */
export function linhasDesde(linhaBase = 'iPhone 16'): string[] {
  const inicio = new Map<string, number>()
  for (const m of MODELOS_APPLE) inicio.set(m.linha, Math.min(inicio.get(m.linha) ?? m.ordem, m.ordem))
  const corte = inicio.get(linhaBase)
  if (corte === undefined) return []
  return [...inicio.entries()].filter(([, o]) => o >= corte).map(([l]) => l)
}

export function avisoLancamento(e: { hoje: string; estoque: { nome: string | null; modelo: string | null }[] }): AvisoPlataforma | null {
  const md = e.hoje.slice(5, 10)
  if (md < '08-15' || md > '09-20') return null
  const novas = linhasMaisNovas()
  const meus = e.estoque.filter((a) => {
    const m = modeloDoCatalogo(a)
    return !!m && novas.includes(m.linha)
  })
  if (!meus.length) return null
  const linhas = [...new Set(meus.map((a) => modeloDoCatalogo(a)!.linha))].join(' e ')
  return {
    chave: `lancamento:${e.hoje.slice(0, 4)}`,
    area: 'loja',
    nivel: 'atencao',
    titulo: 'Setembro: lançamento do iPhone novo',
    texto: `Depois do lançamento, os modelos mais novos costumam cair de preço. Você tem ${meus.length} aparelho${meus.length > 1 ? 's' : ''} da linha ${linhas} no estoque: vale vender antes.`,
    quando: e.hoje,
    link: '/estoque/aparelhos',
    rotuloLink: 'Abrir o estoque',
  }
}
