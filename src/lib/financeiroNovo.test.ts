import { describe, expect, it } from 'vitest'
import {
  cobrancasRegistradas,
  comparacoes,
  dividirRecebimento,
  etapaDaCobranca,
  juntarPrevisao,
  linhaDeCobranca,
  linkWhatsApp,
  mensagemCobranca,
  proximoDas,
  quemPagarPrimeiro,
  saldoCurto,
} from './financeiroNovo'

describe('régua de cobrança', () => {
  it('antes (até 3 dias), no dia e depois de 3 dias', () => {
    expect(['2027-01-04', '2027-01-03', '2027-01-01', '2026-12-31', '2026-12-29'].map((v) => etapaDaCobranca(v, '2027-01-01'))).toEqual(['antes', 'antes', 'dia', null, 'depois'])
    expect(etapaDaCobranca('2027-01-10', '2027-01-01')).toBeNull()
  })
  it('mensagem e link com o número da conta', () => {
    const t = mensagemCobranca('dia', { cliente_nome: 'Ana Paula', descricao: 'Parcela', valor: 400, data_vencimento: '2027-01-01' })
    expect(t).toContain('Oi, Ana!')
    expect(linkWhatsApp('(99) 98123-4567', 'a b')).toBe('https://wa.me/5599981234567?text=a%20b')
    expect(linkWhatsApp('não tenho', 'x')).toBe('https://wa.me/?text=x')
  })
  it('registro fica nas observações e o do mês anterior não conta', () => {
    const l = linhaDeCobranca('dia', new Date('2027-01-05T13:00:00-03:00'))
    expect(l).toBe('Cobrança no dia aberta no WhatsApp em 05/01/2027 às 13:00.')
    expect(cobrancasRegistradas(`obs\n${l}`, '2026-12-01T00:00:00Z')).toEqual([{ texto: l, dia: '2027-01-05' }])
    expect(cobrancasRegistradas(l, '2027-02-01T00:00:00Z')).toEqual([])
  })
})

describe('quem pagar primeiro', () => {
  const c = (id: string, descricao: string, valor: number, data: string) => ({ id, descricao, categoria: null, valor, data_vencimento: data, status: 'pendente' })
  it('atrasada essencial, atrasada, essencial e o resto; marca o que cabe', () => {
    const r = quemPagarPrimeiro([c('a', 'Brinde', 100, '2027-01-03'), c('b', 'Internet', 100, '2027-01-05'), c('c', 'Gráfica', 300, '2026-12-28'), c('d', 'Aluguel', 500, '2026-12-30'), c('e', 'Depois', 900, '2027-02-01')], '2027-01-01', 650)
    expect(r.ordem.map((o) => o.id)).toEqual(['d', 'c', 'b', 'a'])
    expect(r.ordem.map((o) => o.cabe)).toEqual([true, false, true, false])
    expect(r.total).toBe(1000)
    expect(r.falta).toBe(350)
  })
})

describe('pagamento parcial', () => {
  it('divide sem perder centavo e recusa valor inválido', () => {
    expect(dividirRecebimento(100.1, 33.4)).toEqual({ parte: 33.4, saldo: 66.7 })
    expect(dividirRecebimento(100, 100)).toBeNull()
    expect(dividirRecebimento(100, 0)).toBeNull()
    expect(dividirRecebimento(100, NaN)).toBeNull()
  })
})

describe('previsto contra realizado', () => {
  const p = (feita: string, dia: string, dias: number) => ({ feita, pontos: [{ dias, dia, semVender: 10, vendendo: 20 }] })
  it('uma por dia e só compara o que já venceu', () => {
    const l = juntarPrevisao([p('2027-01-01', '2027-01-08', 7)], p('2027-01-01', '2027-01-09', 7))
    expect(l).toHaveLength(1)
    expect(comparacoes(l, '2027-01-07', () => 5)).toEqual([])
    expect(comparacoes(l, '2027-01-08', () => 5)[0]).toMatchObject({ real: 5, vendendo: 20, feita: '2027-01-01' })
    expect(comparacoes(l, '2027-01-08', () => null)).toEqual([])
  })
})

describe('DAS e números curtos', () => {
  it('dia 20, sem cobrar antes de o MEI existir, com o valor do ano da competência', () => {
    expect(proximoDas('2027-01-01', '2026-06-10')).toEqual({ vencimento: '2027-01-20', valor: 82.05, competencia: '12/2026' })
    expect(proximoDas('2027-01-21', '2026-06-10')).toEqual({ vencimento: '2027-02-20', valor: 89.15, competencia: '01/2027' })
    expect(proximoDas('2027-03-01', '2027-03-15').vencimento).toBe('2027-04-20')
  })
  it('saldo curto', () => expect([850, 2150, -1200, 15400].map(saldoCurto)).toEqual(['850', '2,1k', '-1,2k', '15k']))
})
