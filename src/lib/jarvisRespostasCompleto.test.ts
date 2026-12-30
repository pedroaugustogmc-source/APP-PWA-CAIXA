import { describe, expect, it } from 'vitest'
import { responder, type DadosJarvis } from './jarvisRespostas'
import { interpretarComando, type Comando } from './jarvisFala'
import { caixaAtual, type EntradaFinanceiro } from './resumoFinanceiro'
import { mensagemAnuncio, mensagemCobranca, reaisMensagem, linkWhatsapp } from './jarvisMensagens'
import type { Aparelho, ContaPagar, ContaReceber, VendaCompleta } from '../types/domain'

const HOJE = '2026-12-25'
const semNbsp = <T,>(v: T): T => JSON.parse(JSON.stringify(v).replace(/\u00a0/g, ' ')) as T

function aparelho(id: string, extra: Partial<Aparelho>): Aparelho {
  return { id, nome: `IPHONE ${id}`, modelo: '', condicao: 'seminovo', custo_compra: 0, custos_extras: [], data_compra: '2026-12-10', status: 'em_estoque', ...extra } as unknown as Aparelho
}
const ap13 = aparelho('13', { nome: 'IPHONE 13 128GB AZUL', modelo: 'iPhone 13', capacidade_gb: 128, custo_compra: 2000 })
const ap15 = aparelho('15', { nome: 'IPHONE 15 PRO MAX 256GB', modelo: 'iPhone 15 Pro Max', capacidade_gb: 256, custo_compra: 4800 })

function venda(id: string, data: string, preco: number, custo: number): VendaCompleta {
  return {
    id, user_id: 'u', loja_id: 'l', vendedor_user_id: 'u', cliente_id: null, cliente_nome: null, cliente_contato: null,
    status: 'concluida', comissao_vendedor_pct: null, comissao_vendedor_valor: 0, observacoes: null, data_venda: data, created_at: '', updated_at: '',
    itens: [{ id: `i${id}`, venda_id: id, user_id: 'u', loja_id: 'l', aparelho_id: `v${id}`, acessorio_id: null, quantidade: 1, preco_unitario: preco, custo_unitario_snapshot: custo, created_at: '' }],
    pagamentos: [{ id: `p${id}`, venda_id: id, user_id: 'u', loja_id: 'l', forma: 'pix', valor: preco, parcelas: 1, taxa_pct: 0, taxa_valor: 0, created_at: '' }],
    tradeIn: null,
  } as unknown as VendaCompleta
}
const pagar = (id: string, valor: number, vence: string): ContaPagar => ({ id, user_id: 'u', loja_id: 'l', fornecedor_id: null, descricao: id, categoria: null, valor, data_vencimento: vence, data_pagamento: null, status: 'pendente', recorrente: false, observacoes: null, created_at: '' }) as ContaPagar
const receber = (id: string, valor: number, vence: string, cliente: string, contato: string | null = null): ContaReceber =>
  ({ id, user_id: 'u', loja_id: 'l', venda_id: null, cliente_nome: cliente, cliente_contato: contato, descricao: id, valor, data_vencimento: vence, data_recebimento: null, status: 'pendente', recorrente: false, observacoes: null, created_at: '' }) as unknown as ContaReceber

const entrada: EntradaFinanceiro = {
  vendas: [venda('1', HOJE, 2600, 2100), venda('2', '2026-12-21', 2500, 2000)],
  contasPagar: [pagar('Aluguel da sala', 800, '2026-12-22'), pagar('Internet', 100, HOJE), pagar('Aluguel do depósito', 300, '2027-01-05')],
  contasReceber: [receber('Parcela do iPhone 13', 400, '2026-12-20', 'Carlos Souza', '(99) 98123-4567'), receber('Comissão', 200, '2026-12-30', 'Loja do Zé')],
  aparelhos: [ap13, ap15],
  retiradas: [],
  config: { caixa_inicial: 20000, caixa_inicial_data: '2026-12-01', divisao_reinvestir_pct: 50, divisao_bezerros_pct: 30, divisao_pessoal_pct: 20 } as EntradaFinanceiro['config'],
}

