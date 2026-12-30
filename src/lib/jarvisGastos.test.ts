import { describe, expect, it } from 'vitest'
import { responder, type DadosJarvis } from './jarvisRespostas'
import { acharTela, interpretarComando, resolverDataPassada } from './jarvisFala'
import type { EntradaFinanceiro } from './resumoFinanceiro'
import type { ContaPagar, VendaCompleta } from '../types/domain'

// O JARVIS controla os Gastos (pedido do Pedro, 26/12/2026): lança com "Confirmar" e responde quanto gastou.
const HOJE = '2026-12-30'
const semNbsp = (t: string) => t.replace(/\u00a0/g, ' ')
const g = (id: string, descricao: string, categoria: string | null, valor: number, pago: string | null, extra: Partial<ContaPagar> = {}) =>
  ({ id, user_id: 'u', loja_id: 'l', fornecedor_id: null, descricao, categoria, valor, data_vencimento: pago ?? '2027-01-05', data_pagamento: pago, status: pago ? 'quitada' : 'pendente', recorrente: false, observacoes: null, created_at: '', updated_at: '', forma_pagamento: 'pix', ...extra }) as ContaPagar
const venda = (id: string, data: string, status = 'concluida') =>
  ({ id, status, data_venda: data, itens: [], pagamentos: [], tradeIn: null }) as unknown as VendaCompleta

const entrada: EntradaFinanceiro = {
  vendas: [venda('1', '2026-12-03'), venda('2', '2026-12-10'), venda('3', '2026-12-20'), venda('4', '2026-12-28'), venda('5', '2026-12-29', 'cancelada'), venda('6', '2026-11-15')],
  contasPagar: [
    g('g1', 'Impulsionar post', 'Anúncios', 450, '2026-12-05'),
    g('g2', 'Gasolina da entrega', 'Transporte e entrega', 60, '2026-12-29'),
    g('g3', 'Internet', 'Internet', 100, '2026-12-10'),
    g('g4', 'Caixas', 'Embalagem e brinde', 40, '2026-11-20'),
    g('g5', 'Anúncio de novembro', 'Anúncios', 150, '2026-11-08'),
    g('p1', 'Contador', 'Contador e impostos', 200, null, { data_vencimento: '2027-01-10' }),
  ],
  contasReceber: [],
  aparelhos: [],
  retiradas: [],
  config: {} as EntradaFinanceiro['config'],
}
const dados: DadosJarvis = { hoje: HOJE, entrada, estoquePrevisto: [], repasses: [], precos: [], avisos: [], itensBusca: [], orcamentos: { Anúncios: 500 } }
const r = (frase: string, anterior: ReturnType<typeof interpretarComando> | null = null) => {
  const c = interpretarComando(frase, true, anterior)
  return { c, resp: responder(c, dados) }
}

