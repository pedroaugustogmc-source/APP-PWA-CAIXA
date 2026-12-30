import { describe, expect, it } from 'vitest'
import { custoDeSegurar, diasParaVenderPorModelo, fichasDosVendedores, idadeDoEstoque, inventario, notaDeLiquidez, precoContraMercado, TAXA_CAPITAL_PADRAO } from './saudeEstoque'
import type { Aparelho, Fornecedor, VendaCompleta } from '../types/domain'

const ap = (id: string, nome: string, custo: number, data_compra: string, extra: Partial<Aparelho> = {}) =>
  ({ id, nome, modelo: nome, custo_compra: custo, custos_extras: [], data_compra, status: 'em_estoque', condicao: 'seminovo', bateria_saude: 88, imei: null, imei2: null, fornecedor_id: null, ...extra }) as unknown as Aparelho
const HOJE = '2026-12-25'

describe('saúde do estoque', () => {
  const estoque = [
    ap('a', 'iPhone 13', 2000, '2026-12-20'), // 5 dias
    ap('b', 'iPhone 14', 2500, '2026-12-01'), // 24 dias
    ap('c', 'iPhone 12', 1500, '2026-11-10'), // 45 dias
    ap('d', 'iPhone 11', 1000, '2026-09-01'), // 115 dias
    ap('e', 'iPhone 15', 0, '2026-09-01'), // consignado: fica de fora
    ap('f', 'iPhone 13', 1900, '2026-12-01', { status: 'vendido' }),
  ]

  it('idade do estoque em faixas com o dinheiro parado em cada uma', () => {
    const r = idadeDoEstoque(estoque, HOJE)
    expect(r.faixas.map((f) => [f.id, f.qtd, f.capital])).toEqual([
      ['novo', 1, 2000],
      ['atencao', 1, 2500],
      ['parado', 1, 1500],
      ['encalhado', 1, 1000],
    ])
    expect(r.total).toBe(4)
    expect(r.capital).toBe(7000)
    expect(r.faixas[3]!.acao).toMatch(/pelo custo ou na troca/)
  })

  it('custo de segurar: rendimento do capital desde a compra, desvalorização e parte do capital', () => {
    const r = custoDeSegurar(estoque, { hoje: HOJE, taxaAnual: 13.65, depreciacoes: [{ modelo: 'iPhone 11', condicao: 'seminovo', valor_base: 1200, depreciacao_mensal_pct: 0.03 }] })
    const d = r.itens.find((i) => i.id === 'd')!
    // 1000 × ((1,1365)^(115/365) − 1) ≈ 41,14 · desvalorização 1200 × 3% / 30 × 115 = 138
    expect(d.rendimentoPerdido).toBeCloseTo(41.14, 1)
    expect(d.desvalorizacao).toBe(138)
    expect(d.fatiaDoCapital).toBeCloseTo(1000 / 7000, 5)
    expect(d.porDia).toBeCloseTo(1000 * (1.1365 ** (1 / 365) - 1) + 1.2, 2)
    expect(r.itens[0]!.id).toBe('d') // o mais caro de segurar primeiro
    expect(r.itens.find((i) => i.id === 'a')!.desvalorizacao).toBeNull()
    expect(r.itens).toHaveLength(4)
    expect(custoDeSegurar(estoque, { hoje: HOJE }).taxaAnual).toBeCloseTo(TAXA_CAPITAL_PADRAO, 5)
  })

  it('nota de liquidez com os motivos à mostra', () => {
    const vendas = [{ status: 'concluida', data_venda: '2026-12-10', itens: [{ aparelho_id: 'x', aparelho: { modelo: 'iPhone 13', nome: 'IPHONE 13', data_compra: '2026-12-02' } }] }] as unknown as VendaCompleta[]
    const porModelo = diasParaVenderPorModelo(vendas)
    expect(porModelo.get('iphone 13')).toBe(8)
    const boa = notaDeLiquidez(ap('a', 'iPhone 13', 2000, '2026-12-20', { bateria_saude: 92 }), { hoje: HOJE, precoAnuncio: 2350, medianaMercado: 2500, diasPorModelo: porModelo })
    expect(boa.nota).toBe(93)
    expect(boa.rotulo).toBe('Vende rápido')
    expect(boa.motivos).toContain('Esse modelo vende em 8 dias na sua loja')
    const ruim = notaDeLiquidez(ap('d', 'iPhone 11', 1000, '2026-09-01', { bateria_saude: 76 }), { hoje: HOJE, precoAnuncio: 1500, medianaMercado: 1200 })
    expect(ruim.nota).toBe(0)
    expect(ruim.rotulo).toBe('Lento')
    expect(ruim.motivos).toContain('Preço 25% acima do mercado')
    expect(notaDeLiquidez(ap('z', 'iPhone 14', 3000, '2026-12-24', { condicao: 'novo' }), { hoje: HOJE }).motivos).toContain('Sem preço de mercado para comparar')
  })

  it('ficha de quem vendeu, com nota de confiança', () => {
    const fornecedores = [{ id: 'f1', nome: 'Carlos', contato: '99 98888-0000' }] as Fornecedor[]
    const aparelhos = [
      ap('1', 'IPHONE 13', 2000, '2026-10-01', { fornecedor_id: 'f1', status: 'vendido' }),
      ap('2', 'IPHONE 13', 2100, '2026-11-01', { fornecedor_id: 'f1', status: 'vendido' }),
      ap('3', 'IPHONE 14', 2500, '2026-12-01', { fornecedor_id: 'f1' }),
      ap('4', 'IPHONE 12', 1500, '2026-12-05', { status: 'devolvido' }),
    ]
    const conferencias = [
      { aparelho_id: '1', vendedor: null, itens: { face_id: true, anatel: true, tela: true, recibo: true }, concluida_em: '2026-10-01', fotosRecibo: 1 },
      { aparelho_id: '2', vendedor: null, itens: { face_id: true, anatel: true, tela: true }, concluida_em: '2026-11-01', fotosRecibo: 0 },
      { aparelho_id: '3', vendedor: null, itens: { face_id: true, anatel: true, tela: true }, concluida_em: '2026-12-01', fotosRecibo: 0 },
      { aparelho_id: '4', vendedor: '  joão   da silva ', itens: { face_id: true }, concluida_em: null, fotosRecibo: 0 },
    ]
    const vendas = [
      { status: 'concluida', data_venda: '2026-10-11', itens: [{ aparelho_id: '1', preco_unitario: 2500, custo_unitario_snapshot: 2000, quantidade: 1, aparelho: { data_compra: '2026-10-01' } }] },
      { status: 'concluida', data_venda: '2026-11-21', itens: [{ aparelho_id: '2', preco_unitario: 2600, custo_unitario_snapshot: 2100, quantidade: 1, aparelho: { data_compra: '2026-11-01' } }] },
    ] as unknown as VendaCompleta[]
    const f = fichasDosVendedores({ aparelhos, fornecedores, conferencias, vendas })
    expect(f.map((x) => [x.nome, x.compras, x.nota, x.rotulo])).toEqual([
      ['Carlos', 3, 87, 'Confiável'],
      ['joão   da silva', 1, 25, 'Evite'],
    ])
    expect(f[0]!.lucroMedio).toBe(500)
    expect(f[0]!.diasMedios).toBe(15)
    expect(f[0]!.contato).toBe('99 98888-0000')
    expect(f[1]!.motivos.join(' | ')).toMatch(/voltou, quebrou ou foi baixado/)
  })

  it('consignado: preço do dono contra o mercado', () => {
    expect(precoContraMercado(2400, 2500)!.situacao).toBe('abaixo')
    expect(precoContraMercado(2550, 2500)!.texto).toBe('No mercado da cidade (R$ 2.500).')
    expect(precoContraMercado(2700, 2500)!.texto).toBe('R$ 200 acima do mercado (R$ 2.500): pode demorar.')
    expect(precoContraMercado(3000, 2500)!.texto).toBe('R$ 500 acima do mercado (R$ 2.500, 20% a mais): converse com o dono antes de aceitar.')
    expect(precoContraMercado(2500, null)).toBeNull()
  })

  it('inventário: o que conferiu, o que falta e o que sobra', () => {
    const lista = [
      ap('a', 'IPHONE 13', 2000, '2026-12-01', { imei: '356938035643809' }),
      ap('b', 'IPHONE 14', 2500, '2026-12-01', { imei: '356938035643817', imei2: '356938035643825' }),
      ap('c', 'IPHONE 12', 1500, '2026-12-01', { imei: '352099001761481' }),
      ap('v', 'IPHONE 11', 1000, '2026-11-01', { imei: '490154203237518', status: 'vendido' }),
    ]
    const r = inventario(lista, ['35693803564380 9', '356938035643825', '356938035643817', '490154203237518', '012345678901234', '123'])
    expect(r.conferidos.map((x) => x.id)).toEqual(['a', 'b'])
    expect(r.faltando.map((x) => x.id)).toEqual(['c'])
    expect(r.sobrando).toEqual([
      { imei: '490154203237518', nome: 'IPHONE 11', motivo: 'Está como vendido no sistema' },
      { imei: '012345678901234', motivo: 'Não está cadastrado no estoque' },
    ])
  })
})
