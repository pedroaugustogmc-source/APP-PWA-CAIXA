import { describe, expect, it } from 'vitest'
import {
  categoriaDoGasto,
  CATEGORIAS_GASTO,
  chaveMes,
  ehGasto,
  formaFalada,
  gastosDoMes,
  mesAnterior,
  mesFalado,
  mesSeguinte,
  naoEGasto,
  nivelDoOrcamento,
  nomeMes,
  orcamentosEmAlerta,
  pareceConserto,
  pareceRepetido,
  resumoGastos,
  rotuloForma,
  sugerirCategoria,
  totalDe,
} from './gastos'
import type { ContaPagar } from '../types/domain'

let seq = 0
function gasto(p: Partial<ContaPagar> & { valor: number; data?: string }): ContaPagar {
  seq++
  const data = p.data ?? '2026-12-10'
  return {
    id: `g${seq}`,
    user_id: 'u',
    loja_id: 'l',
    fornecedor_id: null,
    descricao: p.descricao ?? 'Gasto',
    categoria: p.categoria ?? null,
    data_vencimento: data,
    data_pagamento: p.status && p.status !== 'quitada' ? null : data,
    status: p.status ?? 'quitada',
    recorrente: false,
    observacoes: null,
    created_at: `${data}T12:00:00Z`,
    updated_at: `${data}T12:00:00Z`,
    ...p,
  } as ContaPagar
}

describe('categorias', () => {
  it('são as 9 combinadas, na ordem', () => {
    expect(CATEGORIAS_GASTO).toEqual(['Anúncios', 'Transporte e entrega', 'Ferramentas e material de foto', 'Embalagem e brinde', 'Internet e telefone', 'Banco e maquininha', 'Contador e impostos', 'Garantia', 'Outros'])
  })

  it.each([
    ['Gasolina da entrega', 'Transporte e entrega'],
    ['uber até o cliente', 'Transporte e entrega'],
    ['Mototáxi', 'Transporte e entrega'],
    ['Sedex para Açailândia', 'Transporte e entrega'],
    ['Impulsionar post do iPhone 13', 'Anúncios'],
    ['Tráfego pago', 'Anúncios'],
    ['Taxa da maquininha', 'Banco e maquininha'],
    ['Aluguel da maquininha', 'Banco e maquininha'],
    ['Tarifa do banco', 'Banco e maquininha'],
    ['DAS do MEI', 'Contador e impostos'],
    ['Contador', 'Contador e impostos'],
    ['Compra das caixas', 'Embalagem e brinde'],
    ['Brinde para cliente', 'Embalagem e brinde'],
    ['Ring light', 'Ferramentas e material de foto'],
    ['Fundo infinito para foto', 'Ferramentas e material de foto'],
    ['Plano do celular', 'Internet e telefone'],
    ['Internet da loja', 'Internet e telefone'],
    ['Garantia: troca de tela do cliente', 'Garantia'],
    ['Conta de luz', 'Outros'],
    ['Aluguel', 'Outros'],
  ])('"%s" → %s', (texto, esperado) => {
    expect(sugerirCategoria(texto)).toBe(esperado)
  })

  it('texto sem pista: nenhuma sugestão', () => {
    expect(sugerirCategoria('xyz')).toBeNull()
    expect(sugerirCategoria('')).toBeNull()
    expect(sugerirCategoria(null)).toBeNull()
  })

  it('categoria do gasto: a escolhida vale, sem ligar para acento e maiúscula', () => {
    expect(categoriaDoGasto({ categoria: 'Anúncios', descricao: 'Gasolina' })).toBe('Anúncios')
    expect(categoriaDoGasto({ categoria: 'anuncios', descricao: 'x' })).toBe('Anúncios')
    expect(categoriaDoGasto({ categoria: 'GARANTIA', descricao: 'x' })).toBe('Garantia')
  })

  it('categoria antiga escrita à mão ou vazia: vai pelas palavras, senão Outros', () => {
    expect(categoriaDoGasto({ categoria: 'Internet', descricao: 'Mensalidade' })).toBe('Internet e telefone')
    expect(categoriaDoGasto({ categoria: null, descricao: 'Uber' })).toBe('Transporte e entrega')
    expect(categoriaDoGasto({ categoria: 'Diversos', descricao: 'Coisa' })).toBe('Outros')
  })
})

describe('formas de pagamento', () => {
  it('rótulos', () => {
    expect(rotuloForma('pix')).toBe('Pix')
    expect(rotuloForma('debito')).toBe('Débito')
    expect(rotuloForma(null)).toBeNull()
    expect(rotuloForma('cheque')).toBeNull()
  })
  it.each([
    ['paguei no pix', 'pix'],
    ['em dinheiro', 'dinheiro'],
    ['no cartão de crédito', 'credito'],
    ['no débito', 'debito'],
    ['boleto', 'boleto'],
    ['fiz uma transferência', 'transferencia'],
    ['gasolina', null],
  ])('"%s" → %s', (t, f) => {
    expect(formaFalada(t)).toBe(f)
  })
})

