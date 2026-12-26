import { describe, expect, it } from 'vitest'
import { responder, periodoDe, preenchimentoDoCadastro, type DadosJarvis } from './jarvisRespostas'
import { interpretarComando, lerCadastro, prepararFala } from './jarvisFala'
import { caixaAtual, type EntradaFinanceiro } from './resumoFinanceiro'
import { previsaoCaixa } from './previsaoCaixa'
import { kpiLucro } from './dashboard'
import type { ItemBusca } from './buscaUniversal'
import type { Aparelho, ContaPagar, ContaReceber, VendaCompleta } from '../types/domain'

const HOJE = '2026-12-24'

function venda(id: string, data: string, preco: number, custo: number, taxa = 0): VendaCompleta {
  return {
    id, user_id: 'u', loja_id: 'l', vendedor_user_id: 'u', cliente_id: null, cliente_nome: null, cliente_contato: null,
    status: 'concluida', comissao_vendedor_pct: null, comissao_vendedor_valor: 0, observacoes: null, data_venda: data,
    created_at: '', updated_at: '',
    itens: [{ id: `i${id}`, venda_id: id, user_id: 'u', loja_id: 'l', aparelho_id: `v${id}`, acessorio_id: null, quantidade: 1, preco_unitario: preco, custo_unitario_snapshot: custo, created_at: '' }],
    pagamentos: [{ id: `p${id}`, venda_id: id, user_id: 'u', loja_id: 'l', forma: 'pix', valor: preco, parcelas: 1, taxa_pct: taxa, taxa_valor: preco * taxa, created_at: '' }],
    tradeIn: null,
  } as unknown as VendaCompleta
}

function aparelho(id: string, extra: Partial<Aparelho>): Aparelho {
  return { id, nome: `IPHONE ${id}`, modelo: '', custo_compra: 0, custos_extras: [], data_compra: HOJE, status: 'em_estoque', ...extra } as unknown as Aparelho
}

function pagar(id: string, valor: number, vence: string, status: ContaPagar['status'] = 'pendente'): ContaPagar {
  return { id, user_id: 'u', loja_id: 'l', fornecedor_id: null, descricao: id, categoria: null, valor, data_vencimento: vence, data_pagamento: null, status, recorrente: false, observacoes: null, created_at: '' } as ContaPagar
}

function receber(id: string, valor: number, vence: string, cliente: string): ContaReceber {
  return { id, user_id: 'u', loja_id: 'l', venda_id: null, cliente_nome: cliente, cliente_contato: null, descricao: id, valor, data_vencimento: vence, data_recebimento: null, status: 'pendente', recorrente: false, observacoes: null, created_at: '' } as unknown as ContaReceber
}

const aparelhos = [
  aparelho('13', { nome: 'IPHONE 13 128GB AZUL', modelo: 'iPhone 13', capacidade_gb: 128, cor: 'Azul', bateria_saude: 89, custo_compra: 2000, data_compra: '2026-12-01' }),
  aparelho('14', { nome: 'IPHONE 14 PRO 256GB ROXO', modelo: 'iPhone 14 Pro', capacidade_gb: 256, custo_compra: 2500, data_compra: '2026-12-20' }),
  aparelho('cs', { nome: 'IPHONE 12 64GB', modelo: 'iPhone 12', capacidade_gb: 64, custo_compra: 0, data_compra: '2026-12-22' }),
  aparelho('vend', { nome: 'IPHONE 11', modelo: 'iPhone 11', custo_compra: 900, status: 'vendido', data_compra: '2026-10-01' }),
]

const entrada: EntradaFinanceiro = {
  vendas: [venda('1', '2026-12-05', 3000, 2400), venda('2', '2026-12-10', 2800, 2300), venda('3', '2026-11-10', 2000, 1500), venda('4', HOJE, 2600, 2200)],
  contasPagar: [pagar('Aluguel', 400, '2026-12-26'), pagar('Internet', 100, '2026-12-20'), pagar('Paga', 999, '2026-12-25', 'quitada'), pagar('Janeiro', 300, '2027-01-15')],
  contasReceber: [receber('Parcela 2', 500, '2026-12-28', 'Maria')],
  aparelhos,
  retiradas: [],
  config: { caixa_inicial: 10000, caixa_inicial_data: '2026-12-01' },
}

