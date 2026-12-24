import { describe, expect, it } from 'vitest'
import { imeiDoTexto, imeiRepetido, modeloDoCatalogo, sugerirModeloPeloImei } from './imeiCamera'

describe('IMEI pela câmera', () => {
  it('acha o IMEI válido no que o código de barras leu', () => {
    expect(imeiDoTexto('490154203237518')).toBe('490154203237518')
    expect(imeiDoTexto('IMEI 49 015420 323751 8')).toBe('490154203237518')
    expect(imeiDoTexto('SN F2LXY1234567')).toBeNull()
    expect(imeiDoTexto('490154203237519')).toBeNull() // dígito verificador errado
    expect(imeiDoTexto('x 3490154203237518 y')).toBe('490154203237518')
  })
  it('reconhece o modelo do catálogo pelo cadastro', () => {
    expect(modeloDoCatalogo({ nome: 'IPHONE 13 PRO MAX 256 GB AZUL', modelo: 'iPhone 13 Pro Max' })?.slug).toBe('iphone-13-pro-max')
    expect(modeloDoCatalogo({ nome: 'iPhone 13 Preto', modelo: 'Normal' })?.slug).toBe('iphone-13')
    expect(modeloDoCatalogo({ nome: 'IPHONE 14', modelo: 'Pro' })?.slug).toBe('iphone-14-pro')
  })
  it('sugere o modelo pelo começo do IMEI só quando a loja já teve igual', () => {
    const conhecidos = [
      { id: 'a', nome: 'IPHONE 13 AZUL', modelo: 'iPhone 13', imei: '490154203237518', imei2: null },
      { id: 'b', nome: 'IPHONE 14 PRETO', modelo: 'iPhone 14', imei: '356938035643809', imei2: null },
    ]
    const s = sugerirModeloPeloImei('490154209999990', conhecidos)
    expect(s?.modelo.slug).toBe('iphone-13')
    expect(s?.igualA).toBe('IPHONE 13 AZUL')
    expect(sugerirModeloPeloImei('111111111111116', conhecidos)).toBeNull()
    // mesmo começo, modelos diferentes e empatados: não arrisca
    expect(sugerirModeloPeloImei('490154209999990', [...conhecidos, { id: 'c', nome: 'IPHONE 15', modelo: 'iPhone 15', imei: '490154201111111', imei2: null }])).toBeNull()
  })
  it('avisa IMEI já cadastrado', () => {
    const conhecidos = [{ id: 'a', nome: 'IPHONE 13 AZUL', modelo: 'iPhone 13', imei: '490154203237518', imei2: null }]
    expect(imeiRepetido('490154203237518', conhecidos)?.id).toBe('a')
    expect(imeiRepetido('490154203237518', conhecidos, 'a')).toBeNull()
  })
})