describe('JARVIS lança gasto', () => {
  it('"gastei 60 de gasolina": confere antes de lançar, como já pago hoje', () => {
    const { c, resp } = r('gastei 35 de gasolina')
    expect(c).toMatchObject({ tipo: 'gasto', valor: 35, descricao: 'Gasolina', categoria: 'Transporte e entrega', forma: null, quando: null })
    expect(resp.confirmar?.titulo).toBe('Lançar gasto')
    expect(resp.confirmar?.acao).toEqual({ tipo: 'gasto', valor: 35, categoria: 'Transporte e entrega', descricao: 'Gasolina', forma: null, data: HOJE })
    expect(resp.confirmar?.campos.map((x) => semNbsp(x.join(': ')))).toEqual(['Valor: R$ 35,00', 'Em quê: Transporte e entrega', 'O que foi: Gasolina', 'Como pagou: Não informado', 'Data: 30/12/2026'])
    expect(resp.acoes?.[0]?.para).toBe('/financeiro/gastos')
  })

  it('forma de pagamento, ontem e grafia original', () => {
    const { c, resp } = r('paguei 25 no Uber até o cliente ontem no pix')
    expect(c).toMatchObject({ tipo: 'gasto', valor: 25, descricao: 'Uber até o cliente', categoria: 'Transporte e entrega', forma: 'pix' })
    expect(resp.confirmar?.acao).toMatchObject({ data: '2026-12-29', forma: 'pix' })
  })

  it('"lança um gasto de 120 de embalagem no débito"', () => {
    const { c } = r('lança um gasto de 120 de embalagem no débito')
    expect(c).toMatchObject({ tipo: 'gasto', valor: 120, categoria: 'Embalagem e brinde', forma: 'debito' })
  })

  it('"gastei 2 mil em anúncio dia 28": dia que já passou é deste mês', () => {
    const { c, resp } = r('gastei 2 mil em anúncio dia 28')
    expect(c).toMatchObject({ tipo: 'gasto', valor: 2000, categoria: 'Anúncios' })
    expect(resp.confirmar?.acao).toMatchObject({ data: '2026-12-28' })
    expect(semNbsp(resp.linhas?.join(' ') ?? '')).toMatch(/Anúncios passa do orçamento de dezembro: R\$ 2\.450,00 de R\$ 500,00/)
  })

  it('sem valor: pergunta', () => {
    const { c, resp } = r('lança um gasto de gasolina')
    expect(c.tipo).toBe('gasto')
    expect(resp.texto).toMatch(/Quanto foi o gasto/)
    expect(resp.confirmar).toBeUndefined()
  })

  it('sem descrição: vai para Outros e avisa', () => {
    const { resp } = r('gastei 80')
    expect(resp.confirmar?.acao).toMatchObject({ categoria: 'Outros', descricao: 'Outros' })
    expect(resp.linhas?.[0]).toMatch(/Sem descrição: coloquei em Outros/)
  })

  it('repetido: avisa o que já tem', () => {
    const { resp } = r('gastei 60 de gasolina')
    expect(semNbsp(resp.linhas?.join(' ') ?? '')).toMatch(/já tem R\$ 60,00 em Transporte e entrega no dia 29\/12 \(Gasolina da entrega\)/)
    expect(resp.confirmar).toBeDefined()
  })

  it('conta pendente com o mesmo valor: oferece marcar como paga (não duplica)', () => {
    const { resp } = r('paguei 200 do contador')
    expect(resp.confirmar?.titulo).toBe('Marcar como paga')
    expect(resp.confirmar?.acao).toEqual({ tipo: 'marcar_paga', id: 'p1', descricao: 'Contador' })
  })

  it('compra de aparelho não é gasto', () => {
    const { resp } = r('gastei 2100 num iphone 13 128')
    expect(resp.confirmar).toBeUndefined()
    expect(resp.texto).toMatch(/Compra de aparelho não é gasto/)
    expect(resp.acoes?.[0]?.para).toBe('/estoque/aparelhos')
  })

  it('repasse e acessório para vender vão para o lugar certo', () => {
    expect(r('gastei 900 no repasse do consignado').resp.acoes?.[0]?.para).toBe('/estoque/consignados')
    expect(r('gastei 150 em capinhas pra vender').resp.acoes?.[0]?.para).toBe('/estoque/acessorios')
  })

  it('conserto: lança, mas lembra de somar no custo do aparelho', () => {
    const { resp } = r('gastei 180 na troca de bateria')
    expect(resp.confirmar).toBeDefined()
    expect(resp.linhas?.join(' ')).toMatch(/some no custo dele/)
  })

  it('"lança uma despesa de 300 pra dia 15" continua sendo conta a pagar', () => {
    expect(r('lança uma despesa de 300 pra dia 15').c.tipo).toBe('lancar_pagar')
    expect(r('lança conta de luz de 150 pra dia 10').c.tipo).toBe('lancar_pagar')
  })

  it('"paguei a internet" (sem valor) continua marcando conta como paga', () => {
    expect(r('paguei a internet').c.tipo).toBe('marcar_paga')
  })

  it('"quanto dá para gastar hoje" continua sendo o que dá para gastar', () => {
    expect(r('quanto dá para gastar hoje?').c.tipo).toBe('pode_gastar')
  })

  it('data passada', () => {
    expect(resolverDataPassada({ tipo: 'dia', dia: 28, mes: null }, HOJE)).toBe('2026-12-28')
    expect(resolverDataPassada({ tipo: 'dia', dia: 31, mes: null }, HOJE)).toBe('2026-11-30')
    expect(resolverDataPassada({ tipo: 'dia', dia: 5, mes: 12 }, '2027-01-02')).toBe('2026-12-05')
    expect(resolverDataPassada({ tipo: 'daqui', dias: -1 }, '2027-01-01')).toBe('2026-12-31')
  })
})