const itemA05: ItemBusca = {
  tipo: 'aparelho', id: '13', titulo: 'IPHONE 13 128GB AZUL', detalhe: 'A05 · Seminovo · Em estoque', valor: 2000, valores: [2000],
  texto: 'iphone 13 128gb azul a05 seminovo em estoque', digitos: ['356789012345678'], codigos: ['a05'], data: '2026-12-01',
  destino: { para: '/estoque/aparelhos', estado: { editar: '13' } },
}

const dados: DadosJarvis = {
  hoje: HOJE,
  entrada,
  estoquePrevisto: [],
  repasses: [],
  precos: [{ modelo_slug: 'iphone-14', capacidade_gb: 128, mediana_centavos: 260000, amostras: 12, referencia_loja_centavos: null, lido_em: '2026-12-20' }],
  avisos: [
    { titulo: 'Conta Internet atrasada', nivel: 'urgente' },
    { titulo: 'IPHONE 13 parado há 23 dias', nivel: 'atencao' },
    { titulo: 'Nova leitura de preços', nivel: 'info' },
  ],
  itensBusca: [itemA05],
}

// O real vem com espaço que não quebra (R$ e o número ficam juntos na tela): aqui vira espaço comum.
const semNbsp = <T,>(v: T): T => JSON.parse(JSON.stringify(v).replace(/\u00a0/g, ' ')) as T
const r = (frase: string, d: DadosJarvis = dados) => semNbsp(responder(interpretarComando(frase), d))

describe('períodos', () => {
  it('nomes e datas', () => {
    expect(periodoDe('hoje', HOJE)).toEqual({ filtro: { inicio: HOJE, fim: HOJE }, nome: 'hoje' })
    expect(periodoDe('ontem', HOJE).filtro).toEqual({ inicio: '2026-12-23', fim: '2026-12-23' })
    expect(periodoDe('mes', HOJE)).toEqual({ filtro: { inicio: '2026-12-01', fim: '2026-12-31' }, nome: 'em dezembro' })
    expect(periodoDe('mes_passado', HOJE)).toEqual({ filtro: { inicio: '2026-11-01', fim: '2026-11-30' }, nome: 'em novembro' })
    expect(periodoDe('ano', HOJE).filtro).toEqual({ inicio: '2026-01-01', fim: '2026-12-31' })
  })
})

describe('lucro e vendas: o mesmo número do Início', () => {
  it('lucro do mês', () => {
    const lucro = kpiLucro(entrada.vendas, { inicio: '2026-12-01', fim: '2026-12-31' }).toNumber()
    expect(lucro).toBe(1500)
    const resp = r('quanto lucrei esse mês')
    expect(resp.texto).toBe('Lucro bruto em dezembro: R$ 1.500,00, em 3 vendas.')
    expect(resp.linhas?.join(' ')).toContain('Em novembro inteiro foram R$ 500,00 de lucro bruto.')
  })
  it('lucro de hoje e de ontem', () => {
    expect(r('lucro de hoje').texto).toBe('Lucro bruto hoje: R$ 400,00, em 1 venda.')
    expect(r('quanto lucrei ontem').texto).toBe('Nenhuma venda ontem.')
  })
  it('vendas do mês', () => {
    expect(r('quanto vendi esse mês').texto).toBe('Em dezembro: 3 vendas, R$ 8.400,00 vendidos e R$ 1.500,00 de lucro bruto.')
  })
})

