import { describe, expect, it } from 'vitest'
import {
  checklistCompleto,
  clienteConhecido,
  descontoDaVenda,
  desempenho,
  faltasDoChecklist,
  limiteAnualMei,
  linhaDoModelo,
  situacaoMei,
  textoClienteConhecido,
  textoDesconto,
  travasDaVenda,
  vendaCasada,
} from './vendaExtras'

describe('checklist de entrega', () => {
  it('só completa com os 4 itens ou venda antiga', () => {
    expect(checklistCompleto({ face_id: true, icloud: true, acessorios: true })).toBe(false)
    expect(faltasDoChecklist({ face_id: true, icloud: true, acessorios: true })).toEqual(['Recibo ou nota entregue ao cliente'])
    expect(checklistCompleto({ face_id: true, icloud: true, acessorios: true, nota: true })).toBe(true)
    expect(checklistCompleto({ venda_antiga: true })).toBe(true)
  })
})

describe('desconto dado', () => {
  it('mostra quanto tirou do lucro', () => {
    const d = descontoDaVenda([
      { nome: 'IPHONE 13', quantidade: 1, precoTabela: 2500, precoVendido: 2400, custo: 2000 },
      { nome: 'CAPA', quantidade: 2, precoTabela: 50, precoVendido: 50, custo: 15 },
    ])
    expect(d.total).toBe(100)
    expect(d.itens).toHaveLength(1)
    expect(textoDesconto(d.itens[0]!)).toBe('Desconto de R$ 100,00: tirou R$ 100,00 do lucro (20% do lucro). Lucro R$ 500,00 → R$ 400,00.')
  })
  it('avisa quando o desconto virou prejuízo', () => {
    const d = descontoDaVenda([{ nome: 'X', quantidade: 1, precoTabela: 2100, precoVendido: 1900, custo: 2000 }])
    expect(textoDesconto(d.itens[0]!)).toMatch(/e virou prejuízo\. Lucro R\$ 100,00 → -R\$ 100,00\.$/)
  })
  it('sem preço anunciado ou vendido acima não há desconto', () => {
    expect(descontoDaVenda([{ nome: 'X', quantidade: 1, precoTabela: null, precoVendido: 100, custo: 50 }]).total).toBe(0)
    expect(descontoDaVenda([{ nome: 'X', quantidade: 1, precoTabela: 100, precoVendido: 120, custo: 50 }]).total).toBe(0)
  })
})

describe('venda casada', () => {
  const ac = (id: string, nome: string, custo: number, preco: number, qtd = 3) => ({ id, nome, custo_unitario: custo, preco_venda: preco, quantidade_estoque: qtd })
  it('pega capa e carregador em estoque, sem película, o que dá mais lucro', () => {
    const v = vendaCasada([ac('1', 'Película 3D iPhone 13', 5, 40), ac('2', 'Capa transparente', 12, 50), ac('3', 'Capa couro', 30, 60), ac('4', 'Fonte 20W USB-C', 35, 90), ac('5', 'Carregador sem estoque', 10, 200, 0)])
    expect(v.capa?.id).toBe('2')
    expect(v.carregador?.id).toBe('4')
    expect([v.custo, v.preco, v.lucro]).toEqual([47, 140, 93])
    expect(v.falta).toEqual([])
  })
  it('diz o que falta cadastrar', () => {
    expect(vendaCasada([ac('1', 'Película', 5, 40)]).falta).toEqual(['capa', 'carregador'])
  })
})

describe('cliente reconhecido pelo telefone', () => {
  const vendas = [
    { id: 'a', data_venda: '2026-10-02', cliente_nome: 'Ana Paula', cliente_contato: '(99) 98123-4567', total: 2300, itens: ['IPHONE 12'] },
    { id: 'b', data_venda: '2026-12-01', cliente_nome: 'Ana Paula Souza', cliente_contato: '5599981234567', total: 120, itens: ['Capa'] },
    { id: 'c', data_venda: '2026-12-02', cliente_nome: 'Outro', cliente_contato: '99911112222', total: 900, itens: [] },
  ]
  it('acha as compras pelo final do telefone', () => {
    const c = clienteConhecido('99 9 8123 4567', vendas)!
    expect(c).toMatchObject({ nome: 'Ana Paula Souza', compras: 2, total: 2420, ultima: '2026-12-01' })
    expect(textoClienteConhecido(c)).toBe('Ana Paula Souza já comprou com você: 2 compras, a última em 01/12/2026 (Capa). Total R$ 2.420,00.')
  })
  it('telefone curto ou desconhecido não acha ninguém', () => {
    expect(clienteConhecido('1234', vendas)).toBeNull()
    expect(clienteConhecido('(99) 90000-0000', vendas)).toBeNull()
  })
  it('acha no cadastro de clientes mesmo sem compra', () => {
    expect(textoClienteConhecido(clienteConhecido('99 90000-0000', [], [{ nome: 'Rita', contato: '99900000000' }])!)).toMatch(/^Rita já está nos seus clientes/)
  })
})

