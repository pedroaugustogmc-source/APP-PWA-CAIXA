import { describe, expect, it } from 'vitest'
import {
  addDias, anuncioPorVenda, diaDaFatura, dividirEmParcelas, faltaDoParcelado, fixosParaRevisar, gastosQueDispararam, lucroRealPorVenda,
  ondeMaisGasta, orcamentoSugerido, planejarGasto, proximasCobrancas, proximoDia, semComprovante, somarMeses, totalPlanejado, ultimos12Meses,
} from './gastosPlano'

const HOJE = '2026-12-30'
let n = 0
const conta = (o: Record<string, unknown>) => ({ id: `c${++n}`, descricao: 'x', categoria: 'Outros', valor: 10, status: 'quitada', data_pagamento: '2026-12-10', data_vencimento: '2026-12-10', ...o }) as never

describe('datas', () => {
  it('soma meses e segura o fim do mês', () => {
    expect(somarMeses('2026-01-31', 1)).toBe('2026-02-28')
    expect(somarMeses('2026-01-31', 2, 31)).toBe('2026-03-31')
    expect(somarMeses('2026-11-15', 3)).toBe('2027-02-15')
    expect(somarMeses('2028-01-30', 1)).toBe('2028-02-29')
  })
  it('próximo dia de cobrança', () => {
    expect(proximoDia(30, HOJE)).toBe('2026-12-30')
    expect(proximoDia(31, HOJE)).toBe('2026-12-31')
    expect(proximoDia(10, HOJE)).toBe('2027-01-10')
    expect(proximoDia(31, '2027-02-10')).toBe('2027-02-28')
    expect(addDias('2026-12-30', 3)).toBe('2027-01-02')
  })
  it('fatura do cartão', () => {
    expect(diaDaFatura('2026-12-03', 5, 12)).toBe('2026-12-12')
    expect(diaDaFatura('2026-12-05', 5, 12)).toBe('2027-01-12')
    expect(diaDaFatura('2026-12-20', 25, 3)).toBe('2027-01-03')
    expect(diaDaFatura('2026-12-26', 25, 3)).toBe('2027-02-03')
    expect(diaDaFatura('2027-01-30', 31, 10)).toBe('2027-02-10')
  })
})