describe('caixa e quanto dá para gastar', () => {
  it('caixa igual ao do Resumo', () => {
    const c = caixaAtual(entrada, HOJE)!
    const resp = r('quanto tenho em caixa')
    expect(resp.texto).toBe(semNbsp(`Caixa hoje: ${c.saldo.toNumber().toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}.`))
  })
  it('sem caixa informado, pede para informar', () => {
    const resp = r('qual o saldo', { ...dados, entrada: { ...entrada, config: {} } })
    expect(resp.texto).toContain('ainda não informou')
    expect(resp.acoes?.[0]?.para).toBe('/financeiro/resumo')
  })
  it('quanto dá para gastar: o mesmo da Previsão de caixa', () => {
    const c = caixaAtual(entrada, HOJE)!
    const p = previsaoCaixa({ hoje: HOJE, saldoHoje: c.saldo.toNumber(), contasPagar: entrada.contasPagar, contasReceber: entrada.contasReceber, repasses: [], reserva: 0, vendas: entrada.vendas, estoque: [] })
    const resp = r('quanto dá para gastar hoje')
    expect(resp.texto).toContain(semNbsp(p.podeGastar.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0, minimumFractionDigits: 0 })))
    expect(resp.acoes?.map((a) => a.para)).toContain('/financeiro/resumo#previsao')
  })
})

describe('estoque', () => {
  it('conta só o que é seu; consignado à parte', () => {
    const resp = r('quantos aparelhos eu tenho')
    expect(resp.texto).toBe('Você tem 2 aparelhos seus no estoque, R$ 4.500 de custo, em média 14 dias parados.')
    expect(resp.linhas?.join(' ')).toContain('Mais 1 consignado')
  })
  it('parados há 15 dias ou mais', () => {
    const resp = r('quais estão parados')
    expect(resp.texto).toBe('1 aparelho está parado há 15 dias ou mais, somando R$ 2.000.')
    expect(resp.linhas?.[0]).toBe('IPHONE 13 128GB AZUL · 23 dias · R$ 2.000')
  })
  it('tem o modelo: lista e abre a ficha', () => {
    const resp = r('tem iphone 13 de 128')
    expect(resp.texto).toBe('Tem 1 iPhone 13 128 GB no estoque.')
    expect(resp.linhas?.[0]).toBe('IPHONE 13 128GB AZUL · bateria 89% · 23 dias')
    expect(resp.acoes?.[0]).toEqual({ rotulo: 'Abrir IPHONE 13 128GB AZUL', para: '/estoque/aparelhos', estado: { editar: '13' } })
  })
  it('não tem o modelo: diz o preço de mercado', () => {
    const resp = r('tem iphone 14 128')
    expect(resp.texto).toBe('Não tem iPhone 14 128 GB no estoque agora.')
    expect(resp.linhas?.[0]).toBe('Mercado do iPhone 14 128 GB: R$ 2.600 (mediana, 12 anúncios, lida em 20/12).')
  })
  it('preço de mercado, com e sem dado', () => {
    expect(r('quanto vale o iphone 14 128').texto).toBe('Mercado do iPhone 14 128 GB: R$ 2.600 (mediana, 12 anúncios, lida em 20/12).')
    expect(r('quanto vale o iphone 14').texto).toContain('iPhone 14 128 GB: R$ 2.600')
    expect(r('quanto vale o iphone 15 128').texto).toBe('Ainda não tenho preço de mercado do iPhone 15 128 GB na Tabela Semanal.')
    expect(r('quanto vale o iphone 14 128', { ...dados, hoje: '2027-01-20' }).texto).toContain('leitura antiga')
  })
})

