import { describe, expect, it } from 'vitest'
import { acharAlvo, ajustarResposta, bloqueado, memoriaVazia, perguntaExtra, suspeitaDeValor, termoDaRegra, textosDoAparelho, valoresNaFrase, type Memoria } from './jarvisExtras'
import type { DadosJarvis } from './jarvisRespostas'

const ap = (id: string, nome: string, custo: number, extra: Record<string, unknown> = {}) => ({ id, nome, modelo: nome, status: 'em_estoque', custo_compra: custo, custos_extras: [], data_compra: '2026-12-10', preco_sugerido: null, condicao: 'seminovo', capacidade_gb: 128, ...extra })
const venda = (id: string, data: string, aparelho: ReturnType<typeof ap>, preco: number) => ({
  id,
  data_venda: data,
  status: 'concluida',
  comissao_vendedor_valor: 0,
  itens: [{ aparelho_id: aparelho.id, quantidade: 1, preco_unitario: preco, custo_unitario_snapshot: aparelho.custo_compra, aparelho }],
  pagamentos: [{ valor: preco, taxa_pct: 0 }],
  tradeIn: null,
})
const e1 = ap('e1', 'IPHONE 13 AZUL', 2000)
const vendido = ap('v1', 'IPHONE 14', 2500, { status: 'vendido', data_compra: '2026-11-01' })

const dados = (extra: Partial<DadosJarvis> = {}) =>
  ({
    hoje: '2026-12-31',
    lucroMinimo: 250,
    precos: [],
    estoquePrevisto: [],
    repasses: [],
    avisos: [],
    itensBusca: [],
    taxasBp: [0, 300, 400, 500, 600, 700, 800, 900, 1000, 1100, 1200, 1500],
    anuncios: [{ id: 'an1', aparelho_id: 'e1', codigo: 'A10', modelo_slug: 'iphone-13', capacidade_gb: 128, cor: 'Azul', condicao: 'seminovo', bateria_saude: 88, estado: null, detalhe_estado: 'Risco leve perto da câmera', preco_centavos: 260000, status: 'disponivel', garantia_texto: null }],
    entrada: {
      vendas: [venda('a', '2026-11-10', vendido, 3000), venda('b', '2026-12-31', e1, 2600)],
      aparelhos: [e1, vendido],
      contasPagar: [{ id: 'c1', descricao: 'Internet', valor: 100, status: 'quitada', data_pagamento: '2026-12-31', data_vencimento: '2026-12-31' }],
      contasReceber: [],
      retiradas: [],
      repasses: [],
      config: { caixa_inicial: 10000, caixa_inicial_data: '2026-12-01' },
    },
    ...extra,
  }) as unknown as DadosJarvis

const pergunte = (p: string, mem: Memoria = memoriaVazia(), d = dados()) => perguntaExtra(p, d, mem)

describe('regras que ele manda lembrar', () => {
  it('guarda, lista, bloqueia e esquece', () => {
    const r = pergunte('Jarvis, nunca sugira iPhone 16')!
    expect(r.memoria!.regras).toEqual(['nunca sugira iPhone 16'])
    expect(termoDaRegra(r.memoria!.regras[0]!)).toBe('iphone 16')
    expect(bloqueado('iPhone 16 Pro 128 GB', r.memoria!.regras)).toBe(true)
    expect(bloqueado('iPhone 13', r.memoria!.regras)).toBe(false)
    expect(pergunte('minhas regras', r.memoria!)!.resposta.linhas).toHaveLength(1)
    expect(pergunte('esquece a regra iphone 16', r.memoria!)!.memoria!.regras).toEqual([])
  })
  it('tira o bloqueado das respostas de compra', () => {
    const mem = { ...memoriaVazia(), regras: ['nunca sugira iPhone 16'] }
    const r = ajustarResposta('o_que_comprar', { texto: 'x', linhas: ['iPhone 16: compre', 'iPhone 13: compre'] }, dados(), mem, 'o que comprar')
    expect(r.linhas).toEqual(['iPhone 13: compre'])
  })
})

