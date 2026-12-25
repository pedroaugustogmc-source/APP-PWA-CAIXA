import { describe, expect, it } from 'vitest'
import { mediana, oQueComprar, type AparelhoParaCompra, type EntradaComprar, type VendaParaCompra } from './oQueComprar'

const HOJE = '2026-12-25'
let n = 0
const ap = (modelo: string, cap: number, custo: number, dataCompra: string, extra: Partial<AparelhoParaCompra> = {}): AparelhoParaCompra => ({
  id: `a${++n}`,
  nome: modelo.toUpperCase(),
  modelo,
  capacidade_gb: cap,
  condicao: 'seminovo',
  status: 'vendido',
  data_compra: dataCompra,
  custo_compra: custo,
  custos_extras: [{ valor: 30 }],
  ...extra,
})
const venda = (a: AparelhoParaCompra, preco: number, data: string, status = 'concluida'): VendaParaCompra => ({
  data_venda: data,
  status,
  itens: [{ aparelho_id: a.id!, preco_unitario: preco, aparelho: a }],
})

function cenario(): EntradaComprar {
  n = 0
  const v13 = [ap('iPhone 13', 128, 1800, '2026-11-01'), ap('iPhone 13', 128, 1800, '2026-11-10'), ap('iPhone 13', 128, 1800, '2026-11-20')]
  const v14 = ap('iPhone 14', 128, 2350, '2026-10-20')
  const lacrado = ap('iPhone 15', 128, 4000, '2026-12-01', { condicao: 'novo' })
  const consignado = ap('iPhone 13', 128, 0, '2026-12-01', { custos_extras: [] })
  const cancelada = ap('iPhone 13', 128, 1800, '2026-12-01')
  return {
    hoje: HOJE,
    vendas: [
      venda(v13[0]!, 2300, '2026-11-09'),
      venda(v13[1]!, 2350, '2026-11-20'),
      venda(v13[2]!, 2400, '2026-12-02'),
      venda(v14, 2800, '2026-11-29'),
      venda(lacrado, 4600, '2026-12-03'),
      venda(consignado, 1950, '2026-12-05'),
      venda(cancelada, 100, '2026-12-06', 'cancelada'),
    ],
    aparelhos: [...v13, v14, lacrado, consignado, cancelada, ap('iPhone 14', 128, 2400, '2026-12-20', { status: 'em_estoque' })],
    precos: [
      { modelo_slug: 'iphone-14', capacidade_gb: 128, mediana_centavos: 279900, amostras: 10, referencia_loja_centavos: null, lido_em: '2026-12-20' },
      { modelo_slug: 'iphone-17-pro', capacidade_gb: 256, mediana_centavos: 520000, amostras: 9, referencia_loja_centavos: null, lido_em: '2026-12-20' },
      { modelo_slug: 'iphone-12', capacidade_gb: 64, mediana_centavos: 120000, amostras: 3, referencia_loja_centavos: null, lido_em: '2026-11-01' },
    ],
    lucroMinimo: 250,
    caixa: 10000,
  }
}