describe('cadastro e venda: abre a tela preenchida, nunca grava sozinho', () => {
  it('cadastro com o formulário preenchido', () => {
    const resp = r('cadastra iphone 13 128 azul bateria 89 por 2.100')
    expect(resp.texto).toBe('Entendi: iPhone 13, 128 GB, Azul, bateria 89%, custo R$ 2.100,00.')
    expect(resp.ir).toBeUndefined()
    expect(resp.acoes?.[0]?.para).toBe('/estoque/aparelhos')
    expect(resp.acoes?.[0]?.estado).toEqual({
      novo: true,
      preenchimento: { nome: 'IPHONE 13 128GB AZUL', modelo: 'iPhone 13', cor: 'Azul', capacidade_gb: 128, bateria_saude: 89, condicao: 'seminovo', custo_compra: 2100, preco_sugerido: null },
    })
    expect(resp.linhas?.join(' ')).toContain('Falta o IMEI')
  })
  it('capacidade que não existe no modelo: avisa', () => {
    const resp = r('cadastra iphone 13 64 gb preto por 1500')
    expect(resp.linhas?.[0]).toBe('O iPhone 13 não existe com 64 GB. Confira no formulário.')
  })
  it('mostra a sobra se vender na mediana', () => {
    const resp = r('cadastra iphone 14 128 azul bateria 90 por 2.000')
    expect(resp.linhas?.join(' ')).toContain('sobram R$ 600 antes das taxas')
  })
  it('preenchimento de 1 TB', () => {
    const p = preenchimentoDoCadastro(lerCadastro(prepararFala('cadastra iphone 15 pro max 1 tera natural lacrado por 7000'))!)
    expect(p.nome).toBe('IPHONE 15 PRO MAX 1TB TITÂNIO NATURAL')
    expect(p.condicao).toBe('novo')
    expect(p.bateria_saude).toBeNull()
  })
  it('vender pelo código da Loja abre a venda daquele aparelho', () => {
    const resp = r('vender o A05')
    expect(resp.ir).toEqual({ rotulo: 'Vender IPHONE 13 128GB AZUL', para: '/vendas/nova', estado: { aparelhoId: '13' } })
  })
  it('vender algo que não está no estoque', () => {
    expect(r('vender o Z99').texto).toBe('Não achei "z99" no estoque.')
    expect(r('nova venda').ir?.para).toBe('/vendas/nova')
  })
})

describe('contas', () => {
  it('a pagar na semana, com o que está atrasado', () => {
    const resp = r('o que tenho para pagar essa semana')
    expect(resp.texto).toBe('Para pagar até 31/12: 1 conta, R$ 400,00.')
    expect(resp.linhas).toEqual(['26/12 · Aluguel · R$ 400,00', 'E em atraso: 1 conta, R$ 100,00.'])
  })
  it('atrasadas', () => {
    expect(r('contas vencidas').texto).toBe('Em atraso para pagar: 1 conta, R$ 100,00.')
  })
  it('a receber, com o nome do cliente', () => {
    const resp = r('quem me deve')
    expect(resp.texto).toBe('Para receber até 31/12: 1 conta, R$ 500,00.')
    expect(resp.linhas?.[0]).toBe('28/12 · Parcela 2 (Maria) · R$ 500,00')
  })
})

describe('telas, busca, avisos e conversa', () => {
  it('abrir tela vai direto', () => {
    expect(r('abre a previsão de caixa').ir).toEqual({ rotulo: 'Previsão de caixa', para: '/financeiro/resumo#previsao' })
    expect(r('o que devo comprar').ir?.para).toBe('/financeiro/investimentos')
  })
  it('busca usa a mesma busca do topo', () => {
    const resp = r('procura a05')
    expect(resp.texto).toBe('Achei 1 resultado com "a05".')
    expect(resp.acoes?.[0]).toMatchObject({ para: '/estoque/aparelhos', estado: { editar: '13' } })
    expect(r('procura zebra').texto).toBe('Não achei nada com "zebra".')
  })
  it('avisos: só os que pedem atenção', () => {
    const resp = r('quais os avisos')
    expect(resp.texto).toBe('2 avisos pedem atenção.')
    // Urgente vem antes de tudo, separado (em vermelho na tela); os outros na lista.
    expect(resp.urgentes).toEqual(['Conta Internet atrasada'])
    expect(resp.linhas).toEqual(['IPHONE 13 parado há 23 dias'])
  })
  it('saudação com o dia', () => {
    expect(r('oi').texto).toBe('Oi, Pedro. Hoje: 1 venda, lucro bruto de R$ 400,00. 2 avisos pedem atenção.')
  })
  it('ajuda e não entendi', () => {
    expect(r('ajuda').linhas?.length).toBeGreaterThan(5)
    const nao = r('banana com canela')
    expect(nao.texto).toBe('Não entendi essa. Toque num destes ou fale do mesmo jeito:')
    expect(nao.proximos).toHaveLength(3)
    expect(r('quanto lucrei').proximos).toContain('E no mês passado?')
  })
})
