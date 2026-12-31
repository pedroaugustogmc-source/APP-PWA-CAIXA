import { describe, expect, it } from 'vitest'
import { ConfirmacaoDeLeitura, imeiDoTexto, imeiDoTextoLido, imeiRepetido, prepararParaLeitura, modeloDoCatalogo, sugerirModeloPeloImei } from './imeiCamera'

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

describe('imeiDoTextoLido (número lido pela câmera)', () => {
  it('lê o IMEI escrito em blocos, como na tela do iPhone', () => {
    expect(imeiDoTextoLido('IMEI 35 693803 564380 9')).toBe('356938035643809')
    expect(imeiDoTextoLido('IMEI: 356938035643809')).toBe('356938035643809')
  })
  it('acha o IMEI no meio de outras linhas', () => {
    expect(imeiDoTextoLido('Device Info\nEID 89049032004008882600012345678901\nIMEI 35 693803 564380 9\nMEID 35693803564380')).toBe('356938035643809')
  })
  it('troca a letra O por zero, que é erro comum da leitura', () => {
    expect(imeiDoTextoLido('IMEI 356938O35643809')).toBe('356938035643809')
  })
  it('não aceita número com dígito verificador errado', () => {
    expect(imeiDoTextoLido('IMEI 35 693803 564380 8')).toBeNull()
  })
  it('não recorta 15 números de dentro de uma sequência maior', () => {
    expect(imeiDoTextoLido('89049032004008882600012345678901')).toBeNull()
    expect(imeiDoTextoLido('1356938035643809')).toBeNull()
  })
  it('não junta números de linhas diferentes', () => {
    expect(imeiDoTextoLido('35 693803\n564380 9')).toBeNull()
  })
})

describe('ConfirmacaoDeLeitura', () => {
  it('só confirma quando o mesmo número aparece duas vezes seguidas', () => {
    const c = new ConfirmacaoDeLeitura()
    expect(c.ver('356938035643809')).toBeNull()
    expect(c.ver('356938035643809')).toBe('356938035643809')
  })
  it('número diferente não confirma sozinho', () => {
    const c = new ConfirmacaoDeLeitura()
    expect(c.ver('356938035643809')).toBeNull()
    expect(c.ver('490154203237518')).toBeNull()
    expect(c.ver(null)).toBeNull()
    expect(c.ver('490154203237518')).toBe('490154203237518')
  })
})


describe('ConfirmacaoDeLeitura em janela', () => {
  it('aceita o mesmo número duas vezes nas últimas quatro leituras', () => {
    const c = new ConfirmacaoDeLeitura()
    expect(c.ver('353317877637349')).toBeNull()
    expect(c.ver(null)).toBeNull()
    expect(c.ver('490154203237518')).toBeNull()
    expect(c.ver('353317877637349')).toBe('353317877637349')
  })
  it('esquece leitura antiga (mais de quatro atrás)', () => {
    const c = new ConfirmacaoDeLeitura()
    c.ver('353317877637349')
    c.ver(null)
    c.ver(null)
    c.ver(null)
    c.ver(null)
    expect(c.ver('353317877637349')).toBeNull()
  })
})

describe('prepararParaLeitura', () => {
  const px = (valores: number[]) => new Uint8ClampedArray(valores.flatMap((v) => [v, v, v, 255]))
  it('tela escura (modo escuro): número claro vira preto no fundo branco', () => {
    const p = px([20, 20, 20, 20, 160, 160])
    prepararParaLeitura(p)
    expect(p[0]).toBe(255)
    expect(p[16]).toBe(0)
  })
  it('tela clara fica preto no branco sem inverter', () => {
    const p = px([240, 240, 240, 240, 30, 30])
    prepararParaLeitura(p)
    expect(p[0]).toBe(255)
    expect(p[16]).toBe(0)
  })
})