describe('JARVIS responde quanto gastou', () => {
  it('"quanto gastei com anúncio em dezembro?"', () => {
    const { c, resp } = r('quanto gastei com anúncio em dezembro?')
    expect(c).toMatchObject({ tipo: 'quanto_gastei', categoria: 'Anúncios' })
    expect(semNbsp(resp.texto)).toBe('Em dezembro você gastou R$ 450,00 com Anúncios (1 lançamento). É 90% do orçamento de R$ 500,00. Em novembro: R$ 150,00.')
    expect(resp.linhas?.[0]).toMatch(/^05\/12 · Impulsionar post · R\$/)
    expect(resp.acoes?.[0]?.para).toBe('/financeiro/gastos')
  })

  it('"quanto gastei esse mês?": total, comparação, custo por venda e gráfico', () => {
    const { c, resp } = r('quanto gastei esse mês?')
    expect(c).toMatchObject({ tipo: 'quanto_gastei', categoria: null })
    expect(semNbsp(resp.texto)).toBe('Em dezembro os gastos somam R$ 610,00 em 3 lançamentos. R$ 420,00 a mais que novembro. Custo por venda: R$ 152,50 (R$ 610,00 ÷ 4 vendas).')
    expect(resp.grafico?.barras.map((b) => b.rotulo)).toEqual(['Anúncios', 'Internet e telefone', 'Transporte e entrega'])
    expect(resp.grafico?.dinheiro).toBe(true)
  })

  it('continuação: "e em novembro?" e "e com embalagem?"', () => {
    const primeiro = interpretarComando('quanto gastei esse mês?', true, null)
    const nov = r('e em novembro?', primeiro)
    expect(nov.c).toMatchObject({ tipo: 'quanto_gastei', categoria: null })
    expect(semNbsp(nov.resp.texto)).toMatch(/^Em novembro os gastos somam R\$ 190,00 em 2 lançamentos\./)
    const emb = r('e com embalagem?', nov.c)
    expect(emb.c).toMatchObject({ tipo: 'quanto_gastei', categoria: 'Embalagem e brinde' })
    expect(semNbsp(emb.resp.texto)).toMatch(/^Em novembro você gastou R\$ 40,00 com Embalagem e brinde/)
  })

  it('"custo por venda" e "meus gastos de novembro"', () => {
    expect(r('qual o custo por venda?').c.tipo).toBe('quanto_gastei')
    expect(semNbsp(r('meus gastos de novembro').resp.texto)).toMatch(/^Em novembro os gastos somam R\$ 190,00/)
  })

  it('orçamento estourado aparece em destaque', () => {
    const d2: DadosJarvis = { ...dados, orcamentos: { Anúncios: 300 } }
    const resp = responder(interpretarComando('quanto gastei esse mês', true, null), d2)
    expect(semNbsp(resp.urgentes?.[0] ?? '')).toBe('Anúncios passou do orçamento: R$ 450,00 de R$ 300,00.')
  })

  it('mês sem gasto', () => {
    expect(r('quanto gastei em março?').resp.texto).toMatch(/^Nenhum gasto lançado em março/)
  })

  it('"abre os gastos" leva à tela (só o dono)', () => {
    const c = interpretarComando('abre os gastos', true, null)
    expect(c).toMatchObject({ tipo: 'abrir', tela: { id: 'gastos', para: '/financeiro/gastos' } })
    expect(acharTela('gastos', false)).toBeNull()
  })
})