describe('negociação e simulador', () => {
  it('acha pelo código ou pelo nome, e não confunde modelo com valor', () => {
    expect(acharAlvo(dados(), 'ofereceram no A10')?.nome).toContain('iPhone 13')
    expect(acharAlvo(dados(), 'proposta no iphone 13')?.codigo).toBe('A10')
    expect(acharAlvo(dados(), 'A99')).toBeNull()
    expect(valoresNaFrase('ofereceram R$ 2.100 no iphone 13 de 128 gb A10')).toEqual([2100])
  })
  it('abaixo do limite diz para não fechar', () => {
    const r = pergunte('ofereceram 2000 no A10')!.resposta
    expect(r.texto).toMatch(/Não feche/)
    expect(r.texto).toContain('R$ 2.250')
  })
  it('entre o limite e o anunciado pede mais; no anunciado, fecha', () => {
    expect(pergunte('ofereceram 2400 no A10')!.resposta.texto).toMatch(/tente R\$ 2\.500/)
    expect(pergunte('ofereceram 2600 no A10')!.resposta.texto).toMatch(/^Feche/)
  })
  it('e se eu baixar 200', () => {
    const r = pergunte('e se eu baixar o A10 em 200?')!.resposta
    expect(r.linhas).toContain('Preço simulado: R$ 2.400')
    expect(r.texto).toContain('R$ 400')
  })
  it('e se eu vender por 2100: abaixo do mínimo', () => expect(pergunte('e se eu vender o A10 por 2100')!.resposta.texto).toMatch(/abaixo do seu lucro mínimo/))
})

describe('textos, gravação, comparação e fim do dia', () => {
  it('legenda e direct só com o que está no cadastro', () => {
    const t = textosDoAparelho(dados(), acharAlvo(dados(), 'A10')!)!
    expect(t.legenda).toContain('iPhone 13 128 GB azul, bateria em 88%.')
    expect(t.legenda).toContain('Risco leve perto da câmera.')
    expect(t.legenda).not.toMatch(/garantia|IMEI|lacrado/i)
    expect(t.direct).toMatch(/^Oi! Tá disponível sim/)
    expect(pergunte('legenda do A10')!.resposta.mensagem!.texto).toBe(t.legenda)
  })
  it('lista de gravação não pede IMEI', () => {
    const r = pergunte('lista de gravação')!.resposta
    expect(r.linhas![0]).toContain('A10 iPhone 13')
    expect(r.contexto!.join(' ')).toContain('Nunca mostre o IMEI')
  })
  it('compara meses do mais recente para trás', () => {
    const r = pergunte('compare novembro com dezembro')!.resposta
    expect(r.texto).toContain('dezembro deu R$ 100 a mais')
  })
  it('fechamento do dia', () => {
    const r = pergunte('resumo do fim do dia')!.resposta
    expect(r.linhas![0]).toContain('Vendas: 1')
    expect(r.linhas).toContain('Contas pagas: R$ 100,00')
  })
})

describe('compras da semana e aprender', () => {
  it('sem caixa, pede o caixa', () => {
    const d = dados()
    d.entrada.config = {}
    expect(pergunte('compras da semana', memoriaVazia(), d)!.resposta.texto).toMatch(/Informe o caixa/)
  })
  it('sem nada que passe nas regras, diz para não comprar', () => {
    expect(pergunte('compras da semana')!.resposta.texto).toMatch(/Compras da semana|Não compre por comprar/)
  })
  it('conta o que aconteceu com o que indicou', () => {
    const mem = { ...memoriaVazia(), recomendacoes: [{ dia: '2026-10-01', nome: 'iPhone 14 128 GB', lucroEsperado: 400 }] }
    expect(pergunte('como foram as recomendações', mem)!.resposta.linhas![0]).toContain('vendido em 9 dias com R$ 500')
  })
})

describe('erro na hora, atalho e o que não é dele', () => {
  it('desconfia de valor muito diferente', () => {
    expect(suspeitaDeValor(250, 2500)).toMatch(/R\$ 250\?/)
    expect(suspeitaDeValor(2400, 2500)).toBeNull()
    const r = ajustarResposta('mudar_preco', { texto: 'ok', confirmar: { titulo: 't', campos: [], botao: 'Confirmar', acao: { tipo: 'preco', id: 'an1', codigo: 'A10', centavos: 25000 } } }, dados(), memoriaVazia(), '')
    expect(r.urgentes![0]).toContain('R$ 2.600')
  })
  it('atalho da Siri e telas novas', () => {
    expect(pergunte('atalho da siri')!.resposta.linhas!.join(' ')).toContain('?jarvis=caixa')
    expect(pergunte('saúde do sistema')!.resposta.ir!.para).toBe('/config')
  })
  it('pergunta comum continua com os comandos antigos', () => {
    for (const p of ['lucro do mês', 'quanto tenho no caixa', 'o que comprar', 'resumo do dia', 'o que faço agora', 'vendas de hoje', 'quanto falta para a meta', 'mudar preço do A10 para 2500', 'contas a pagar', 'abre o estoque'])
      expect(pergunte(p), p).toBeNull()
  })
})