describe('único, parcelado e fixo', () => {
  const base = { valor: 300, categoria: 'Ferramentas e material de foto' as const, descricao: ' Ring light ', forma: 'credito' as const, data: HOJE }
  it('único de hoje entra pago', () => {
    const [l] = planejarGasto({ ...base, tipo: 'unico' }, HOJE)
    expect(l).toMatchObject({ status: 'quitada', data_pagamento: HOJE, descricao: 'Ring light', recorrente: false, cobranca_automatica: false, caixa_em: null })
  })
  it('único no futuro entra a pagar, e pode ser automático', () => {
    const [l] = planejarGasto({ ...base, tipo: 'unico', data: '2027-01-10', automatico: true }, HOJE)
    expect(l).toMatchObject({ status: 'pendente', data_pagamento: null, cobranca_automatica: true })
  })
  it('parcelado divide os centavos e cobra todo mês no mesmo dia', () => {
    const ls = planejarGasto({ ...base, tipo: 'parcelado', parcelas: 3, valor: 100, data: '2026-12-31', automatico: true }, HOJE)
    expect(ls.map((l) => l.valor)).toEqual([33.34, 33.33, 33.33])
    expect(totalPlanejado(ls)).toBe(100)
    expect(ls.map((l) => l.data_vencimento)).toEqual(['2026-12-31', '2027-01-31', '2027-02-28'])
    expect(ls.map((l) => l.descricao)).toEqual(['Ring light (1/3)', 'Ring light (2/3)', 'Ring light (3/3)'])
    expect(ls.every((l) => l.status === 'pendente' && l.cobranca_automatica)).toBe(true)
    expect(ls[1]!).toMatchObject({ parcela_numero: 2, parcela_total: 3 })
  })
  it('parcelado que começou antes: as parcelas passadas entram pagas', () => {
    const ls = planejarGasto({ ...base, tipo: 'parcelado', parcelas: 4, valor: 50, valorEhDaParcela: true, data: '2026-11-10' }, HOJE)
    expect(ls.map((l) => l.status)).toEqual(['quitada', 'quitada', 'pendente', 'pendente'])
    expect(totalPlanejado(ls)).toBe(200)
  })
  it('parcelas fora do limite são ajustadas (2 a 48)', () => {
    expect(planejarGasto({ ...base, tipo: 'parcelado', parcelas: 1 }, HOJE)).toHaveLength(2)
    expect(planejarGasto({ ...base, tipo: 'parcelado', parcelas: 99 }, HOJE)).toHaveLength(48)
  })
  it('fixo: só a primeira conta, marcada para repetir', () => {
    const ls = planejarGasto({ ...base, tipo: 'fixo', data: '2027-01-05', automatico: true, pagoA: ' Vivo ' }, HOJE)
    expect(ls).toHaveLength(1)
    expect(ls[0]!).toMatchObject({ recorrente: true, status: 'pendente', cobranca_automatica: true, pago_a: 'Vivo' })
  })
  it('crédito com cartão configurado: o caixa sai no dia da fatura', () => {
    const ls = planejarGasto({ ...base, tipo: 'parcelado', parcelas: 2, data: '2026-12-03' }, HOJE, { fecha: 5, vence: 12 })
    expect(ls.map((l) => l.caixa_em)).toEqual(['2026-12-12', '2027-01-12'])
    expect(planejarGasto({ ...base, forma: 'pix', tipo: 'unico' }, HOJE, { fecha: 5, vence: 12 })[0]!.caixa_em).toBeNull()
  })
  it('dividir em parcelas', () => {
    expect(dividirEmParcelas(10, 3)).toEqual([3.34, 3.33, 3.33])
    expect(dividirEmParcelas(0.05, 2)).toEqual([0.03, 0.02])
  })
})

