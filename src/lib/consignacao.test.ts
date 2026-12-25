import { describe, expect, it } from 'vitest'
import {
  REGRAS_PADRAO,
  codigoConsignacao,
  comissaoConsignado,
  cpfValido,
  diasAte,
  formatarCpf,
  formatarTelefone,
  limites,
  linkWhatsApp,
  lucroComprando,
  ofertaDupla,
  procedenciaCompleta,
  proximoDiaUtil,
  repasseConsignado,
  sobraConsignado,
  somarDias,
  sugestaoParadoConsignado,
  tetoDeCompra,
} from './consignacao'

const R = REGRAS_PADRAO

describe('comissão e repasse (igual ao banco)', () => {
  it('10% com mínimo de R$ 200', () => {
    expect(comissaoConsignado(1950, R)).toBe(200)
    expect(comissaoConsignado(2250, R)).toBe(225)
    expect(comissaoConsignado(1850, R)).toBe(200)
    expect(comissaoConsignado(2345.67, R)).toBe(234.57)
  })
  it('comissão nunca passa do preço', () => {
    expect(comissaoConsignado(150, R)).toBe(150)
    expect(repasseConsignado(150, R)).toBe(0)
  })
  it('dono recebe preço − comissão', () => {
    expect(repasseConsignado(1950, R)).toBe(1750)
    expect(repasseConsignado(2250, R)).toBe(2025)
  })
  it('sobra do Pedro bate com o Diário: iPhone 13 a 1.950 sobra 121,50; iPhone 14 a 2.250 sobra 137,50', () => {
    expect(sobraConsignado(1950, R)).toBe(121.5)
    expect(sobraConsignado(2250, R)).toBe(137.5)
  })
})

describe('oferta dupla', () => {
  it('teto de compra do projeto: 0,97 × venda − 290, de 5 em 5', () => {
    expect(tetoDeCompra(1990)).toBe(1640)
    expect(tetoDeCompra(2399)).toBe(2035)
    expect(tetoDeCompra(200)).toBe(0)
  })
  it('lucro comprando: venda − 40 − 3% − pago', () => {
    expect(lucroComprando(1990, 1640)).toBe(250.3)
  })
  it('usa a mediana do mercado quando tem', () => {
    const o = ofertaDupla(1950, R, 1990)
    expect(o.usouMercado).toBe(true)
    expect(o.compraAte).toBe(1640)
    expect(o.donoRecebe).toBe(1750)
    expect(o.frase.replace(/\u00a0/g, ' ')).toBe('Compro agora por R$ 1.640, à vista. Ou vendo para você por R$ 1.950 e você recebe R$ 1.750 quando vender.')
    expect(o.conselho.replace(/\u00a0/g, ' ')).toMatch(/Comprar rende cerca de R\$ 129 a mais, mas usa R\$ 1\.640 do caixa/)
  })
  it('sem mercado, usa o preço de anúncio', () => {
    const o = ofertaDupla(2250, R, null)
    expect(o.usouMercado).toBe(false)
    expect(o.compraAte).toBe(tetoDeCompra(2250))
  })
  it('preço baixo: comprar não dá lucro', () => {
    expect(ofertaDupla(250, R).conselho).toMatch(/só consignação/)
  })
})

describe('datas', () => {
  it('próximo dia útil', () => {
    expect(proximoDiaUtil('2026-12-25')).toBe('2026-12-28') // sexta → segunda
    expect(proximoDiaUtil('2026-12-26')).toBe('2026-12-28') // sábado → segunda
    expect(proximoDiaUtil('2026-12-27')).toBe('2026-12-28') // domingo → segunda
    expect(proximoDiaUtil('2026-12-22')).toBe('2026-12-23') // terça → quarta
  })
  it('soma dias e conta quanto falta', () => {
    expect(somarDias('2026-12-24', 21)).toBe('2027-01-14')
    expect(diasAte('2027-01-14', '2026-12-24')).toBe(21)
    expect(diasAte('2026-12-20', '2026-12-24')).toBe(-4)
  })
})

describe('documentos e contato', () => {
  it('CPF com dígito verificador', () => {
    expect(cpfValido('123.456.789-09')).toBe(true)
    expect(cpfValido('123.456.789-00')).toBe(false)
    expect(cpfValido('111.111.111-11')).toBe(false)
    expect(cpfValido('1234')).toBe(false)
    expect(formatarCpf('12345678909')).toBe('123.456.789-09')
  })
  it('telefone e WhatsApp', () => {
    expect(formatarTelefone('99981234567')).toBe('(99) 98123-4567')
    expect(formatarTelefone('5599981234567')).toBe('(99) 98123-4567')
    expect(linkWhatsApp('(99) 98123-4567', 'Oi José')).toBe('https://wa.me/5599981234567?text=Oi%20Jos%C3%A9')
    expect(linkWhatsApp('123', 'x')).toBeNull()
  })
  it('código CS', () => {
    expect(codigoConsignacao(1)).toBe('CS-0001')
    expect(codigoConsignacao(123)).toBe('CS-0123')
  })
})

describe('procedência e limites', () => {
  const tudo = { imei_anatel: true, sem_icloud: true, documento_conferido: true, face_id: true, pecas_ok: true, origem: 'nota_fiscal' as const }
  it('só passa com tudo conferido e origem comprovada', () => {
    expect(procedenciaCompleta(tudo)).toBe(true)
    expect(procedenciaCompleta({ ...tudo, sem_icloud: false })).toBe(false)
    expect(procedenciaCompleta({ ...tudo, origem: '' })).toBe(false)
  })
  it('limites de 2 aparelhos e R$ 6.000', () => {
    expect(limites([], 1950, R)).toEqual({ qtd: 0, soma: 0, cabeQtd: true, cabeValor: true })
    expect(limites([{ preco_anuncio: 1950 }], 2250, R)).toMatchObject({ cabeQtd: true, cabeValor: true })
    expect(limites([{ preco_anuncio: 1950 }, { preco_anuncio: 2250 }], 1000, R).cabeQtd).toBe(false)
    expect(limites([{ preco_anuncio: 4000 }], 2500, R).cabeValor).toBe(false)
  })
})

describe('aparelho consignado parado no site', () => {
  it('baixa por porcentagem, mas nunca abaixo do mínimo do dono', () => {
    expect(sugestaoParadoConsignado({ dias: 8, atual: 195000, sugeridoPorcentagem: 185000 }, 180000, R)).toEqual({ sugerido: 185000, lucro: 20000 })
    expect(sugestaoParadoConsignado({ dias: 15, atual: 195000, sugeridoPorcentagem: 175000 }, 180000, R)).toEqual({ sugerido: 180000, lucro: 20000 })
    expect(sugestaoParadoConsignado({ dias: 15, atual: 180000, sugeridoPorcentagem: 162000 }, 180000, R)).toEqual({ sugerido: null, lucro: 20000 })
  })
})