describe('JARVIS: mês saudável (30/12/2026)', () => {
  const vendaCom = (id: string, data: string, margem: number) =>
    ({ id, status: 'concluida', data_venda: data, comissao_vendedor_valor: 0, tradeIn: null, itens: [{ id: `i${id}`, aparelho_id: `a${id}`, acessorio_id: null, quantidade: 1, preco_unitario: 2000 + margem, custo_unitario_snapshot: 2000 }], pagamentos: [{ valor: 2000 + margem, taxa_pct: 0 }] }) as unknown as VendaCompleta
  const d2: DadosJarvis = {
    ...dados,
    lucroMinimo: 250,
    entrada: { ...entrada, vendas: [vendaCom('a', '2026-12-03', 400), vendaCom('b', '2026-12-15', 400), vendaCom('c', '2026-12-28', 400), vendaCom('d', '2026-12-29', 400)], config: { meta_mensal_lucro: 1000 } as EntradaFinanceiro['config'] },
  }
  const pergunta = (frase: string) => {
    const c = interpretarComando(frase, true, null)
    return { c, resp: responder(c, d2) }
  }

  it.each(['quanto preciso vender esse mês?', 'quantos aparelhos eu preciso vender?', 'qual o ponto de empate?', 'o mês vai fechar saudável?', 'quanto eu tenho que tirar esse mês?'])('"%s"', (frase) => {
    expect(pergunta(frase).c.tipo).toBe('mes_saudavel')
  })

  it('responde quanto precisa, quanto já tirou, quanto falta e quanto dá para tirar', () => {
    const { resp } = pergunta('quanto preciso vender esse mês?')
    // gastos: 610 pagos + 200 do contador (pendente até 10/01 fica fora) → 610; meta 1.000 → 1.610
    expect(semNbsp(resp.texto)).toBe('Para dezembro fechar saudável você precisa tirar R$ 1.610,00 de lucro nas vendas: R$ 610,00 de gastos + R$ 1.000,00 de lucro para você (sua meta). Já tirou R$ 1.600,00 (4 aparelhos): falta R$ 10,00, cerca de 1 aparelho em 2 dias. Dá para tirar para você agora: R$ 990,00.')
    expect(resp.cartoes?.map((x) => x.rotulo)).toEqual(['Precisa tirar', 'Já tirou', 'Pode tirar pra você'])
    expect(semNbsp(resp.linhas?.join(' | ') ?? '')).toMatch(/Lucro por aparelho: R\$ 400,00 \(margem média dos últimos 90 dias\)\. Empate: 2 aparelhos\./)
    expect(resp.acoes?.[0]?.para).toBe('/financeiro/gastos')
  })

  it('"quanto posso tirar pra mim?" começa pelo que dá para tirar', () => {
    const { c, resp } = pergunta('quanto posso tirar pra mim?')
    expect(c).toEqual({ tipo: 'mes_saudavel', pessoal: true })
    expect(semNbsp(resp.texto)).toMatch(/^Dá para tirar para você agora: R\$ 990,00\./)
  })

  it('"tira 300 pra mim" continua sendo retirada', () => {
    expect(pergunta('tira 300 pra mim').c.tipo).toBe('retirada')
  })
})

describe('JARVIS: parcelado, fixo, próximas cobranças e onde mais gasta (30/12/2026)', () => {
  it('"gastei 300 em ring light em 3x no cartão": 3 parcelas, a 1ª hoje, cobradas sozinhas', () => {
    const { c, resp } = r('gastei 300 em ring light em 3x no cartao')
    expect(c).toMatchObject({ tipo: 'gasto', valor: 300, parcelas: 3, forma: 'credito', categoria: 'Ferramentas e material de foto' })
    expect(resp.confirmar?.titulo).toBe('Lançar parcelado')
    const acao = resp.confirmar?.acao as { tipo: string; linhas: { valor: number; data_vencimento: string; status: string; cobranca_automatica: boolean }[] }
    expect(acao.tipo).toBe('gasto_planejado')
    expect(acao.linhas.map((l) => [l.valor, l.data_vencimento, l.status])).toEqual([[100, '2026-12-30', 'quitada'], [100, '2027-01-30', 'pendente'], [100, '2027-02-28', 'pendente']])
    expect(acao.linhas.every((l) => l.cobranca_automatica)).toBe(true)
  })
  it('"lança gasto internet 120 todo mês dia 10": fixo com a 1ª cobrança no próximo dia 10', () => {
    const { c, resp } = r('lanca gasto internet 120 todo mes dia 10')
    expect(c).toMatchObject({ tipo: 'gasto', valor: 120, fixo: true, categoria: 'Internet e telefone' })
    const acao = resp.confirmar?.acao as { linhas: { recorrente: boolean; data_vencimento: string; status: string }[] }
    expect(acao.linhas).toHaveLength(1)
    expect(acao.linhas[0]).toMatchObject({ recorrente: true, data_vencimento: '2027-01-10', status: 'pendente' })
  })
  it('gasto comum continua igual', () => {
    const { c } = r('gastei 60 de gasolina')
    expect(c).toMatchObject({ tipo: 'gasto', valor: 60 })
    expect((c as { parcelas?: unknown }).parcelas ?? null).toBeNull()
  })
  it('"próximas cobranças" lista o que vai ser cobrado', () => {
    const { c, resp } = r('quais as proximas cobrancas')
    expect(c.tipo).toBe('proximas_cobrancas')
    expect(semNbsp(resp.texto)).toContain('R$ 200,00')
    expect(resp.linhas?.[0]).toContain('Contador')
  })
  it('"onde mais gasto?" mostra o ranking do mês', () => {
    const { c, resp } = r('onde eu mais gasto')
    expect(c.tipo).toBe('onde_gasto')
    expect(resp.linhas?.[0]).toMatch(/^1\. Impulsionar post/)
  })
})
