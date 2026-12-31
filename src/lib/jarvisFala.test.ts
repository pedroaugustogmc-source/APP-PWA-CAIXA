import { describe, expect, it } from 'vitest'
import {
  acharBateria,
  acharCapacidade,
  acharCor,
  acharCusto,
  acharModelo,
  acharPeriodo,
  acharPrecoVenda,
  acharTela,
  interpretarComando,
  lerCadastro,
  numerosFalados,
  prepararFala,
} from './jarvisFala'
import { MODELOS_APPLE } from '../loja/lib/catalogo-apple'

const modelo = (slug: string) => MODELOS_APPLE.find((m) => m.slug === slug)!

describe('números falados', () => {
  it('troca número por extenso por algarismos', () => {
    expect(numerosFalados('dois mil e cem')).toBe('2100')
    expect(numerosFalados('bateria oitenta e nove')).toBe('bateria 89')
    expect(numerosFalados('cento e vinte e oito gigas')).toBe('128 gigas')
    expect(numerosFalados('mil e quinhentos')).toBe('1500')
    expect(numerosFalados('dois mil trezentos e cinquenta')).toBe('2350')
    expect(numerosFalados('2 mil e cem')).toBe('2100')
    expect(numerosFalados('2,5 mil')).toBe('2500')
    expect(numerosFalados('quatorze pro max')).toBe('14 pro max')
  })
  it('"um" sozinho é artigo, não número', () => {
    expect(numerosFalados('tem um 13')).toBe('tem um 13')
    expect(numerosFalados('uma semana')).toBe('uma semana')
  })
  it('prepara a frase: sem acento, iphone separado, unidade separada', () => {
    expect(prepararFala('Cadastra iPhone13 128GB azul, bateria 89%')).toBe('cadastra iphone 13 128 gb azul bateria 89 %')
    expect(prepararFala('Quanto LUCREI esse mês?')).toBe('quanto lucrei esse mes')
    expect(prepararFala('por R$ 2.100,00')).toBe('por r$ 2.100,00')
  })
})