const dados: DadosJarvis = {
  hoje: HOJE,
  entrada,
  estoquePrevisto: [],
  repasses: [],
  precos: [{ modelo_slug: 'iphone-13', capacidade_gb: 128, mediana_centavos: 260000, amostras: 10, referencia_loja_centavos: null, lido_em: '2026-12-20' }],
  avisos: [
    { titulo: 'Conta Aluguel da sala atrasada', nivel: 'urgente' },
    { titulo: 'IPHONE 13 parado há 15 dias', nivel: 'atencao' },
  ],
  itensBusca: [],
  lucroMinimo: 250,
  anuncios: [
    { id: 'va10', aparelho_id: '15', codigo: 'A10', modelo_slug: 'iphone-15-pro-max', capacidade_gb: 256, cor: 'Titânio natural', condicao: 'seminovo', bateria_saude: 97, estado: 'impecavel', detalhe_estado: 'sem marcas', preco_centavos: 539000, status: 'disponivel', garantia_texto: null },
    { id: 'va02', aparelho_id: null, codigo: 'A02', modelo_slug: 'iphone-14', capacidade_gb: 128, cor: 'A conferir', condicao: 'lacrado', bateria_saude: null, estado: null, detalhe_estado: null, preco_centavos: null, status: 'rascunho', garantia_texto: null },
  ],
}

let anterior: Comando | null = null
const r = (frase: string, d: DadosJarvis = dados) => {
  const c = interpretarComando(frase, true, anterior)
  anterior = c
  return semNbsp(responder(c, d))
}

describe('resumo do dia', () => {
  it('urgente primeiro, depois os números e o que vence', () => {
    const x = r('resumo do dia')
    expect(x.texto).toBe('Pedro, 1 coisa urgente primeiro.')
    expect(x.urgentes).toEqual(['Conta Aluguel da sala atrasada'])
    expect(x.cartoes?.map((c) => c.rotulo)).toEqual(['Lucro hoje', 'Lucro na semana', 'Caixa', 'Dá para gastar'])
    expect(x.cartoes?.[0]).toMatchObject({ valor: 'R$ 500,00', detalhe: '1 venda', tom: 'bom' })
    expect(x.cartoes?.[1]?.valor).toBe('R$ 1.000,00')
    expect(x.linhas).toEqual(expect.arrayContaining(['Pagar hoje: 1 conta, R$ 100,00.', 'Em atraso para pagar: 1 conta, R$ 800,00.', 'Atrasado para receber: 1 entrada, R$ 400,00.', 'IPHONE 13 parado há 15 dias']))
  })
})

describe('decisão de compra', () => {
  it('compra, negocia e não compra com a conta do lucro', () => {
    const c = r('vale a pena comprar iphone 13 128 por 2000 bateria 88?')
    expect(c.texto).toBe('Compra o iPhone 13 128 GB. Pagando R$ 2.000, sobram R$ 522,00 de lucro líquido.')
    expect(c.cartoes?.[1]).toMatchObject({ rotulo: 'Pague no máximo', valor: 'R$ 2.250' })
    expect(c.cartoes?.[2]).toMatchObject({ rotulo: 'Vende por', valor: 'R$ 2.600', detalhe: 'anúncios de Imperatriz' })
    expect(c.cartoes?.[0]).toMatchObject({ valor: 'Compra', tom: 'bom' })
    expect(c.linhas).toContain('Conta: R$ 2.600 − 3% de taxa − R$ 0 de extras − R$ 2.000 = R$ 522,00.')
    expect(c.linhas).toContain('Antes de pagar: teste pessoalmente, IMEI na Anatel e iCloud desligado.')
    const n = r('e por 2400?')
    expect(n.texto).toBe('Negocia o iPhone 13 128 GB até R$ 2.250. Pagando R$ 2.400, sobram R$ 122,00.')
    expect(n.cartoes?.[0]).toMatchObject({ valor: 'Negocia até R$ 2.250', tom: 'alerta' })
    const nao = r('e por 2.700?')
    expect(nao.texto).toBe('Não compra o iPhone 13 128 GB por R$ 2.700.')
    const bat = r('vale a pena comprar iphone 13 128 por 2000 bateria 76')
    expect(bat.texto.startsWith('Negocia')).toBe(true)
    expect(bat.linhas?.some((l) => l.startsWith('Bateria em 76%'))).toBe(true)
    const sem = r('vale a pena comprar iphone 11 64 por 900')
    expect(sem.texto).toBe('Não consigo decidir o iPhone 11 64 GB.')
  })
  it('regra dos 30% do caixa', () => {
    const pouco: DadosJarvis = { ...dados, entrada: { ...entrada, config: { ...entrada.config, caixa_inicial: 4000 } } }
    const caixa = caixaAtual(pouco.entrada, HOJE)!.saldo.toNumber()
    expect(caixa).toBeGreaterThan(0)
    expect(caixa).toBeLessThan(6600)
    const x = r('vale a pena comprar iphone 13 128 por 2000', pouco)
    expect(x.texto.startsWith('Não compra')).toBe(true)
    expect(x.linhas?.some((l) => l.includes('regra de 30% do caixa'))).toBe(true)
    const negativo: DadosJarvis = { ...dados, entrada: { ...entrada, config: { ...entrada.config, caixa_inicial: 100 } } }
    const y = r('vale a pena comprar iphone 13 128 por 2000', negativo)
    expect(y.texto.startsWith('Não compra')).toBe(true)
    expect(y.linhas).toContain('Seu caixa está zerado ou negativo: não dá para comprar agora.')
  })
})

