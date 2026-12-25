import { describe, expect, it } from 'vitest'
import { acharDataFalada, acharValor, interpretarComando, resolverData, type Comando } from './jarvisFala'

const cmd = (t: string, anterior?: Comando) => interpretarComando(t, true, anterior)

describe('JARVIS completo: entende os pedidos novos', () => {
  it('resumo do dia', () => {
    expect(cmd('resumo do dia').tipo).toBe('resumo_dia')
    expect(cmd('o que eu tenho que fazer hoje').tipo).toBe('resumo_dia')
    expect(cmd('como está a loja?').tipo).toBe('resumo_dia')
    expect(cmd('quais são os avisos?').tipo).toBe('avisos')
  })
  it('decisão de compra', () => {
    expect(cmd('vale a pena comprar um iphone 13 128 por 2000 bateria 88?')).toMatchObject({ tipo: 'decidir_compra', capacidadeGb: 128, preco: 2000, bateria: 88 })
    expect(cmd('compensa pagar 2.400 num iPhone 14 de 128?')).toMatchObject({ tipo: 'decidir_compra', capacidadeGb: 128, preco: 2400 })
    const c = cmd('vale a pena comprar iphone 13 256 por dois mil e duzentos')
    expect(c).toMatchObject({ tipo: 'decidir_compra', capacidadeGb: 256, preco: 2200 })
    expect(cmd('vale a pena comprar o que?').tipo).toBe('o_que_comprar')
  })
  it('lançar a pagar com valor e data', () => {
    expect(cmd('lança uma conta de luz de 150 pra dia 10')).toMatchObject({ tipo: 'lancar_pagar', descricao: 'Luz', valor: 150, vencimento: { tipo: 'dia', dia: 10, mes: null } })
    expect(cmd('anota boleto do fornecedor de capinhas 800 amanhã')).toMatchObject({ tipo: 'lancar_pagar', descricao: 'Fornecedor de capinhas', valor: 800, vencimento: { tipo: 'daqui', dias: 1 } })
    expect(cmd('registra despesa internet 120 dia 5 de janeiro')).toMatchObject({ tipo: 'lancar_pagar', descricao: 'Internet', valor: 120, vencimento: { tipo: 'dia', dia: 5, mes: 1 } })
  })
  it('lançar a receber', () => {
    expect(cmd('o João vai me pagar 300 dia 15')).toMatchObject({ tipo: 'lancar_receber', quem: 'João', valor: 300, vencimento: { tipo: 'dia', dia: 15 } })
    expect(cmd('a maria me deve 500 do iphone 13')).toMatchObject({ tipo: 'lancar_receber', quem: 'Maria', valor: 500, descricao: 'Iphone 13' })
  })
  it('marcar paga e recebida', () => {
    expect(cmd('marca o aluguel como pago')).toMatchObject({ tipo: 'marcar_paga', termo: 'aluguel' })
    expect(cmd('já paguei a internet')).toMatchObject({ tipo: 'marcar_paga', termo: 'internet' })
    expect(cmd('o carlos me pagou')).toMatchObject({ tipo: 'marcar_recebida', termo: 'carlos' })
    expect(cmd('recebi do Carlos')).toMatchObject({ tipo: 'marcar_recebida', termo: 'carlos' })
  })
  it('retirada', () => {
    expect(cmd('tira 500 pra mim')).toMatchObject({ tipo: 'retirada', valor: 500 })
    expect(cmd('faz uma retirada de 300 de pro labore')).toMatchObject({ tipo: 'retirada', valor: 300, motivo: 'Pró-labore' })
  })
  it('preço do anúncio', () => {
    expect(cmd('muda o preço do A10 para 5.290')).toMatchObject({ tipo: 'mudar_preco', codigo: 'A10', preco: 5290 })
    expect(cmd('baixa o a05 pra 2190')).toMatchObject({ tipo: 'mudar_preco', codigo: 'A05', preco: 2190 })
  })
  it('mensagens', () => {
    expect(cmd('escreve uma mensagem do A10')).toMatchObject({ tipo: 'mensagem_anuncio', termo: 'A10' })
    expect(cmd('faz um texto pro iphone 13 128')).toMatchObject({ tipo: 'mensagem_anuncio', termo: 'iphone-13|128' })
    expect(cmd('cobra o Carlos')).toMatchObject({ tipo: 'mensagem_cobranca', termo: 'carlos' })
    expect(cmd('escreve uma mensagem cobrando a Bia')).toMatchObject({ tipo: 'mensagem_cobranca', termo: 'bia' })
  })
  it('investimento', () => {
    expect(cmd('qual modelo dá mais retorno?').tipo).toBe('retorno_modelos')
    expect(cmd('se eu investir 5 mil, quanto volta?')).toMatchObject({ tipo: 'investir', valor: 5000, modelo: null })
    expect(cmd('e se eu colocar 4000 em iphone 13 128?')).toMatchObject({ tipo: 'investir', valor: 4000, capacidadeGb: 128 })
    expect(cmd('divide o lucro do mês')).toMatchObject({ tipo: 'dividir_lucro', periodo: 'mes' })
    expect(cmd('quanto posso investir?').tipo).toBe('pode_gastar')
  })
  it('lembra da pergunta anterior', () => {
    const lucro = cmd('quanto lucrei esse mês?')
    expect(cmd('e no mês passado?', lucro)).toMatchObject({ tipo: 'lucro', periodo: 'mes_passado' })
    expect(cmd('e hoje?', lucro)).toMatchObject({ tipo: 'lucro', periodo: 'hoje' })
    const dec = cmd('vale a pena comprar iphone 13 128 por 2000')
    expect(cmd('e por 1800?', dec)).toMatchObject({ tipo: 'decidir_compra', capacidadeGb: 128, preco: 1800 })
    expect(cmd('e o 256?', dec)).toMatchObject({ tipo: 'decidir_compra', capacidadeGb: 256, preco: 2000 })
    const tem = cmd('tem iphone 13 de 128?')
    expect(cmd('e o 14?', tem)).toMatchObject({ tipo: 'tem_modelo', capacidadeGb: null })
    expect(cmd('e no mês passado?').tipo).not.toBe('lucro')
  })
  it('os comandos antigos continuam', () => {
    expect(cmd('quanto lucrei esse mês?').tipo).toBe('lucro')
    expect(cmd('cadastra iphone 13 128 azul bateria 89 por 2100').tipo).toBe('cadastrar')
    expect(cmd('comprei um iphone 13 por 2000').tipo).toBe('cadastrar')
    expect(cmd('o que tenho para pagar essa semana').tipo).toBe('pagar')
    expect(cmd('vender o A05').tipo).toBe('vender')
    expect(cmd('quanto vale o iphone 14 128').tipo).toBe('mercado')
  })
})