describe('leituras', () => {
  it('próximas cobranças: só gastos a pagar até 45 dias, em ordem', () => {
    const cs = [
      conta({ status: 'pendente', data_pagamento: null, data_vencimento: '2027-01-10', descricao: 'B' }),
      conta({ status: 'pendente', data_pagamento: null, data_vencimento: '2027-01-02', descricao: 'A' }),
      conta({ status: 'pendente', data_pagamento: null, data_vencimento: '2027-03-30' }),
      conta({ status: 'pendente', data_pagamento: null, data_vencimento: '2027-01-03', categoria: 'Aparelho' }),
      conta({ status: 'quitada' }),
    ]
    expect(proximasCobrancas(cs, HOJE).map((c: { descricao: string }) => c.descricao)).toEqual(['A', 'B'])
  })
  it('falta do parcelado', () => {
    const cs = [conta({ parcela_grupo: 'g', status: 'quitada', valor: 10 }), conta({ parcela_grupo: 'g', status: 'pendente', valor: 10 }), conta({ parcela_grupo: 'g', status: 'pendente', valor: 10.5 })]
    expect(faltaDoParcelado(cs, 'g')).toEqual({ parcelas: 2, valor: 20.5 })
  })
  it('gasto que disparou', () => {
    const cs = [
      conta({ categoria: 'Anúncios', valor: 100, data_pagamento: '2026-09-10' }),
      conta({ categoria: 'Anúncios', valor: 100, data_pagamento: '2026-10-10' }),
      conta({ categoria: 'Anúncios', valor: 250, data_pagamento: '2026-12-10' }),
      conta({ categoria: 'Outros', valor: 100, data_pagamento: '2026-11-10' }),
      conta({ categoria: 'Outros', valor: 140, data_pagamento: '2026-12-10' }),
      conta({ categoria: 'Garantia', valor: 500, data_pagamento: '2026-12-10' }),
    ]
    const d = gastosQueDispararam(cs, { ano: 2026, mes: 12 })
    expect(d.map((x) => x.categoria)).toEqual(['Anúncios'])
    expect(d[0]!).toMatchObject({ total: 250, media: 100 })
  })
  it('revisão dos fixos: mais de 90 dias sem "ainda uso"', () => {
    const s = (o: Record<string, unknown>) => conta({ categoria: 'Internet e telefone', recorrente: true, ...o })
    const cs = [
      s({ serie_id: 's1', data_vencimento: '2026-08-05', data_pagamento: '2026-08-05', valor: 120 }),
      s({ serie_id: 's1', data_vencimento: '2026-12-05', data_pagamento: '2026-12-05', valor: 120 }),
      s({ serie_id: 's2', data_vencimento: '2026-08-05', data_pagamento: '2026-08-05', revisado_em: '2026-12-01' }),
      s({ serie_id: 's3', data_vencimento: '2026-11-05', data_pagamento: '2026-11-05' }),
      s({ serie_id: 's4', data_vencimento: '2026-07-05', recorrente: false }),
    ]
    const r = fixosParaRevisar(cs, HOJE)
    expect(r.map((x) => x.serieId)).toEqual(['s1'])
    expect(r[0]!.ultimos3).toBe(120)
  })
  it('orçamento sugerido arredonda para cima de 10', () => {
    const cs = [conta({ categoria: 'Anúncios', valor: 101, data_pagamento: '2026-11-10' }), conta({ categoria: 'Anúncios', valor: 101, data_pagamento: '2026-10-10' }), conta({ categoria: 'Anúncios', valor: 101, data_pagamento: '2026-09-10' })]
    expect(orcamentoSugerido(cs, { ano: 2026, mes: 12 })).toEqual({ Anúncios: 110 })
  })
  it('onde mais gasta junta pelo nome', () => {
    const cs = [
      conta({ pago_a: 'Posto Ipiranga', valor: 50 }),
      conta({ pago_a: 'posto ipiranga', valor: 60 }),
      conta({ descricao: 'Ring light (1/3)', valor: 100 }),
      conta({ descricao: 'Contador', valor: 90 }),
    ]
    expect(ondeMaisGasta(cs, { ano: 2026, mes: 12 })).toEqual([
      { nome: 'Posto Ipiranga', total: 110, vezes: 2 },
      { nome: 'Ring light', total: 100, vezes: 1 },
      { nome: 'Contador', total: 90, vezes: 1 },
    ])
  })
  it('comprovantes faltando, 12 meses, anúncio por venda, lucro real', () => {
    const cs = [conta({ comprovante_path: 'a/b.jpg' }), conta({ categoria: 'Anúncios', valor: 90 }), conta({ data_pagamento: '2026-01-10', valor: 7 })]
    expect(semComprovante(cs, { ano: 2026, mes: 12 })).toHaveLength(1)
    const b = ultimos12Meses(cs, { ano: 2026, mes: 12 })
    expect(b).toHaveLength(12)
    expect(b[0]!.chave).toBe('2026-01')
    expect(b[0]!.total).toBe(7)
    expect(b[11]!.total).toBe(100)
    expect(anuncioPorVenda(cs, { ano: 2026, mes: 12 }, 3)).toBe(30)
    expect(anuncioPorVenda(cs, { ano: 2026, mes: 12 }, 0)).toBeNull()
    const lr = lucroRealPorVenda([{ id: 'a', titulo: 'iPhone 13', data: '2026-12-01', lucro: 400 }, { id: 'b', titulo: 'iPhone 14', data: '2026-12-20', lucro: 500 }], 100.01)
    expect(lr.map((x) => [x.id, x.parteDosGastos, x.lucroReal])).toEqual([['b', 50.01, 449.99], ['a', 50, 350]])
  })
})