describe('investimento', () => {
  it('qual modelo dá mais retorno e simulação', () => {
    const rank = r('qual modelo dá mais retorno?')
    expect(rank.texto.startsWith('O que mais devolve por real investido é o iPhone 13 128 GB')).toBe(true)
    expect(rank.grafico?.sufixo).toBe('%')
    expect(rank.linhas?.at(-1)).toBe('Conta feita com os números da sua loja. Não é recomendação de aplicação financeira.')
    const sim = r('se eu investir 5 mil, quanto volta?')
    expect(sim.texto).toMatch(/^Com R\$ 5\.000: 2× iPhone 13 128 GB\. Lucro esperado de R\$ 1\.044 por giro/)
    expect(sim.cartoes?.map((c) => `${c.rotulo}=${c.valor}`)).toEqual(['Investido=R$ 4.000', 'Lucro por giro=R$ 1.044', expect.stringMatching(/^Giro=\d+ dias$/), 'Sobra=R$ 1.000'])
    const pouco = r('se eu colocar 500 em iphone 13 128')
    expect(pouco.texto).toBe('Com R$ 500 não dá para comprar o iPhone 13 128 GB com lucro pela conta.')
  })
  it('divide o lucro pelas porcentagens', () => {
    const x = r('divide o lucro do mês')
    // bezerros saiu (30/12/2026): a % antiga volta para reinvestir
    expect(x.cartoes?.map((c) => c.rotulo)).toEqual(['Reinvestir na loja', 'Seu salário'])
    expect(x.cartoes?.map((c) => c.detalhe)).toEqual(['80%', '20%'])
  })
  it('"meu salário" responde quanto pode tirar', () => {
    const x = r('qual meu salario')
    expect(x.texto).toMatch(/Seu salário|Ainda não há mês fechado/)
  })
})