describe('valores e datas falados', () => {
  it('acha o valor', () => {
    expect(acharValor('conta de luz de 150 pra dia 10')?.valor).toBe(150)
    expect(acharValor('5 mil')?.valor).toBe(5000)
    expect(acharValor('r$ 1.200,50')?.valor).toBe(1200.5)
  })
  it('acha e resolve a data', () => {
    expect(acharDataFalada('pra dia 10')?.valor).toEqual({ tipo: 'dia', dia: 10, mes: null })
    expect(resolverData({ tipo: 'dia', dia: 10, mes: null }, '2026-12-25')).toBe('2027-01-10')
    expect(resolverData({ tipo: 'dia', dia: 28, mes: null }, '2026-12-25')).toBe('2026-12-28')
    expect(resolverData({ tipo: 'dia', dia: 31, mes: null }, '2027-02-05')).toBe('2027-02-28')
    expect(resolverData({ tipo: 'dia', dia: 5, mes: 1 }, '2026-12-25')).toBe('2027-01-05')
    expect(resolverData({ tipo: 'daqui', dias: 1 }, '2026-12-31')).toBe('2027-01-01')
  })
})

import { lerAnuncioDoPrint } from './jarvisFala'
describe('print de anúncio', () => {
  it('tira modelo, capacidade, bateria e preço do texto lido', () => {
    const lido = 'Marketplace\niPhone 13 128GB Azul\nR$ 2.100\nImperatriz, MA\nBateria 88% sem marcas, nunca aberto'
    expect(lerAnuncioDoPrint(lido)).toMatchObject({ tipo: 'decidir_compra', capacidadeGb: 128, preco: 2100, bateria: 88 })
    expect(lerAnuncioDoPrint('Vendo iPhone 14 Pro 256 gb saúde da bateria 91% valor 3.900')).toMatchObject({ capacidadeGb: 256, preco: 3900, bateria: 91 })
    expect(lerAnuncioDoPrint('Bicicleta aro 29 R$ 900')).toBeNull()
  })
})
