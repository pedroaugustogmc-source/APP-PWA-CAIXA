import { describe, expect, it } from 'vitest'
import { conferirComprovante, dataDoE2e, lerComprovante, lerE2e, lerValor, resumoConferencia } from './comprovantePix'

// Comprovantes de exemplo no formato que a leitura devolve (rótulo e valor na mesma linha da tela).
const NUBANK = `Comprovante de transferência
24 DEZ 2026 - 14:32:10
Valor  R$ 2.390,00
Tipo de transferência  Pix
Destino
Nome  Pedro Augusto Garcia Castro
CPF  •••.456.789-••
Instituição  NU PAGAMENTOS - IP
Origem
Nome  Maria da Conceição Souza
Instituição  BANCO INTER
ID da transação:
E00416968202612241732AbCdEf12345`

const ITAU = `Pix enviado
R$ 2.390,00
Data da transferência  24/12/2026
Horário  14:32
Pagador
João Pereira Lima
Recebedor
Pedro de Castro
ID da transação  E60701190202612241732XyZ98765432`

const HOJE = '2026-12-24'
const ESPERADO = { valor: 2390, hoje: HOJE, recebedor: 'Pedro Augusto Garcia Martins Castro' }

describe('leitura do comprovante Pix', () => {
  it('lê valor, data, hora, quem pagou, quem recebeu e o código (layout tipo Nubank)', () => {
    const l = lerComprovante(NUBANK)
    expect(l.valor).toBe(2390)
    expect(l.data).toBe('2026-12-24')
    expect(l.hora).toBe('14:32')
    expect(l.recebedor).toBe('Pedro Augusto Garcia Castro')
    expect(l.pagador).toBe('Maria da Conceição Souza')
    expect(l.e2e).toBe('E00416968202612241732AbCdEf12345')
    expect(l.dataDoE2e).toBe('2026-12-24')
    expect(l.horaDoE2e).toBe('14:32')
    expect(l.agendado).toBe(false)
  })

  it('lê o layout com nome na linha de baixo e não confunde "Pedro de Castro" com o rótulo "De"', () => {
    const l = lerComprovante(ITAU)
    expect(l.valor).toBe(2390)
    expect(l.data).toBe('2026-12-24')
    expect(l.pagador).toBe('João Pereira Lima')
    expect(l.recebedor).toBe('Pedro de Castro')
  })

  it('valor e código: formatos e troca de O por 0', () => {
    expect(lerValor('Valor R$ 12.390,50')).toBe(12390.5)
    expect(lerValor('sem valor')).toBeNull()
    expect(lerE2e('ID: E0O416968 2026122417 32AbCdEf12345')).toBe('E00416968202612241732AbCdEf12345')
    expect(dataDoE2e('E00416968202612250130AbCdEf12345')).toEqual({ data: '2026-12-24', hora: '22:30' }) // 01:30 UTC = 22:30 do dia anterior em Brasília
  })
})

describe('conferência do comprovante', () => {
  it('tudo certo', () => {
    const itens = conferirComprovante(lerComprovante(NUBANK), ESPERADO)
    expect(itens.every((i) => i.gravidade === 'ok')).toBe(true)
    expect(resumoConferencia(itens).titulo).toBe('O comprovante bate com a venda.')
  })

  it('valor diferente é grave', () => {
    const itens = conferirComprovante(lerComprovante(NUBANK), { ...ESPERADO, valor: 2490 })
    expect(itens.find((i) => i.chave === 'valor')).toMatchObject({ gravidade: 'grave' })
    expect(resumoConferencia(itens).gravidade).toBe('grave')
  })

  it('comprovante de outro dia é grave', () => {
    const itens = conferirComprovante(lerComprovante(NUBANK), { ...ESPERADO, hoje: '2026-12-26' })
    expect(itens.find((i) => i.chave === 'data')?.texto).toBe('Comprovante de outro dia (24/12/2026). Pix de venda de hoje tem que ser de hoje.')
  })

  it('Pix para outra pessoa é grave', () => {
    const itens = conferirComprovante(lerComprovante(NUBANK), { ...ESPERADO, recebedor: 'Carlos Henrique Alves' })
    expect(itens.find((i) => i.chave === 'recebedor')).toMatchObject({ gravidade: 'grave' })
  })

  it('aceita o nome abreviado do banco', () => {
    const l = lerComprovante(NUBANK.replace('Pedro Augusto Garcia Castro', 'PEDRO A G CASTRO'))
    expect(conferirComprovante(l, ESPERADO).find((i) => i.chave === 'recebedor')?.gravidade).toBe('ok')
  })

  it('código da transação com data diferente da impressa: comprovante editado', () => {
    const editado = NUBANK.replace('E00416968202612241732AbCdEf12345', 'E00416968202612201732AbCdEf12345')
    const itens = conferirComprovante(lerComprovante(editado), ESPERADO)
    expect(itens.find((i) => i.chave === 'e2e_data')?.texto).toBe('O código da transação é de 20/12/2026, mas o comprovante diz 24/12/2026: sinal de comprovante editado.')
    const horaEditada = NUBANK.replace('14:32:10', '16:05:10')
    expect(conferirComprovante(lerComprovante(horaEditada), ESPERADO).find((i) => i.chave === 'e2e_data')?.gravidade).toBe('grave')
  })

  it('Pix agendado é grave', () => {
    const itens = conferirComprovante(lerComprovante(`Pix agendado para 24/12/2026\n${NUBANK}`), ESPERADO)
    expect(itens[0]).toMatchObject({ chave: 'agendado', gravidade: 'grave' })
  })

  it('comprovante repetido é grave', () => {
    const itens = conferirComprovante(lerComprovante(NUBANK), { ...ESPERADO, e2eJaUsadoEm: '22/12/2026' })
    expect(itens.find((i) => i.chave === 'repetido')?.texto).toBe('Este mesmo comprovante já foi usado em 22/12/2026. Golpe do comprovante repetido.')
  })

  it('conferir de novo o mesmo comprovante, há pouco, não acusa golpe', () => {
    const itens = conferirComprovante(lerComprovante(NUBANK), { ...ESPERADO, e2eConferidoHaPouco: true })
    expect(itens.find((i) => i.chave === 'repetido')).toMatchObject({ gravidade: 'ok', texto: 'Você já conferiu este comprovante há pouco.' })
    expect(resumoConferencia(itens).gravidade).toBe('ok')
  })

  it('sem código da transação: atenção', () => {
    const itens = conferirComprovante(lerComprovante(NUBANK.replace(/ID da transação:\nE\w+/, '')), ESPERADO)
    expect(itens.find((i) => i.chave === 'e2e')?.gravidade).toBe('atencao')
    expect(resumoConferencia(itens).gravidade).toBe('atencao')
  })

  it('pagador diferente do cliente: atenção (pode ser da família)', () => {
    const itens = conferirComprovante(lerComprovante(NUBANK), { ...ESPERADO, cliente: 'José Ribeiro' })
    expect(itens.find((i) => i.chave === 'pagador')?.gravidade).toBe('atencao')
  })
})