describe('meses', () => {
  it('anterior, seguinte, chave e nome', () => {
    expect(mesAnterior({ ano: 2027, mes: 1 })).toEqual({ ano: 2026, mes: 12 })
    expect(mesSeguinte({ ano: 2026, mes: 12 })).toEqual({ ano: 2027, mes: 1 })
    expect(chaveMes({ ano: 2026, mes: 3 })).toBe('2026-03')
    expect(nomeMes({ ano: 2026, mes: 3 })).toBe('março de 2026')
    expect(nomeMes({ ano: 2026, mes: 12 }, false)).toBe('dezembro')
  })
  it('mês falado', () => {
    expect(mesFalado('quanto gastei com anúncio em dezembro', '2026-12-30')).toEqual({ ano: 2026, mes: 12 })
    expect(mesFalado('gastos de novembro', '2026-12-30')).toEqual({ ano: 2026, mes: 11 })
    expect(mesFalado('gastos de dezembro', '2027-01-05')).toEqual({ ano: 2026, mes: 12 })
    expect(mesFalado('gastos de março de 2026', '2027-01-05')).toEqual({ ano: 2026, mes: 3 })
    expect(mesFalado('quanto gastei esse mês', '2026-12-30')).toEqual({ ano: 2026, mes: 12 })
    expect(mesFalado('e no mês passado', '2027-01-02')).toEqual({ ano: 2026, mes: 12 })
    expect(mesFalado('quanto gastei', '2026-12-30')).toBeNull()
  })
})

describe('gastos do mês e resumo', () => {
  const contas = [
    gasto({ valor: 0.1, categoria: 'Anúncios', data: '2026-12-02' }),
    gasto({ valor: 0.2, categoria: 'Anúncios', data: '2026-12-03' }),
    gasto({ valor: 60, descricao: 'Gasolina', data: '2026-12-20' }),
    gasto({ valor: 500, categoria: 'Anúncios', data: '2026-12-21' }),
    gasto({ valor: 100, categoria: 'Internet', data: '2026-11-15' }),
    gasto({ valor: 300, descricao: 'Aluguel', status: 'pendente', data: '2026-12-05' }),
    gasto({ valor: 90, descricao: 'Cancelado', status: 'cancelada', data: '2026-12-06' }),
  ]

  it('só conta paga entra como gasto', () => {
    expect(ehGasto(contas[0]!)).toBe(true)
    expect(ehGasto(contas[5]!)).toBe(false)
    expect(ehGasto(contas[6]!)).toBe(false)
  })

  it('do mais novo para o mais antigo, só do mês', () => {
    expect(gastosDoMes(contas, { ano: 2026, mes: 12 }).map((g) => g.valor)).toEqual([500, 60, 0.2, 0.1])
    expect(gastosDoMes(contas, { ano: 2026, mes: 11 }).map((g) => g.valor)).toEqual([100])
  })

  it('soma em centavos (0,10 + 0,20 = 0,30)', () => {
    expect(totalDe([{ valor: 0.1 }, { valor: 0.2 }])).toBe(0.3)
  })

  it('total, comparação com o mês anterior, categorias e custo por venda', () => {
    const r = resumoGastos(contas, { ano: 2026, mes: 12 }, { Anúncios: 450, Garantia: 200, 'Transporte e entrega': 100 }, 4)
    expect(r.total).toBe(560.3)
    expect(r.quantidade).toBe(4)
    expect(r.totalAnterior).toBe(100)
    expect(r.diferenca).toBe(460.3)
    expect(r.variacao).toBeCloseTo(4.603, 3)
    expect(r.categorias.map((c) => [c.categoria, c.total, c.quantidade, c.nivel])).toEqual([
      ['Anúncios', 500.3, 3, 'passou'],
      ['Transporte e entrega', 60, 1, 'ok'],
      ['Garantia', 0, 0, 'ok'],
    ])
    expect(r.custoPorVenda).toBe(140.08) // 560,30 ÷ 4 = 140,075 → 140,08
  })

  it('sem venda no mês: custo por venda fica vazio; mês anterior zero: sem variação', () => {
    const r = resumoGastos(contas, { ano: 2026, mes: 11 }, {}, 0)
    expect(r.custoPorVenda).toBeNull()
    expect(r.variacao).toBeNull()
    expect(r.categorias).toEqual([{ categoria: 'Internet e telefone', total: 100, quantidade: 1, orcamento: null, uso: null, nivel: 'sem' }])
  })

  it('níveis do orçamento', () => {
    expect(nivelDoOrcamento(79, 100).nivel).toBe('ok')
    expect(nivelDoOrcamento(80, 100).nivel).toBe('perto')
    expect(nivelDoOrcamento(100, 100).nivel).toBe('perto')
    expect(nivelDoOrcamento(100.01, 100).nivel).toBe('passou')
    expect(nivelDoOrcamento(50, null).nivel).toBe('sem')
    expect(nivelDoOrcamento(50, 0).nivel).toBe('sem')
  })

  it('orçamentos em alerta (perto ou passou)', () => {
    const a = orcamentosEmAlerta(contas, { ano: 2026, mes: 12 }, { Anúncios: 450, 'Transporte e entrega': 70 })
    expect(a.map((l) => [l.categoria, l.nivel])).toEqual([
      ['Anúncios', 'passou'],
      ['Transporte e entrega', 'perto'],
    ])
  })
})