describe('modelo, capacidade, cor, bateria e valores', () => {
  it('acha o modelo mais comprido primeiro', () => {
    expect(acharModelo(prepararFala('iphone 13 pro max 256'))?.valor.slug).toBe('iphone-13-pro-max')
    expect(acharModelo(prepararFala('iphone 13 pro 128'))?.valor.slug).toBe('iphone-13-pro')
    expect(acharModelo(prepararFala('iphone 14 plus'))?.valor.slug).toBe('iphone-14-plus')
    expect(acharModelo(prepararFala('iphone 13 mini'))?.valor.slug).toBe('iphone-13-mini')
    expect(acharModelo(prepararFala('iphone xr'))?.valor.slug).toBe('iphone-xr')
    expect(acharModelo(prepararFala('iphone 16e'))?.valor.slug).toBe('iphone-16e')
    expect(acharModelo(prepararFala('iphone se 2'))?.valor.slug).toBe('iphone-se-2')
    expect(acharModelo(prepararFala('15 pro max'))?.valor.slug).toBe('iphone-15-pro-max')
  })
  it('número sozinho só vale como modelo com artigo antes', () => {
    expect(acharModelo(prepararFala('tem um 13 de 128'))?.valor.slug).toBe('iphone-13')
    expect(acharModelo(prepararFala('quanto vale o 14'))?.valor.slug).toBe('iphone-14')
    expect(acharModelo(prepararFala('tenho 8 aparelhos'))).toBeNull()
    expect(acharModelo(prepararFala('bateria 89 por 2100'))).toBeNull()
    expect(acharModelo(prepararFala('ha 13 dias'))).toBeNull()
  })
  it('capacidade com e sem unidade, sem confundir com bateria ou preço', () => {
    expect(acharCapacidade('128 gb')?.valor).toBe(128)
    expect(acharCapacidade('256 giga')?.valor).toBe(256)
    expect(acharCapacidade('1 tera')?.valor).toBe(1024)
    expect(acharCapacidade('1 tb')?.valor).toBe(1024)
    expect(acharCapacidade('azul de 128')?.valor).toBe(128)
    expect(acharCapacidade('bateria 128')).toBeNull()
    expect(acharCapacidade('por 512')).toBeNull()
    expect(acharCapacidade('azul 89 %')).toBeNull()
  })
  it('bateria de 50 a 100', () => {
    expect(acharBateria('bateria 89')?.valor).toBe(89)
    expect(acharBateria('bateria em 91')?.valor).toBe(91)
    expect(acharBateria('saude da bateria 87')?.valor).toBe(87)
    expect(acharBateria('com 100 %')?.valor).toBe(100)
    expect(acharBateria('84 por cento')?.valor).toBe(84)
    expect(acharBateria('bateria 30')).toBeNull()
  })
  it('custo e preço de venda', () => {
    expect(acharCusto('por 2100')?.valor).toBe(2100)
    expect(acharCusto('paguei 2.100')?.valor).toBe(2100)
    expect(acharCusto('comprei por r$ 1.950,50')?.valor).toBe(1950.5)
    expect(acharCusto('custou 2400 reais')?.valor).toBe(2400)
    expect(acharCusto('de 128')).toBeNull()
    expect(acharPrecoVenda('vendo por 2800')?.valor).toBe(2800)
    expect(acharPrecoVenda('vender a 2.750')?.valor).toBe(2750)
    expect(acharPrecoVenda('por 2100')).toBeNull()
  })
  it('cor com o nome do catálogo', () => {
    expect(acharCor('azul', modelo('iphone-13'))?.valor).toBe('Azul')
    expect(acharCor('preto', modelo('iphone-13'))?.valor).toBe('Meia-noite')
    expect(acharCor('branco', modelo('iphone-14'))?.valor).toBe('Estelar')
    expect(acharCor('preta', modelo('iphone-15'))?.valor).toBe('Preto')
    expect(acharCor('natural', modelo('iphone-15-pro-max'))?.valor).toBe('Titânio natural')
    expect(acharCor('vermelho', modelo('iphone-13'))?.valor).toBe('(PRODUCT)RED')
    expect(acharCor('meia noite', modelo('iphone-13'))?.valor).toBe('Meia-noite')
    expect(acharCor('verde', null)?.valor).toBe('Verde')
    expect(acharCor('sem cor aqui', null)).toBeNull()
  })
  it('período', () => {
    expect(acharPeriodo('quanto lucrei hoje')).toBe('hoje')
    expect(acharPeriodo('e ontem')).toBe('ontem')
    expect(acharPeriodo('nessa semana')).toBe('semana')
    expect(acharPeriodo('semana passada')).toBe('semana_passada')
    expect(acharPeriodo('mes passado')).toBe('mes_passado')
    expect(acharPeriodo('esse mes')).toBe('mes')
    expect(acharPeriodo('esse ano')).toBe('ano')
    expect(acharPeriodo('quanto lucrei')).toBe('mes')
  })
})

describe('cadastro falado', () => {
  it('lê tudo de uma frase', () => {
    const r = lerCadastro(prepararFala('cadastra iPhone 13 128 azul bateria 89 por 2.100'))!
    expect(r.modelo.slug).toBe('iphone-13')
    expect(r.capacidadeGb).toBe(128)
    expect(r.cor).toBe('Azul')
    expect(r.bateria).toBe(89)
    expect(r.custo).toBe(2100)
    expect(r.preco).toBeNull()
    expect(r.condicao).toBe('seminovo')
  })
  it('do jeito que se fala, com número por extenso', () => {
    const r = lerCadastro(prepararFala('cadastra um iphone quatorze pro max de duzentos e cinquenta e seis preto bateria oitenta e sete paguei quatro mil e duzentos'))!
    expect(r.modelo.slug).toBe('iphone-14-pro-max')
    expect(r.capacidadeGb).toBe(256)
    expect(r.cor).toBe('Preto-espacial')
    expect(r.bateria).toBe(87)
    expect(r.custo).toBe(4200)
  })
  it('lacrado não tem bateria; preço de venda separado do custo', () => {
    const r = lerCadastro(prepararFala('cadastrar iphone 15 128 rosa lacrado por 3500 e vender por 4.300'))!
    expect(r.condicao).toBe('novo')
    expect(r.bateria).toBeNull()
    expect(r.custo).toBe(3500)
    expect(r.preco).toBe(4300)
    expect(r.cor).toBe('Rosa')
  })
  it('falta coisa: fica em branco, sem inventar', () => {
    const r = lerCadastro(prepararFala('cadastra iphone 13'))!
    expect(r).toMatchObject({ capacidadeGb: null, cor: null, bateria: null, custo: null, preco: null })
  })
})

