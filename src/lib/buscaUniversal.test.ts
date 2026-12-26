import { describe, expect, it } from 'vitest'
import { buscar, cpfMascarado, interpretar, lerValor, montarItens, normalizar, type DadosBusca } from './buscaUniversal'

const dados: DadosBusca = {
  aparelhos: [
    { id: 'a1', nome: 'IPHONE 14 PRETO', modelo: 'iPhone 14', cor: 'Preto', capacidade_gb: 128, imei: '356938035643817', imei2: '356938035643825', identificador: null, status: 'em_estoque', condicao: 'seminovo', custo_compra: 1770, custos_extras: [{ label: 'película', valor: 30 }], preco_sugerido: 2399, data_compra: '2026-12-01' },
    { id: 'a2', nome: 'IPHONE 13 AZUL', modelo: 'iPhone 13', cor: 'Azul', capacidade_gb: 128, imei: '351111111111111', imei2: null, identificador: null, status: 'vendido', condicao: 'seminovo', custo_compra: '1590.00', custos_extras: [], preco_sugerido: null, data_compra: '2026-11-20' },
    { id: 'a3', nome: 'IPHONE 15 PRO MAX', modelo: 'iPhone 15 Pro Max', cor: 'Titânio natural', capacidade_gb: 1024, imei: null, imei2: null, identificador: null, status: 'em_estoque', condicao: 'novo', custo_compra: 7000, custos_extras: null, preco_sugerido: null, data_compra: '2026-12-10' },
  ],
  vitrine: [{ id: 'v1', aparelho_id: 'a1', codigo: 'A05', status: 'disponivel', preco_centavos: 239000 }],
  vendas: [
    { id: 's1', cliente_nome: 'João Araújo', cliente_contato: '(99) 98123-4567', data_venda: '2026-12-20', status: 'concluida', itens: [{ preco_unitario: '2100.00', quantidade: 1, aparelho: { nome: 'IPHONE 13 AZUL', imei: '351111111111111', imei2: null }, acessorio: null }, { preco_unitario: 50, quantidade: 2, aparelho: null, acessorio: { nome: 'Capinha' } }] },
    { id: 's2', cliente_nome: null, cliente_contato: null, data_venda: '2026-12-21', status: 'cancelada', itens: [] },
  ],
  clientes: [{ id: 'c1', nome: 'Maria Conceição', contato: '99 99111-2222', cpf: '123.456.789-09', email: 'maria@x.com' }],
  pagar: [{ id: 'p1', descricao: 'Aluguel da sala', valor: '800.00', data_vencimento: '2026-12-05', status: 'pendente', categoria: 'Fixas' }],
  receber: [{ id: 'r1', descricao: 'Parcela iPhone', valor: 400, data_vencimento: '2026-12-10', status: 'quitada', cliente_nome: 'Carlos Souza', cliente_contato: '99 98888-7777' }],
}
const itens = montarItens(dados)
const ids = (q: string) => buscar(itens, q).flatMap((g) => g.resultados.map((r) => r.item.id))

describe('normalizar e ler valores', () => {
  it('tira acento, caixa e espaço sobrando', () => {
    expect(normalizar('  Conceição   ARAÚJO ')).toBe('conceicao araujo')
  })
  it('lê valores do jeito brasileiro', () => {
    expect(lerValor('2100')).toBe(2100)
    expect(lerValor('2.100')).toBe(2100)
    expect(lerValor('R$ 2.100,50')).toBe(2100.5)
    expect(lerValor('2100,5')).toBe(2100.5)
    expect(lerValor('12.345.678')).toBe(12345678)
    expect(lerValor('0')).toBeNull()
    expect(lerValor('abc')).toBeNull()
    expect(lerValor('2.1.0')).toBeNull()
  })
  it('entende IMEI, código e valor', () => {
    expect(interpretar('A05')).toMatchObject({ codigo: 'a05' })
    expect(interpretar('3569 3803 5643 817')).toMatchObject({ digitos: '356938035643817' })
    expect(interpretar('817').digitos).toBeNull()
    expect(interpretar('R$ 800').valor).toBe(800)
  })
})

