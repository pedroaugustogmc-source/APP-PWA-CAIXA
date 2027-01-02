import { describe, expect, it } from 'vitest'
import {
  centavosParaCampo,
  compararCodigo,
  faltaParaPublicar,
  hojeNoBrasil,
  lerFaltaDoBanco,
  lerPecas,
  lerReais,
  lerTaxa,
  lucroNoPix,
  normalizarWhatsapp,
  slugValido,
  type DadosPublicacao,
} from './vitrine'

const completo: DadosPublicacao = {
  condicao: 'seminovo',
  preco_centavos: 239000,
  versao: 'brasil',
  chip: 'fisico_esim',
  imei_consultado: true,
  imei_consultado_em: '2026-12-20',
  estado: 'marcas_leves',
  detalhe_estado: 'risquinho perto da câmera',
  bateria_saude: 88,
  face_id_ok: true,
  face_id_detalhe: null,
  foto_caixa_ok: false,
}

describe('faltaParaPublicar (igual ao banco)', () => {
  it('nada é obrigatório: publica com tudo em branco e sem foto', () => {
    const vazio: DadosPublicacao = {
      ...completo,
      preco_centavos: null,
      versao: null,
      chip: null,
      imei_consultado: false,
      imei_consultado_em: null,
      estado: null,
      detalhe_estado: null,
      bateria_saude: null,
      face_id_ok: null,
    }
    expect(faltaParaPublicar(vazio, 0)).toEqual([])
    expect(faltaParaPublicar({ ...vazio, condicao: 'lacrado' }, 0)).toEqual([])
    expect(faltaParaPublicar(completo, 3)).toEqual([])
  })
})

describe('lerFaltaDoBanco', () => {
  it('lê a mensagem do gatilho', () => {
    expect(lerFaltaDoBanco('PUBLICAR_FALTANDO: preço; chip; pelo menos 3 fotos')).toEqual(['preço', 'chip', 'pelo menos 3 fotos'])
  })
  it('ignora outros erros', () => {
    expect(lerFaltaDoBanco('duplicate key')).toBeNull()
    expect(lerFaltaDoBanco(null)).toBeNull()
  })
})

describe('dinheiro', () => {
  it('lê os jeitos comuns de escrever preço', () => {
    expect(lerReais('2.390')).toBe(239000)
    expect(lerReais('2390')).toBe(239000)
    expect(lerReais('2.390,50')).toBe(239050)
    expect(lerReais('2390,5')).toBe(239050)
    expect(lerReais('R$ 2.390,00')).toBe(239000)
  })
  it('recusa formatos ambíguos ou errados', () => {
    expect(lerReais('2,390.50')).toBeNull()
    expect(lerReais('23.90')).toBeNull()
    expect(lerReais('abc')).toBeNull()
    expect(lerReais('')).toBeNull()
    expect(lerReais('-100')).toBeNull()
  })
  it('volta para o campo do jeito que a pessoa escreve', () => {
    expect(centavosParaCampo(239000)).toBe('2.390')
    expect(centavosParaCampo(239050)).toBe('2.390,50')
    expect(centavosParaCampo(null)).toBe('')
  })
  it('ida e volta não muda o valor', () => {
    for (const c of [100000, 239050, 1250000, 99900]) expect(lerReais(centavosParaCampo(c))).toBe(c)
  })
  it('lucro no Pix desconta o custo total em reais', () => {
    expect(lucroNoPix(239000, 2000)).toBe(39000)
    expect(lucroNoPix(239000, 2100.5)).toBe(28950)
    expect(lucroNoPix(null, 2000)).toBeNull()
  })
})

describe('ajustes', () => {
  it('normaliza WhatsApp com e sem 55, com e sem o 9', () => {
    expect(normalizarWhatsapp('(99) 98123-4567')).toBe('5599981234567')
    expect(normalizarWhatsapp('+55 99 98123-4567')).toBe('5599981234567')
    expect(normalizarWhatsapp('99 3523-4567')).toBe('559935234567')
    expect(normalizarWhatsapp('123')).toBeNull()
    expect(normalizarWhatsapp('(09) 98123-4567')).toBeNull()
  })
  it('taxa em % vira pontos-base, vazio é nulo, absurdo é inválido', () => {
    expect(lerTaxa('4,99')).toBe(499)
    expect(lerTaxa('15')).toBe(1500)
    expect(lerTaxa('')).toBeNull()
    expect(lerTaxa('60')).toBeUndefined()
    expect(lerTaxa('abc')).toBeUndefined()
  })
  it('endereço da loja segue a regra do banco', () => {
    expect(slugValido('phoneitz')).toBe(true)
    expect(slugValido('loja-do-ze-2')).toBe(true)
    expect(slugValido('ab')).toBe(false)
    expect(slugValido('-phoneitz')).toBe(false)
    expect(slugValido('PhoneItz')).toBe(false)
  })
})

describe('outros', () => {
  it('ordena código pelo número', () => {
    expect(['A10', 'A02', 'A01', 'A100'].sort(compararCodigo)).toEqual(['A01', 'A02', 'A10', 'A100'])
  })
  it('lê peças e descarta lixo', () => {
    expect(lerPecas([{ peca: 'tela', status: 'original' }, { peca: 'x', status: 'original' }, null, 3])).toEqual([
      { peca: 'tela', status: 'original' },
    ])
    expect(lerPecas('nada')).toEqual([])
  })
  it('hoje no fuso de Imperatriz', () => {
    expect(hojeNoBrasil(new Date('2026-12-23T02:30:00Z'))).toBe('2026-12-22')
  })
})