describe('travas contra erro de digitação', () => {
  const hoje = '2026-12-25'
  const item = (o: Partial<Parameters<typeof travasDaVenda>[0]['itens'][number]>) => ({ nome: 'IPHONE 13', quantidade: 1, precoTabela: 2500, precoVendido: 2400, custo: 2000, aparelho: true, ...o })
  it('data no futuro bloqueia', () => {
    expect(travasDaVenda({ itens: [item({})], dataVenda: '2026-12-26', hoje })).toEqual([{ id: 'data-futura', tipo: 'bloqueia', texto: 'A data da venda (26/12/2026) está no futuro. Confira a data.' }])
  })
  it('abaixo do custo pede confirmação com o prejuízo', () => {
    expect(travasDaVenda({ itens: [item({ precoVendido: 1800 })], dataVenda: hoje, hoje })[0]?.texto).toBe('IPHONE 13 por R$ 1.800,00: abaixo do custo de R$ 2.000,00. Prejuízo de R$ 200,00.')
  })
  it('um zero a mais ou a menos', () => {
    expect(travasDaVenda({ itens: [item({ precoVendido: 25000 })], dataVenda: hoje, hoje })[0]?.texto).toMatch(/Não sobrou um zero\?$/)
    expect(travasDaVenda({ itens: [item({ precoVendido: 250, custo: 0 })], dataVenda: hoje, hoje })[0]?.texto).toMatch(/Não faltou um zero\?$/)
    expect(travasDaVenda({ itens: [item({ precoTabela: null, precoVendido: 4500 })], dataVenda: hoje, hoje })[0]?.texto).toMatch(/mais que o dobro do custo/)
  })
  it('venda normal não trava; data muito antiga pede confirmação', () => {
    expect(travasDaVenda({ itens: [item({})], dataVenda: hoje, hoje })).toEqual([])
    expect(travasDaVenda({ itens: [item({})], dataVenda: '2026-09-01', hoje })[0]).toMatchObject({ id: 'data-antiga', tipo: 'confirmar' })
  })
})

describe('desempenho por canal e por modelo', () => {
  it('ticket médio, margem e prazo', () => {
    expect(desempenho([{ total: 2400, lucro: 400, dias: 10 }, { total: 2600, lucro: 600, dias: null }])).toEqual({ vendas: 2, ticketMedio: 2500, lucroMedio: 500, margem: 0.2, diasMedios: 10 })
    expect(desempenho([])).toEqual({ vendas: 0, ticketMedio: 0, lucroMedio: 0, margem: null, diasMedios: null })
  })
  it('linha do modelo pelo nome', () => {
    expect(linhaDoModelo('IPHONE 13 PRO MAX AZUL 256')).toBe('iPhone 13 Pro Max')
    expect(linhaDoModelo('iphone 14 plus')).toBe('iPhone 14 Plus')
    expect(linhaDoModelo('IPHONE SE 2022')).toBe('iPhone SE')
    expect(linhaDoModelo('Capa')).toBeNull()
  })
})

describe('limite do MEI (LC 238/2026)', () => {
  it('limites por ano', () => {
    expect([limiteAnualMei(2025), limiteAnualMei(2026), limiteAnualMei(2027), limiteAnualMei(2028), limiteAnualMei(2030)]).toEqual([81000, 81000, 110000, 140000, 140000])
  })
  const vendas = [
    { data_venda: '2026-02-10', total: 30000 },
    { data_venda: '2026-06-10', total: 30000, consignado: 4000 },
    { data_venda: '2025-12-30', total: 50000 },
  ]
  it('ano inteiro', () => {
    const s = situacaoMei({ hoje: '2026-12-25', meiAbertoEm: null, vendas })
    expect(s).toMatchObject({ limite: 81000, faturado: 60000, consignado: 4000, falta: 21000, nivel: 'atencao', temMei: false })
    expect(s.texto).toBe('Já usou 74% do limite de R$ 81.000,00. Faltam R$ 21.000,00.')
  })
  it('aberto no meio do ano: proporcional por mês (fração conta como mês)', () => {
    const s = situacaoMei({ hoje: '2026-12-25', meiAbertoEm: '2026-06-01', vendas })
    expect(s).toMatchObject({ meses: 7, limite: 47250, proporcional: true, faturado: 30000 })
    // venda de antes da abertura do MEI não entra
    expect(situacaoMei({ hoje: '2026-12-25', meiAbertoEm: '2026-06-15', vendas }).faturado).toBe(0)
  })
  it('passou até 20% e mais de 20%', () => {
    expect(situacaoMei({ hoje: '2026-12-25', meiAbertoEm: null, vendas: [{ data_venda: '2026-03-01', total: 90000 }] }).nivel).toBe('passou')
    expect(situacaoMei({ hoje: '2026-12-25', meiAbertoEm: null, vendas: [{ data_venda: '2026-03-01', total: 98000 }] }).texto).toMatch(/^Passou mais de 20% do limite/)
  })
  it('em 2027 o limite é R$ 110 mil', () => {
    expect(situacaoMei({ hoje: '2027-01-05', meiAbertoEm: '2026-03-01', vendas: [{ data_venda: '2027-01-02', total: 5000 }] })).toMatchObject({ limite: 110000, faturado: 5000, nivel: 'ok' })
  })
})
