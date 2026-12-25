import { describe, expect, it } from 'vitest'
import { avisoLancamento, avisosDeMercado, linhasDesde, linhasMaisNovas, seriesDeMercado, textoVariacao, type AnuncioParaMercado } from './mercadoHistorico'

const PONTOS = [
  { modelo_slug: 'iphone-13', capacidade_gb: 128, mediana_centavos: 199_000, lido_em: '2026-12-08' },
  { modelo_slug: 'iphone-13', capacidade_gb: 128, mediana_centavos: 189_000, lido_em: '2026-12-22' },
  { modelo_slug: 'iphone-13', capacidade_gb: 128, mediana_centavos: 195_000, lido_em: '2026-12-15' },
  { modelo_slug: 'iphone-14', capacidade_gb: 128, mediana_centavos: 240_000, lido_em: '2026-12-15' },
  { modelo_slug: 'iphone-14', capacidade_gb: 128, mediana_centavos: 243_000, lido_em: '2026-12-22' },
  { modelo_slug: 'iphone-15', capacidade_gb: 128, mediana_centavos: 280_000, lido_em: '2026-12-22' },
]
const anuncio = (id: string, codigo: string, slug: string, preco: number | null, extra: Partial<AnuncioParaMercado> = {}): AnuncioParaMercado => ({
  id,
  codigo,
  modelo_slug: slug,
  capacidade_gb: 128,
  preco_centavos: preco,
  status: 'disponivel',
  condicao: 'seminovo',
  ...extra,
})

describe('histórico de mercado', () => {
  it('monta a série de cada modelo em ordem e calcula a variação da última semana', () => {
    const s = seriesDeMercado(PONTOS).get('iphone-13|128')!
    expect(s.pontos.map((p) => p.mediana)).toEqual([199_000, 195_000, 189_000])
    expect(s.atual).toBe(189_000)
    expect(s.anterior).toBe(195_000)
    expect(s.delta).toBe(-6_000)
    expect(s.nome).toBe('iPhone 13 128 GB')
    expect(textoVariacao(s)).toBe('↓ R$ 60 desde 15/12')
    expect(textoVariacao(seriesDeMercado(PONTOS).get('iphone-15|128')!)).toBeNull()
  })
})

