import { describe, expect, it } from 'vitest'
import { precoInteligente, type PrecoMercado } from './precoInteligente'

const precos: PrecoMercado[] = [
  { modelo_slug: 'iphone-13', capacidade_gb: 128, mediana_centavos: 199_000, amostras: 19, referencia_loja_centavos: null, lido_em: '2026-11-10' },
  { modelo_slug: 'iphone-14', capacidade_gb: 128, mediana_centavos: 239_900, amostras: 10, referencia_loja_centavos: 262_100, lido_em: '2026-12-20' },
]
const base = { lucroMinimoCentavos: 25_000, precos, hoje: '2026-12-24' }

describe('preço inteligente', () => {
  it('comprou bem: sugere o preço de mercado, com o lucro saudável garantido', () => {
    const r = precoInteligente({ ...base, modeloSlug: 'iphone-14', capacidadeGb: 128, condicao: 'seminovo', custoCentavos: 200_000 })
    expect(r.situacao).toBe('no_mercado')
    expect(r.precoMercado).toBe(240_000) // R$ 2.399 → R$ 2.400
    expect(r.minimo).toBe(225_000) // 2.000 + 250
    expect(r.sugerido).toBe(240_000)
    expect(r.lucroNoSugerido).toBe(40_000)
    expect(r.tetoLojaNacional).toBe(262_100)
    expect(r.leituraAntiga).toBe(false)
  })

  it('comprou caro: sugere o mínimo e mostra o lucro se vendesse no mercado', () => {
    const r = precoInteligente({ ...base, modeloSlug: 'iphone-13', capacidadeGb: 128, condicao: 'seminovo', custoCentavos: 180_000 })
    expect(r.situacao).toBe('acima_do_mercado')
    expect(r.precoMercado).toBe(200_000) // R$ 1.990 → R$ 2.000
    expect(r.minimo).toBe(205_000) // 1.800 + 250
    expect(r.sugerido).toBe(205_000)
    expect(r.lucroNoSugerido).toBe(25_000)
    expect(r.lucroNoMercado).toBe(20_000)
  })

  it('arredonda o mínimo para cima em R$ 50', () => {
    const r = precoInteligente({ ...base, modeloSlug: 'iphone-13', capacidadeGb: 128, condicao: 'seminovo', custoCentavos: 160_010 })
    expect(r.minimo).toBe(190_000) // 1.600,10 + 250 = 1.850,10 → 1.900
  })

  it('referência com mais de 14 dias: avisa que está antiga', () => {
    const r = precoInteligente({ ...base, modeloSlug: 'iphone-13', capacidadeGb: 128, condicao: 'seminovo', custoCentavos: 150_000 })
    expect(r.diasDaLeitura).toBe(44)
    expect(r.leituraAntiga).toBe(true)
  })

  it('sem o custo: mostra só o mercado', () => {
    const r = precoInteligente({ ...base, modeloSlug: 'iphone-14', capacidadeGb: 128, condicao: 'seminovo', custoCentavos: null })
    expect(r.situacao).toBe('sem_custo')
    expect(r.sugerido).toBe(240_000)
    expect(r.minimo).toBeNull()
    expect(r.lucroNoSugerido).toBeNull()
  })

  it('modelo ou capacidade sem referência: só o mínimo, sem inventar mercado', () => {
    const r = precoInteligente({ ...base, modeloSlug: 'iphone-14', capacidadeGb: 256, condicao: 'seminovo', custoCentavos: 250_000 })
    expect(r.situacao).toBe('sem_mercado')
    expect(r.precoMercado).toBeNull()
    expect(r.sugerido).toBe(275_000)
  })

  it('lacrado: a mediana de seminovo não vale, sugere só o mínimo', () => {
    const r = precoInteligente({ ...base, modeloSlug: 'iphone-14', capacidadeGb: 128, condicao: 'lacrado', custoCentavos: 300_000 })
    expect(r.situacao).toBe('lacrado')
    expect(r.mercado).toBeNull()
    expect(r.sugerido).toBe(325_000)
  })

  it('com defeito: a mediana de quem está bom não vale', () => {
    const r = precoInteligente({ ...base, modeloSlug: 'iphone-14', capacidadeGb: 128, condicao: 'defeito', custoCentavos: 150_000 })
    expect(r.situacao).toBe('com_defeito')
    expect(r.mercado).toBeNull()
    expect(r.sugerido).toBe(175_000)
  })

  it('sem custo e sem mercado: não sugere nada', () => {
    const r = precoInteligente({ ...base, modeloSlug: null, capacidadeGb: null, condicao: 'seminovo', custoCentavos: null })
    expect(r.situacao).toBe('sem_dados')
    expect(r.sugerido).toBeNull()
  })

  it('lucro mínimo zerado: o mínimo é o próprio custo arredondado', () => {
    const r = precoInteligente({ ...base, lucroMinimoCentavos: 0, modeloSlug: 'iphone-13', capacidadeGb: 128, condicao: 'seminovo', custoCentavos: 180_000 })
    expect(r.minimo).toBe(180_000)
    expect(r.situacao).toBe('no_mercado')
  })
})