describe('busca', () => {
  it('acha pelo IMEI inteiro, com ou sem espaço', () => {
    expect(ids('356938035643817')[0]).toBe('a1')
    expect(ids('35 693803 564381 7')[0]).toBe('a1')
  })
  it('acha pelo final do IMEI (4 dígitos) e diz o motivo', () => {
    const g = buscar(itens, '3817')
    expect(g[0]!.tipo).toBe('aparelho')
    expect(g[0]!.resultados[0]!.item.id).toBe('a1')
    expect(g[0]!.resultados[0]!.motivo).toBe('termina em 3817')
  })
  it('acha pelo IMEI 2', () => {
    expect(ids('3825')).toContain('a1')
  })
  it('acha pelo código da Loja, sem diferença de maiúscula', () => {
    expect(ids('a05')[0]).toBe('a1')
    expect(ids('A05')[0]).toBe('a1')
  })
  it('acha pelo modelo e pela cor, em qualquer ordem e sem acento', () => {
    expect(ids('14 preto')).toEqual(['a1'])
    expect(ids('preto 14')).toEqual(['a1'])
    expect(ids('titanio')).toEqual(['a3'])
    expect(ids('1 tb')).toEqual(['a3'])
  })
  it('acha pelo valor: custo total, preço sugerido, preço da Loja, total da venda e conta', () => {
    expect(ids('1.800')).toContain('a1') // 1.770 + 30 de película
    expect(ids('2399')).toContain('a1')
    expect(ids('2.390')).toContain('a1')
    expect(ids('2.200')).toContain('s1') // 2.100 + 2 capinhas de 50
    expect(ids('800')).toContain('p1')
    expect(ids('R$ 400,00')).toContain('r1')
  })
  it('acha a venda pelo cliente, pelo telefone e pelo IMEI do aparelho vendido', () => {
    expect(ids('joao')).toContain('s1')
    expect(ids('98123-4567')).toContain('s1')
    expect(ids('1111')).toEqual(expect.arrayContaining(['a2', 's1']))
  })
  it('acha cliente pelo CPF sem mostrar o CPF inteiro', () => {
    const g = buscar(itens, '123.456.789-09')
    const r = g.find((x) => x.tipo === 'cliente')!.resultados[0]!
    expect(r.item.id).toBe('c1')
    expect(r.item.detalhe).not.toContain('123.456.789-09')
    expect(cpfMascarado('12345678909')).toBe('CPF ···.456.789-··')
  })
  it('venda cancelada aparece marcada', () => {
    expect(ids('cancelada')).toEqual(['s2'])
    expect(itens.find((i) => i.id === 's2')!.titulo).toBe('Venda sem nome de cliente')
  })
  it('conta paga aparece como Paga e leva para a tela certa', () => {
    const r = itens.find((i) => i.id === 'r1')!
    expect(r.detalhe).toContain('Paga')
    expect(r.destino).toEqual({ para: '/financeiro/receber', estado: { editar: 'r1' } })
  })
  it('aparelho na Loja tem atalho para a ficha da Loja e mostra o final do IMEI', () => {
    const a = itens.find((i) => i.id === 'a1')!
    expect(a.destino).toEqual({ para: '/estoque/aparelhos', estado: { editar: 'a1' } })
    expect(a.destinoLoja).toEqual({ para: '/estoque/vitrine/v1' })
    expect(a.detalhe).toBe('A05 · IMEI ···3817 · Seminovo · Em estoque · à venda na Loja')
    expect(a.valor).toBe(1800)
  })
  it('título que começa com a busca fica acima', () => {
    const g = buscar(itens, 'iphone 13')
    expect(g[0]!.resultados[0]!.item.id).toBe('a2')
  })
  it('busca vazia não mostra nada e palavra que não existe também não', () => {
    expect(buscar(itens, '   ')).toEqual([])
    expect(buscar(itens, 'xyzw')).toEqual([])
  })
  it('limita por grupo, mas conta o total', () => {
    const muitos = montarItens({ ...dados, aparelhos: Array.from({ length: 12 }, (_, i) => ({ ...dados.aparelhos[0]!, id: `x${i}`, imei: null, imei2: null })), vitrine: [] })
    const g = buscar(muitos, 'preto')
    expect(g[0]!.total).toBe(12)
    expect(g[0]!.resultados).toHaveLength(5)
  })
})

describe('telas e ferramentas na busca', () => {
  it('acha a tela pelo nome ou pelo que ela faz, e leva ao endereço certo', async () => {
    const { itensDeTelas, buscar: b } = await import('./buscaUniversal')
    const telas = itensDeTelas(true)
    const primeira = (q: string) => b(telas, q).find((g) => g.tipo === 'tela')?.resultados[0]?.item
    // Conferir Pix saiu da plataforma (pedido do Pedro, 25/12/2026).
    expect(b(telas, 'golpe pix').find((g) => g.tipo === 'tela')?.resultados.some((r) => /Pix/.test(r.item.titulo)) ?? false).toBe(false)
    expect(primeira('previsão')).toMatchObject({ titulo: 'Previsão de caixa', destino: { para: '/financeiro/resumo#previsao' } })
    expect(primeira('prev')).toMatchObject({ titulo: 'Previsão de caixa' })
    expect(primeira('o que comprar')).toMatchObject({ destino: { para: '/financeiro/investimentos' } })
    expect(primeira('investimentos')).toMatchObject({ destino: { para: '/financeiro/investimentos' } })
    expect(primeira('consignação')).toMatchObject({ titulo: 'Consignados' })
    expect(primeira('quanto posso gastar')).toMatchObject({ titulo: 'Previsão de caixa' })
    expect(primeira('tabela semanal')).toMatchObject({ destino: { para: '/estoque/vitrine/ajustes#precos-mercado' } })
  })

  it('as telas do dono não aparecem para o vendedor', async () => {
    const { itensDeTelas, buscar: b } = await import('./buscaUniversal')
    const vendedor = itensDeTelas(false)
    for (const q of ['previsão', 'o que comprar', 'investimentos', 'consignação', 'contas a pagar', 'membros']) expect(b(vendedor, q)).toEqual([])
    expect(b(vendedor, 'conferir pix')).toEqual([])
  })

  it('nome de cliente não puxa tela por pedaço de palavra, e as telas ficam por último', async () => {
    const { itensDeTelas, buscar: b, GRUPOS } = await import('./buscaUniversal')
    const telas = itensDeTelas(true)
    expect(b(telas, 'ana')).toEqual(b(telas, 'ana').filter((g) => g.tipo === 'tela'))
    expect(b(telas, 'natel')).toEqual([]) // "anatel" só acha pelo começo
    expect(GRUPOS[GRUPOS.length - 1]!.tipo).toBe('tela')
    expect(b(telas, '3817')).toEqual([])
  })
})