describe('telas', () => {
  it('acha a tela pelo nome ou pelo assunto', () => {
    expect(acharTela('a previsao de caixa', true)?.id).toBe('previsao')
    expect(acharTela('contas a pagar', true)?.id).toBe('pagar')
    expect(acharTela('contas a receber', true)?.id).toBe('receber')
    expect(acharTela('o estoque', true)?.id).toBe('estoque')
    expect(acharTela('a loja', true)?.id).toBe('loja')
    expect(acharTela('ajustes', true)?.id).toBe('ajustes')
    expect(acharTela('consignados', true)?.id).toBe('consignados')
    expect(acharTela('simulador de parcelas', true)?.id).toBe('parcelas')
    // Conferir Pix saiu da plataforma (25/12/2026).
    expect(acharTela('o pix', true)?.id).not.toBe('pix')
  })
  it('tela de dinheiro não aparece para quem não é dono', () => {
    expect(acharTela('previsao de caixa', false)).toBeNull()
  })
  it('nada que combine: null', () => {
    expect(acharTela('banana com canela', true)).toBeNull()
    expect(acharTela('o', true)).toBeNull()
  })
})

describe('interpretarComando', () => {
  const tipo = (f: string) => interpretarComando(f).tipo
  it('lucro e vendas, com o período', () => {
    expect(interpretarComando('Quanto lucrei esse mês?')).toEqual({ tipo: 'lucro', periodo: 'mes' })
    expect(interpretarComando('qual foi o lucro de hoje')).toEqual({ tipo: 'lucro', periodo: 'hoje' })
    expect(interpretarComando('quanto eu ganhei semana passada')).toEqual({ tipo: 'lucro', periodo: 'semana_passada' })
    expect(interpretarComando('quanto vendi ontem')).toEqual({ tipo: 'vendas', periodo: 'ontem' })
    expect(interpretarComando('quantas vendas esse ano')).toEqual({ tipo: 'vendas', periodo: 'ano' })
    expect(interpretarComando('faturamento do mês passado')).toEqual({ tipo: 'vendas', periodo: 'mes_passado' })
  })
  it('caixa, quanto dá para gastar e o que comprar', () => {
    expect(tipo('quanto tenho em caixa')).toBe('caixa')
    expect(tipo('qual o saldo')).toBe('caixa')
    expect(tipo('Quanto dá para gastar hoje?')).toBe('pode_gastar')
    expect(tipo('quanto posso comprar')).toBe('pode_gastar')
    expect(tipo('previsão')).toBe('pode_gastar')
    expect(tipo('o que eu devo comprar agora')).toBe('o_que_comprar')
    expect(tipo('qual iphone comprar')).toBe('o_que_comprar')
  })
  it('estoque, parados, modelo e preço de mercado', () => {
    expect(tipo('quantos aparelhos eu tenho')).toBe('estoque')
    expect(tipo('dinheiro parado')).toBe('parados')
    expect(tipo('Quais aparelhos estão parados?')).toBe('parados')
    expect(tipo('o que está encalhado')).toBe('parados')
    expect(interpretarComando('Tem iPhone 13 de 128?')).toMatchObject({ tipo: 'tem_modelo', capacidadeGb: 128 })
    expect(interpretarComando('tem algum 14 pro')).toMatchObject({ tipo: 'tem_modelo', modelo: { slug: 'iphone-14-pro' }, capacidadeGb: null })
    expect(interpretarComando('Quanto vale o iPhone 14 128?')).toMatchObject({ tipo: 'mercado', modelo: { slug: 'iphone-14' }, capacidadeGb: 128 })
    expect(interpretarComando('preço do 15 pro max 256')).toMatchObject({ tipo: 'mercado', modelo: { slug: 'iphone-15-pro-max' }, capacidadeGb: 256 })
  })
  it('cadastrar', () => {
    const c = interpretarComando('Cadastra iPhone 13 128 azul bateria 89 por 2.100')
    expect(c.tipo).toBe('cadastrar')
    expect(tipo('comprei um iphone 12 64 branco por 1200')).toBe('cadastrar')
    expect(tipo('cadastrar aparelho')).toBe('cadastrar_sem_modelo')
  })
  it('vender', () => {
    expect(interpretarComando('Vender o A05')).toEqual({ tipo: 'vender', termo: 'a05' })
    expect(interpretarComando('nova venda')).toEqual({ tipo: 'vender', termo: null })
    expect(interpretarComando('vendi o iphone 13 azul')).toEqual({ tipo: 'vender', termo: 'iphone 13 azul' })
  })
  it('contas', () => {
    expect(interpretarComando('O que tenho para pagar essa semana?')).toEqual({ tipo: 'pagar', quando: 'semana' })
    expect(interpretarComando('contas vencidas')).toEqual({ tipo: 'pagar', quando: 'atrasadas' })
    expect(interpretarComando('o que vence hoje')).toEqual({ tipo: 'pagar', quando: 'hoje' })
    expect(interpretarComando('quem me deve')).toEqual({ tipo: 'receber', quando: 'semana' })
    expect(interpretarComando('o que tenho a receber esse mês')).toEqual({ tipo: 'receber', quando: 'mes' })
  })
  it('abrir tela', () => {
    expect(interpretarComando('Abre a previsão de caixa')).toMatchObject({ tipo: 'abrir', tela: { id: 'previsao', para: '/financeiro/resumo#previsao' } })
    expect(interpretarComando('vai para contas a pagar')).toMatchObject({ tipo: 'abrir', tela: { id: 'pagar' } })
    expect(interpretarComando('me leva pro estoque')).toMatchObject({ tipo: 'abrir', tela: { id: 'estoque' } })
    expect(interpretarComando('abrir consignados')).toMatchObject({ tipo: 'abrir', tela: { id: 'consignados' } })
    expect(interpretarComando('o que eu faço agora')).toMatchObject({ tipo: 'orientar' })
    expect(interpretarComando('me orienta')).toMatchObject({ tipo: 'orientar' })
    expect(interpretarComando('por onde eu começo?')).toMatchObject({ tipo: 'orientar' })
    expect(interpretarComando('o que eu tenho que fazer hoje')).toMatchObject({ tipo: 'resumo_dia' })
  })
  it('buscar', () => {
    expect(interpretarComando('Procura Maria')).toEqual({ tipo: 'buscar', termo: 'maria' })
    expect(interpretarComando('busca o imei 3817')).toEqual({ tipo: 'buscar', termo: 'imei 3817' })
    expect(interpretarComando('a05')).toEqual({ tipo: 'buscar', termo: 'a05' })
  })
  it('ajuda, saudação, avisos e o que não entende', () => {
    expect(tipo('ajuda')).toBe('ajuda')
    expect(tipo('o que você sabe fazer')).toBe('ajuda')
    expect(tipo('Oi')).toBe('saudacao')
    expect(tipo('jarvis')).toBe('saudacao')
    expect(tipo('bom dia jarvis')).toBe('saudacao')
    expect(tipo('quais os avisos')).toBe('avisos')
    expect(tipo('o que eu tenho que fazer hoje')).toBe('resumo_dia')
    expect(tipo('Jarvis, quanto lucrei hoje')).toBe('lucro')
    expect(tipo('banana com canela')).toBe('nao_entendi')
    expect(tipo('')).toBe('nao_entendi')
  })
})

describe('ajuda em frase livre', () => {
  it.each(['Me fale o que tanto você pode fazer', 'o que mais você faz?', 'quais suas funções', 'me diz o que você consegue fazer', 'o que o jarvis sabe fazer'])('%s', (f) => {
    expect(interpretarComando(f).tipo).toBe('ajuda')
  })
})