describe('o que não é gasto', () => {
  it.each([
    ['Comprei um iPhone 13 pra revender', 'aparelho'],
    ['Paguei o iPhone 14 do Marketplace', 'aparelho'],
    ['10 capinhas pra vender', 'acessorio'],
    ['Retirada pra mim', 'retirada'],
    ['Pró-labore', 'retirada'],
    ['Repasse do consignado do João', 'repasse'],
    ['Taxa da venda no cartão', 'taxa_venda'],
  ])('"%s" → %s', (t, tipo) => {
    expect(naoEGasto(t)?.tipo).toBe(tipo)
  })

  it.each(['Gasolina', 'Plano do celular', 'Conserto do celular do estoque', 'Capinha de brinde', 'Aluguel da maquininha', 'Mensalidade da maquininha', '', 'Frete do iPhone que comprei'])('"%s" é gasto mesmo', (t) => {
    expect(naoEGasto(t)).toBeNull()
  })

  it('cada aviso diz onde lançar', () => {
    expect(naoEGasto('comprei iphone')?.para).toBe('/estoque/aparelhos')
    expect(naoEGasto('retirada')?.para).toBe('/financeiro/resumo')
    expect(naoEGasto('repasse consignado')?.para).toBe('/estoque/consignados')
    expect(naoEGasto('capas pra vender')?.para).toBe('/estoque/acessorios')
  })
})

describe('conserto', () => {
  it.each(['Troca de tela do A10', 'Conserto do Face ID', 'Bateria nova', 'Peça do iPhone 12', 'Assistência técnica'])('"%s" parece conserto', (t) => {
    expect(pareceConserto(t)).toBe(true)
  })
  it.each(['Garantia: troca de tela', 'Gasolina', '', 'Internet'])('"%s" não', (t) => {
    expect(pareceConserto(t)).toBe(false)
  })
})

describe('repetido', () => {
  const existentes = [
    gasto({ id: 'a', valor: 60, descricao: 'Gasolina', data: '2026-12-28' }),
    gasto({ id: 'b', valor: 60, descricao: 'Gasolina', data: '2026-12-29' }),
    gasto({ id: 'c', valor: 25, descricao: 'Uber', data: '2026-12-29' }),
    gasto({ id: 'd', valor: 80, descricao: 'Caixas', categoria: 'Embalagem e brinde', status: 'pendente', data: '2026-12-30' }),
  ]
  it('mesmo valor e categoria a até 2 dias: pega o mais perto', () => {
    expect(pareceRepetido({ valor: 60, categoria: 'Transporte e entrega', descricao: 'Combustível', data: '2026-12-30' }, existentes)?.id).toBe('b')
  })
  it('3 dias depois não conta', () => {
    expect(pareceRepetido({ valor: 60, categoria: 'Transporte e entrega', descricao: 'Gasolina', data: '2026-12-31' }, existentes)?.id).toBe('b')
    expect(pareceRepetido({ valor: 60, categoria: 'Transporte e entrega', descricao: 'Gasolina', data: '2027-01-01' }, existentes)).toBeNull()
  })
  it('valor diferente não conta', () => {
    expect(pareceRepetido({ valor: 61, categoria: 'Transporte e entrega', descricao: 'Gasolina', data: '2026-12-29' }, existentes)).toBeNull()
  })
  it('mesma descrição em outra categoria conta', () => {
    expect(pareceRepetido({ valor: 25, categoria: 'Outros', descricao: 'uber', data: '2026-12-29' }, existentes)?.id).toBe('c')
  })
  it('outra categoria e outra descrição não conta', () => {
    expect(pareceRepetido({ valor: 25, categoria: 'Anúncios', descricao: 'Post', data: '2026-12-29' }, existentes)).toBeNull()
  })
  it('conta ainda não paga não conta', () => {
    expect(pareceRepetido({ valor: 80, categoria: 'Embalagem e brinde', descricao: 'Caixas', data: '2026-12-30' }, existentes)).toBeNull()
  })
})