describe('alerta de mercado', () => {
  it('avisa quando o mercado de um modelo anunciado muda 4% ou mais, com a posição de cada anúncio', () => {
    const pontos = [...PONTOS.filter((p) => p.modelo_slug !== 'iphone-13'),
      { modelo_slug: 'iphone-13', capacidade_gb: 128, mediana_centavos: 199_000, lido_em: '2026-12-15' },
      { modelo_slug: 'iphone-13', capacidade_gb: 128, mediana_centavos: 189_000, lido_em: '2026-12-22' }]
    const avisos = avisosDeMercado({
      hoje: '2026-12-25',
      series: seriesDeMercado(pontos),
      anuncios: [anuncio('v1', 'A01', 'iphone-13', 239_000), anuncio('v2', 'A02', 'iphone-13', null, { status: 'rascunho' }), anuncio('v9', 'A09', 'iphone-13', 189_000, { status: 'vendido' })],
    })
    expect(avisos).toHaveLength(1)
    expect(avisos[0]).toMatchObject({
      chave: 'mercado:iphone-13|128:2026-12-22',
      area: 'loja',
      nivel: 'atencao',
      titulo: 'Mercado do iPhone 13 128 GB caiu R$ 100',
      texto: 'R$ 1.990 → R$ 1.890 na Tabela Semanal de 22/12. A01 a R$ 2.390: R$ 500 acima do mercado · A02 ainda sem preço.',
      link: '/estoque/vitrine',
    })
  })

  it('mudança pequena (menos de R$ 100 e de 4%) não avisa', () => {
    const avisos = avisosDeMercado({ hoje: '2026-12-25', series: seriesDeMercado(PONTOS), anuncios: [anuncio('v1', 'A01', 'iphone-13', 239_000), anuncio('v4', 'A04', 'iphone-14', 250_000)] })
    expect(avisos).toEqual([]) // 13 caiu R$ 60 (3%), 14 subiu R$ 30
  })

  it('sem anúncio seu do modelo, não avisa', () => {
    const pontos = [{ modelo_slug: 'iphone-14', capacidade_gb: 128, mediana_centavos: 240_000, lido_em: '2026-12-15' }, { modelo_slug: 'iphone-14', capacidade_gb: 128, mediana_centavos: 260_000, lido_em: '2026-12-22' }]
    expect(avisosDeMercado({ hoje: '2026-12-25', series: seriesDeMercado(pontos), anuncios: [anuncio('v1', 'A01', 'iphone-13', 239_000)] })).toEqual([])
  })

  it('alta avisa como informação, com o link do anúncio quando é um só', () => {
    const pontos = [{ modelo_slug: 'iphone-14', capacidade_gb: 128, mediana_centavos: 240_000, lido_em: '2026-12-15' }, { modelo_slug: 'iphone-14', capacidade_gb: 128, mediana_centavos: 260_000, lido_em: '2026-12-22' }]
    const [a] = avisosDeMercado({ hoje: '2026-12-25', series: seriesDeMercado(pontos), anuncios: [anuncio('v4', 'A04', 'iphone-14', 259_000)] })
    expect(a).toMatchObject({ nivel: 'info', titulo: 'Mercado do iPhone 14 128 GB subiu R$ 200', link: '/estoque/vitrine/v4', rotuloLink: 'Abrir A04' })
    expect(a!.texto).toContain('A04 a R$ 2.590: no preço do mercado')
  })

  it('leitura velha (mais de 14 dias) não avisa', () => {
    const pontos = [{ modelo_slug: 'iphone-13', capacidade_gb: 128, mediana_centavos: 199_000, lido_em: '2026-11-01' }, { modelo_slug: 'iphone-13', capacidade_gb: 128, mediana_centavos: 150_000, lido_em: '2026-11-08' }]
    expect(avisosDeMercado({ hoje: '2026-12-25', series: seriesDeMercado(pontos), anuncios: [anuncio('v1', 'A01', 'iphone-13', 239_000)] })).toEqual([])
  })
})

describe('aviso de lançamento', () => {
  it('as linhas mais novas do catálogo: as 2 últimas gerações e as lançadas junto', () => {
    expect(linhasMaisNovas()).toEqual(['iPhone Duo', 'iPhone 18', 'iPhone 17', 'iPhone Air'])
  })

  it('do iPhone 16 em diante (regra de compra do Pedro), com as linhas lançadas junto', () => {
    expect(linhasDesde('iPhone 16').sort()).toEqual(['iPhone 16', 'iPhone 17', 'iPhone 18', 'iPhone Air', 'iPhone Duo'])
    expect(linhasDesde('iPhone 99')).toEqual([])
  })

  it('de 15/08 a 20/09, avisa se houver aparelho das linhas mais novas no estoque', () => {
    const estoque = [{ nome: 'IPHONE 18 PRO', modelo: 'iPhone 18 Pro' }, { nome: 'IPHONE 17 PRO MAX', modelo: 'iPhone 17 Pro Max' }, { nome: 'IPHONE 16 128GB', modelo: 'iPhone 16' }, { nome: 'IPHONE 13', modelo: 'iPhone 13' }]
    const a = avisoLancamento({ hoje: '2027-09-01', estoque })!
    expect(a).toMatchObject({ chave: 'lancamento:2027', nivel: 'atencao', titulo: 'Setembro: lançamento do iPhone novo' })
    expect(a.texto).toBe('Depois do lançamento, os modelos mais novos costumam cair de preço. Você tem 2 aparelhos da linha iPhone 18 e iPhone 17 no estoque: vale vender antes.')
    expect(avisoLancamento({ hoje: '2027-07-30', estoque })).toBeNull()
    expect(avisoLancamento({ hoje: '2027-09-25', estoque })).toBeNull()
    expect(avisoLancamento({ hoje: '2027-09-01', estoque: [{ nome: 'IPHONE 13', modelo: 'iPhone 13' }, { nome: 'IPHONE 16', modelo: 'iPhone 16' }] })).toBeNull()
  })
})
