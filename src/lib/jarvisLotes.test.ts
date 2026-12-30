import { describe, expect, it } from 'vitest'
import { responder, type DadosJarvis } from './jarvisRespostas'
import { interpretarComando } from './jarvisFala'
import { acharTela } from './jarvisFala'
import type { EntradaFinanceiro } from './resumoFinanceiro'
import type { Aparelho, VendaCompleta } from '../types/domain'

// O JARVIS controla os lotes aprovados em 25/12/2026 (estoque, consignados e vendas): responde e leva à tela.
const HOJE = '2026-12-25'
const semNbsp = (t: string) => t.replace(/\u00a0/g, ' ')
const ap = (id: string, custo: number, data: string, extra: Partial<Aparelho> = {}) =>
  ({ id, nome: `IPHONE ${id}`, modelo: '', condicao: 'seminovo', custo_compra: custo, custos_extras: [], data_compra: data, status: 'em_estoque', ...extra }) as unknown as Aparelho
const venda = (id: string, data: string, preco: number, status = 'concluida') =>
  ({
    id, user_id: 'u', loja_id: 'l', vendedor_user_id: 'u', cliente_id: null, cliente_nome: `Cliente ${id}`, cliente_contato: null, status, comissao_vendedor_pct: null, comissao_vendedor_valor: 0, observacoes: null, data_venda: data, created_at: '', updated_at: '',
    itens: [{ id: `i${id}`, venda_id: id, aparelho_id: `a${id}`, acessorio_id: null, quantidade: 1, preco_unitario: preco, custo_unitario_snapshot: preco - 400, created_at: '' }],
    pagamentos: [{ id: `p${id}`, venda_id: id, forma: 'pix', valor: preco, parcelas: 1, taxa_pct: 0, taxa_valor: 0, created_at: '' }],
    tradeIn: null,
  }) as unknown as VendaCompleta

const entrada: EntradaFinanceiro = {
  vendas: [venda('1', '2026-12-20', 2400), venda('2', '2026-11-10', 30000), venda('3', '2026-12-22', 2500)],
  contasPagar: [],
  contasReceber: [],
  aparelhos: [ap('A', 4830, '2026-10-01'), ap('B', 2000, '2026-12-15'), ap('C', 0, '2026-12-20')],
  retiradas: [],
  config: { mei_aberto_em: null, taxa_capital_anual: null } as EntradaFinanceiro['config'],
}
const dados: DadosJarvis = {
  hoje: HOJE,
  entrada,
  estoquePrevisto: [],
  repasses: [],
  precos: [],
  avisos: [],
  itensBusca: [],
  entregas: [
    { id: 'e1', aparelho_id: null, descricao: 'iPhone 14', cliente_nome: 'Bruno', cliente_contato: null, quando: '2026-12-25T21:00:00.000Z', local: 'Shopping', observacao: null, lembrete_min: 60, status: 'agendada', venda_id: null, criado_em: '' },
    { id: 'e2', aparelho_id: null, descricao: 'iPhone 13', cliente_nome: 'Rita', cliente_contato: null, quando: '2026-12-27T15:00:00.000Z', local: 'Praça', observacao: null, lembrete_min: 60, status: 'agendada', venda_id: null, criado_em: '' },
    { id: 'e3', aparelho_id: null, descricao: 'Feita', cliente_nome: 'Zé', cliente_contato: null, quando: '2026-12-24T15:00:00.000Z', local: 'Loja', observacao: null, lembrete_min: 60, status: 'feita', venda_id: null, criado_em: '' },
  ],
  extrasVendas: [
    { venda_id: '1', checklist: {}, itens: [{ aparelho_id: 'a1', acessorio_id: null, nome: 'IPHONE 13', quantidade: 1, preco_tabela: 2500, preco_vendido: 2400, custo: 2000 }], venda_casada: false, criado_em: '' },
    { venda_id: '3', checklist: {}, itens: [{ aparelho_id: 'a3', acessorio_id: null, nome: 'IPHONE 14', quantidade: 1, preco_tabela: 2500, preco_vendido: 2500, custo: 2100 }], venda_casada: true, criado_em: '' },
  ],
}
const r = (frase: string) => {
  const c = interpretarComando(frase, true, null)
  return { c, resp: responder(c, dados) }
}

describe('JARVIS controla os novos recursos', () => {
  it('custo de segurar o estoque parado (sem o consignado)', () => {
    const { c, resp } = r('quanto custa segurar o estoque parado?')
    expect(c.tipo).toBe('custo_parado')
    expect(semNbsp(resp.texto)).toMatch(/^Segurar o estoque já custou R\$ [\d.,]+ de rendimento que o dinheiro teria dado\. Cada dia a mais custa R\$ [\d.,]+\.$/)
    expect(resp.cartoes?.[2]?.detalhe).toBe('2 aparelhos')
    expect(resp.linhas?.[0]).toMatch(/^IPHONE A · 85 dias · já custou/)
    expect(resp.contexto?.[0]).toMatch(/13,65% ao ano/)
    expect(resp.acoes?.[0]?.para).toBe('/estoque/saude')
    expect(r('saúde do estoque').c.tipo).toBe('custo_parado')
  })
  it('entregas: a de hoje, a próxima e sem as encerradas', () => {
    const { c, resp } = r('quais entregas tenho hoje?')
    expect(c.tipo).toBe('entregas')
    expect(resp.texto).toMatch(/^Hoje tem 1 entrega/)
    expect(resp.linhas).toHaveLength(2)
    expect(resp.linhas?.join(' ')).not.toMatch(/Feita/)
    expect(resp.acoes?.[0]?.para).toBe('/vendas#entregas')
    expect(r('checklist de entrega').c.tipo).not.toBe('entregas')
  })
  it('limite do MEI pelo faturamento do ano', () => {
    const { c, resp } = r('quanto falta para o limite do MEI?')
    expect(c.tipo).toBe('mei')
    expect(semNbsp(resp.texto)).toMatch(/^Você ainda não tem MEI; a conta mostra o limite que valeria\. Faturamento de 2026: R\$ 34\.900,00 de R\$ 81\.000,00\./)
    expect(resp.acoes?.[0]?.para).toBe('/financeiro/resumo#mei')
  })
  it('descontos do mês, só o que saiu abaixo do anunciado', () => {
    const { c, resp } = r('quanto dei de desconto esse mês?')
    expect(c.tipo).toBe('descontos')
    expect(semNbsp(resp.texto)).toBe('Em dezembro você deu R$ 100,00 de desconto em 1 venda. Esse valor saiu inteiro do lucro.')
  })
  it('abre as telas novas pelo nome', () => {
    for (const [frase, para] of [
      ['inventario', '/estoque/inventario'],
      ['quem vendeu', '/estoque/vendedores'],
      ['cadastro em lote', '/estoque/aparelhos/lote'],
      ['vendas devolvidas', '/vendas#devolvidas'],
      ['saude do estoque', '/estoque/saude'],
    ] as const) {
      expect(acharTela(frase, true)?.para, frase).toBe(para)
    }
    expect(interpretarComando('abre o inventário', true, null)).toMatchObject({ tipo: 'abrir', tela: { para: '/estoque/inventario' } })
  })
})