describe('ações com confirmar', () => {
  it('lançar a pagar e a receber', () => {
    const p = r('lança uma conta de luz de 150 pra dia 10')
    expect(p.confirmar).toMatchObject({ titulo: 'Lançar conta a pagar', acao: { tipo: 'conta_pagar', descricao: 'Luz', valor: 150, vencimento: '2027-01-10' }, campos: [['Conta', 'Luz'], ['Valor', 'R$ 150,00'], ['Vence', '10/01/2027']] })
    const sem = r('lança conta de água 90')
    expect(sem.confirmar?.acao).toMatchObject({ descricao: 'Água', vencimento: HOJE })
    expect(sem.linhas).toEqual(['Sem data: coloquei para hoje. Se não for, cancele e fale o dia.'])
    expect(r('lança conta de luz').texto).toBe('Qual o valor de luz? Fale assim: lança conta de luz de 150 pra dia 10.')
    const rec = r('o João vai me pagar 300 dia 28')
    expect(rec.confirmar?.acao).toEqual({ tipo: 'conta_receber', quem: 'João', descricao: 'Entrada avulsa', valor: 300, vencimento: '2026-12-28' })
  })
  it('marcar paga e recebida acha a conta certa', () => {
    const p = r('marca o aluguel como pago')
    expect(p.confirmar?.acao).toEqual({ tipo: 'marcar_paga', id: 'Aluguel da sala', descricao: 'Aluguel da sala' })
    expect(p.linhas).toEqual(['Tem mais 1 pendente com esse nome; esta é a que vence primeiro.'])
    const rc = r('o carlos me pagou')
    expect(rc.confirmar?.acao).toMatchObject({ tipo: 'marcar_recebida', id: 'Parcela do iPhone 13' })
    expect(r('paguei a academia').texto).toBe('Não achei conta pendente com "academia".')
  })
  it('retirada mostra como fica o caixa', () => {
    const x = r('tira 500 pra mim')
    expect(x.confirmar?.acao).toEqual({ tipo: 'retirada', valor: 500, descricao: null })
    const caixa = caixaAtual(entrada, HOJE)!.saldo.toNumber()
    expect(x.linhas?.[0]).toBe(`O caixa fica em ${(caixa - 500).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\u00a0/g, ' ')}.`)
  })
  it('preço do anúncio com o lucro', () => {
    const x = r('muda o preço do A10 para 5.290')
    expect(x.confirmar?.acao).toEqual({ tipo: 'preco', id: 'va10', codigo: 'A10', centavos: 529000 })
    expect(x.confirmar?.campos).toEqual([['Anúncio', 'A10 · iPhone 15 Pro Max de 256 GB'], ['Preço atual', 'R$ 5.390,00'], ['Preço novo', 'R$ 5.290,00'], ['Lucro no preço novo', 'R$ 331,30']])
    expect(x.linhas).toBeUndefined()
    expect(r('baixa o A10 pra 4.900').linhas).toEqual(['Fica abaixo do seu lucro mínimo de R$ 250.'])
    expect(r('muda o preço do A99 para 3000').texto).toBe('Não achei o anúncio A99 à venda.')
  })
})

describe('mensagens no jeito do Pedro', () => {
  it('anúncio, outra versão e cobrança com WhatsApp', () => {
    const a = r('escreve uma mensagem do A10')
    expect(a.mensagem?.texto).toBe('Tenho aqui um iPhone 15 Pro Max de 256 GB, titânio natural, bateria em 97%. Sem marcas. Sai por R$ 5.390. Quer ver mais foto ou vídeo?')
    const b = r('outra')
    expect(b.mensagem?.texto).not.toBe(a.mensagem?.texto)
    expect(b.mensagem?.texto).toContain('R$ 5.390')
    const c = r('cobra o Carlos')
    expect(c.mensagem?.texto).toBe('Oi, Carlos, tudo bem? Passando pra lembrar da parcela do iPhone 13 de R$ 400, que venceu dia 20/12. Consegue ver pra mim hoje?')
    expect(c.mensagem?.whatsapp.startsWith('https://wa.me/5599981234567?text=')).toBe(true)
    expect(r('cobra a Fernanda').texto).toBe('Não achei nada pendente de "fernanda" em A receber.')
  })
  it('regras do texto', () => {
    expect(reaisMensagem(2590)).toBe('R$ 2.590')
    expect(reaisMensagem(2590.5)).toBe('R$ 2.590,50')
    const lacrado = mensagemAnuncio({ ...dados.anuncios![1]!, preco_centavos: 459000 }, 0)
    expect(lacrado).toBe('Tenho iPhone 14 de 128 GB lacrado. Sai por R$ 4.590. Se quiser, te mando foto da caixa.')
    for (let v = 0; v < 3; v++) {
      const t = mensagemAnuncio(dados.anuncios![0]!, v)
      expect(t).not.toMatch(/garantia/i)
      expect(t).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u)
    }
    const g = mensagemAnuncio({ ...dados.anuncios![0]!, garantia_texto: '90 dias da loja' }, 0)
    expect(g).toContain('Garantia: 90 dias da loja.')
    expect(mensagemCobranca({ cliente_nome: 'Ana Maria', descricao: 'Entrada avulsa', valor: 150, data_vencimento: '2026-12-28' }, HOJE)).toBe('Oi, Ana, tudo certo? Só lembrando que dia 28/12 vence a parcela, R$ 150.')
    expect(linkWhatsapp('oi tudo bem')).toBe('https://wa.me/?text=oi%20tudo%20bem')
  })
})
