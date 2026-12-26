import { describe, expect, it } from 'vitest'
import { responder, exemplosParecidos, type DadosJarvis } from './jarvisRespostas'
import { epocaDoAno, linhasDeMercado, orientar, MAXIMO_PASSOS } from './jarvisOrientar'
import { interpretarComando, type Comando } from './jarvisFala'
import { type EntradaFinanceiro } from './resumoFinanceiro'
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


const r = (frase: string, d: DadosJarvis = dados) => semNbsp(responder(interpretarComando(frase, true, null) as Comando, d))
const comHistorico = (d: DadosJarvis): DadosJarvis => ({
  ...d,
  precos: [
    { modelo_slug: 'iphone-13', capacidade_gb: 128, mediana_centavos: 210000, amostras: 10, referencia_loja_centavos: null, lido_em: '2026-12-22' },
    { modelo_slug: 'iphone-15-pro-max', capacidade_gb: 256, mediana_centavos: 480000, amostras: 8, referencia_loja_centavos: null, lido_em: '2026-12-22' },
  ],
  historico: [
    { modelo_slug: 'iphone-15-pro-max', capacidade_gb: 256, mediana_centavos: 480000, lido_em: '2026-12-22' },
    { modelo_slug: 'iphone-15-pro-max', capacidade_gb: 256, mediana_centavos: 510000, lido_em: '2026-12-15' },
    { modelo_slug: 'iphone-13', capacidade_gb: 128, mediana_centavos: 210000, lido_em: '2026-12-22' },
    { modelo_slug: 'iphone-13', capacidade_gb: 128, mediana_centavos: 215000, lido_em: '2026-12-15' },
  ],
})

describe('JARVIS orienta (mercado, tarefas agendadas e plataforma)', () => {
  it('no máximo 3 ações, na ordem do lucro: capital primeiro', () => {
    const o = orientar(semNbsp(dados))
    expect(o.passos.length).toBeLessThanOrEqual(MAXIMO_PASSOS)
    expect(o.passos[0]!.id).toBe('pagar-atrasadas')
    expect(o.passos[0]!.titulo).toBe('Pague Aluguel da sala (R$ 800)')
    expect(o.passos[0]!.acao?.para).toBe('/financeiro/pagar')
    expect(o.passos.map((p) => p.id)).toContain('receber-atrasado')
    const cobra = o.passos.find((p) => p.id === 'receber-atrasado')!
    expect(cobra.pergunta).toBe('cobra o Carlos')
    expect(o.depois).toBeGreaterThan(0)
  })
  it('anúncio acima do mercado atual vira "baixe para", sem passar do lucro mínimo', () => {
    const d = comHistorico({ ...dados, entrada: { ...entrada, contasPagar: [], contasReceber: [] } })
    const o = orientar(semNbsp(d))
    const p = o.passos.find((x) => x.id === 'preco-A10')!
    expect(p).toBeTruthy()
    // custo 4.800 → piso 4.800 / 0,97 + 250 = 5.198,45 → 5.200 (o mercado de 4.800 comeria o lucro)
    expect(p.titulo).toBe('Baixe o A10 para R$ 5.200')
    expect(p.porque).toContain('mercado de Imperatriz em R$ 4.800 (Tabela Semanal de 22/12, caiu R$ 300 desde 15/12)')
    expect(p.pergunta).toBe('muda o preço do A10 para 5200')
  })
  it('mercado e época no contexto', () => {
    const d = comHistorico(dados)
    expect(linhasDeMercado(semNbsp(d))).toEqual(['iPhone 15 Pro Max 256 GB caiu R$ 300 na Tabela Semanal de 22/12 (R$ 5.100 → R$ 4.800).'])
    expect(epocaDoAno('2026-12-25')).toMatch(/^Fim de ano/)
    expect(epocaDoAno('2027-01-10')).toMatch(/^Começo de ano/)
    expect(epocaDoAno('2027-09-01')).toMatch(/iPhone novo/)
    expect(epocaDoAno('2027-07-01')).toBeNull()
    const o = orientar(semNbsp(d))
    expect(o.contexto[0]).toMatch(/^Fim de ano/)
  })
  it('sem caixa informado, a primeira coisa é informar o caixa', () => {
    const d: DadosJarvis = { ...dados, entrada: { ...entrada, contasPagar: [], contasReceber: [], config: {} as EntradaFinanceiro['config'] } }
    const o = orientar(semNbsp(d))
    expect(o.passos[0]).toMatchObject({ id: 'caixa', acao: { para: '/financeiro/resumo' } })
  })
  it('tabela velha e domingo (tarefas agendadas)', () => {
    const domingo = '2026-12-27'
    const d: DadosJarvis = { ...dados, hoje: domingo, entrada: { ...entrada, contasPagar: [], contasReceber: [] }, anuncios: [] }
    const ids = orientar(semNbsp(d)).passos.map((p) => p.id)
    expect(ids).toContain('domingo')
    const velha: DadosJarvis = { ...d, hoje: '2027-01-10', entrada: { ...d.entrada, aparelhos: [], vendas: [] } }
    expect(orientar(semNbsp(velha)).passos.map((p) => p.id)).toContain('tabela')
  })
  it('"o que eu faço agora?" responde com as ações e o resumo do dia também traz', () => {
    const x = r('o que eu faço agora?')
    expect(x.texto).toBe('Pedro, o que eu faria agora, na ordem do que mais mexe no seu lucro:')
    expect(x.passos?.length).toBeGreaterThan(0)
    expect(x.falar).toMatch(/^Primeiro: /)
    expect(x.proximos?.length).toBeGreaterThan(0)
    const resumo = r('resumo do dia')
    expect(resumo.passos?.[0]?.id).toBe('pagar-atrasadas')
    expect(resumo.falar).toContain('O que eu faria primeiro: Pague Aluguel da sala')
  })
  it('quando não entende, mostra como pedir com os exemplos mais parecidos', () => {
    expect(exemplosParecidos('quanto eu lucrei de lucro')[0]).toBe('Quanto lucrei esse mês?')
    expect(exemplosParecidos('xyz abc')).toEqual(['O que eu faço agora?', 'Quanto lucrei esse mês?', 'Quanto dá para gastar hoje?'])
  })
})