describe('o que comprar agora', () => {
  it('mediana', () => {
    expect(mediana([3, 1, 2])).toBe(2)
    expect(mediana([1, 2, 3, 4])).toBe(2.5)
    expect(mediana([])).toBeNull()
  })

  it('coloca em primeiro o modelo que dá mais retorno sobre o capital com risco baixo', () => {
    const r = oQueComprar(cenario())
    const p = r.comprar[0]!
    expect(p.modelo.nome).toBe('iPhone 13')
    expect(p.capacidadeGb).toBe(128)
    expect(p.venda).toBe(2350) // mediana das suas 3 vendas
    expect(p.fonteVenda).toBe('suas vendas')
    expect(p.compra).toBe(1830) // mediana do que você pagou (custo + película)
    expect(p.fonteCompra).toBe('suas compras')
    expect(p.lucro).toBe(449.5) // 2350 - 3% - 1830
    expect(p.dias).toBe(10)
    expect(p.fonteDias).toBe('este modelo')
    expect(p.retornoMes).toBeCloseTo((449.5 / 1830) * 3, 6)
    expect(p.nivel).toBe('baixo')
    expect(p.teto).toBe(1950) // piso50(2279,5 - 30 - 250)
  })

  it('não conta lacrado, consignado nem venda cancelada', () => {
    const r = oQueComprar(cenario())
    const p = r.comprar.find((s) => s.modelo.nome === 'iPhone 13')!
    expect(p.vendasSuas).toBe(3)
    expect([...r.comprar, ...r.evitar.map((e) => e.s)].some((s) => s.modelo.nome === 'iPhone 15')).toBe(false)
  })

  it('com 1 venda sua, usa os anúncios e avisa; desconta quem já está no estoque', () => {
    const r = oQueComprar(cenario())
    const s = r.comprar.find((x) => x.modelo.nome === 'iPhone 14')!
    expect(s.fonteVenda).toBe('anúncios de Imperatriz')
    expect(s.venda).toBe(2800)
    expect(s.fonteDias).toBe('todas as suas vendas')
    expect(s.motivos).toContain('só 1 venda sua deste modelo')
    expect(s.motivos).toContain('você já tem 1 igual no estoque')
    expect(s.noEstoque).toBe(1)
  })

  it('tira da lista o que passa de 30% do caixa e explica', () => {
    const r = oQueComprar(cenario())
    const e = r.evitar.find((x) => x.s.modelo.nome === 'iPhone 17 Pro')!
    expect(e.motivo).toMatch(/passa de 30% do seu caixa \(48%\)/)
    expect(e.s.motivos).toContain('modelo recente: desvaloriza mais rápido e tem mais risco de procedência')
    expect(r.comprar.some((s) => s.modelo.nome === 'iPhone 17 Pro')).toBe(false)
  })

  it('soma os riscos de quem não tem dado seu e tem tabela velha com poucos anúncios', () => {
    const s = oQueComprar(cenario()).comprar.find((x) => x.modelo.nome === 'iPhone 12')
    const todos = s ?? oQueComprar(cenario()).evitar.find((x) => x.s.modelo.nome === 'iPhone 12')!.s
    expect(todos.fonteCompra).toBe('pagando o teto')
    expect(todos.motivos).toEqual([
      'você ainda não comprou nem vendeu este: a conta usa só os anúncios',
      'poucos anúncios na Tabela Semanal',
      'Tabela Semanal com mais de 14 dias: confira 2 ou 3 anúncios',
    ])
    expect(todos.nivel).toBe('alto')
  })

  it('sem caixa informado, não aplica a regra dos 30% e avisa', () => {
    const r = oQueComprar({ ...cenario(), caixa: null })
    expect(r.semCaixa).toBe(true)
    expect(r.comprar.every((s) => s.pctCaixa === null && !s.foraDoCaixa)).toBe(true)
    // O iPhone 17 Pro sai pelo risco alto (sem dado seu + modelo recente), não pelo caixa
    expect(r.evitar.find((x) => x.s.modelo.nome === 'iPhone 17 Pro')?.motivo).toBe('risco alto: você ainda não comprou nem vendeu este: a conta usa só os anúncios')
  })

  it('risco alto nunca entra em "Comprar primeiro"; a ordem usa o retorno descontado o risco', () => {
    const r = oQueComprar(cenario())
    expect(r.comprar.every((s) => s.nivel !== 'alto')).toBe(true)
    expect(r.evitar.find((x) => x.s.modelo.nome === 'iPhone 12')?.motivo).toMatch(/^risco alto: /)
    const aj = r.comprar.map((s) => s.retornoAjustado)
    expect([...aj].sort((x, y) => y - x)).toEqual(aj)
    expect(r.comprar.map((s) => s.modelo.nome)).toEqual(['iPhone 13', 'iPhone 14'])
  })

  it('lucro negativo vai para "evitar"', () => {
    const e = cenario()
    e.precos = [{ modelo_slug: 'iphone-11', capacidade_gb: 64, mediana_centavos: 50000, amostras: 20, referencia_loja_centavos: null, lido_em: '2026-12-20' }]
    e.aparelhos.push(ap('iPhone 11', 64, 900, '2026-12-10', { status: 'em_estoque' }))
    const r = oQueComprar(e)
    expect(r.evitar.find((x) => x.s.modelo.nome === 'iPhone 11')?.motivo).toBe('pela conta, dá prejuízo')
  })

  it('sem venda nem anúncio, não inventa nada', () => {
    const r = oQueComprar({ hoje: HOJE, vendas: [], aparelhos: [], precos: [], lucroMinimo: 250, caixa: 5000 })
    expect(r.comprar).toEqual([])
    expect(r.evitar).toEqual([])
  })
})
