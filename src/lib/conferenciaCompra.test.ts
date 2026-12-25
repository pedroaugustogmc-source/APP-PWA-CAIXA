import { describe, expect, it } from 'vitest'
import {
  compararComCadastro,
  faltaDoErro,
  faltaParaConcluir,
  juntarLeituras,
  lerPrintDoIphone,
  leituraVazia,
  resumoLeitura,
} from './conferenciaCompra'

const SOBRE_PT = `
Ajustes  Geral
Sobre
Nome  iPhone de Pedro
Versão do iOS  17.5.1
Nome do Modelo  iPhone 13
Número do Modelo  MLPF3BR/A
Número de Série  F2LXK0A1N72Q
Garantia Limitada  Expirou
Músicas  0
Vídeos  12
Fotos  1.203
Aplicativos  48
Capacidade  128 GB
Disponível  52,3 GB
Operadora  Vivo 58.0
Endereço Wi-Fi  A4:C3:F0:12:34:56
IMEI  35 693803 564381 7
IMEI2  35 693803 564380 9
EID  89049032007008882600123456789012
`

const BATERIA_PT = `
Bateria  Saúde da Bateria
Capacidade Máxima  88%
Esta é uma medida da capacidade da bateria em relação a quando era nova.
Desempenho de Pico
Seu aparelho é capaz de oferecer o desempenho de pico normal.
`

// Como a leitura de texto devolve de verdade: acento trocado, GB virando G8, espaços a mais.
const SOBRE_RUIDO = `
Nome do Modelo
iPhone 14 Pro Max
Numero de Serie   HXKQ2LLMP0
Capacidade 256 G8
Disponivel 120,1 GB
IMEI  35 693803 564381 7
`

const SOBRE_EN = `
Model Name iPhone 15 Pro Max
Serial Number G7KQ12ABCD
Capacity 1 TB
IMEI 35 693803 564381 7
`

describe('leitura por print do iPhone', () => {
  it('lê a tela Sobre em português (modelo, capacidade, série e os dois IMEIs)', () => {
    const l = lerPrintDoIphone(SOBRE_PT)
    expect(l.modelo?.nome).toBe('iPhone 13')
    expect(l.capacidadeGb).toBe(128)
    expect(l.serie).toBe('F2LXK0A1N72Q')
    expect(l.imei).toBe('356938035643817')
    expect(l.imei2).toBe('356938035643809')
    expect(l.bateria).toBeNull()
  })

  it('não confunde o espaço Disponível com a capacidade', () => {
    expect(lerPrintDoIphone('Disponível 52 GB\nCapacidade 128 GB').capacidadeGb).toBe(128)
    expect(lerPrintDoIphone('Disponível 64 GB').capacidadeGb).toBeNull()
  })

  it('não confunde "Nome iPhone de Pedro" com o modelo', () => {
    expect(lerPrintDoIphone('Nome  iPhone de Pedro').modelo).toBeNull()
  })

  it('lê a saúde da bateria', () => {
    const l = lerPrintDoIphone(BATERIA_PT)
    expect(l.bateria).toBe(88)
    expect(l.capacidadeGb).toBeNull()
  })

  it('aguenta a leitura com acento trocado, valor na linha de baixo e G8 no lugar de GB', () => {
    const l = lerPrintDoIphone(SOBRE_RUIDO)
    expect(l.modelo?.nome).toBe('iPhone 14 Pro Max')
    expect(l.capacidadeGb).toBe(256)
    expect(l.serie).toBe('HXKQ2LLMP0')
    expect(l.imei).toBe('356938035643817')
  })

  it('lê a tela em inglês, com 1 TB', () => {
    const l = lerPrintDoIphone(SOBRE_EN)
    expect(l.modelo?.nome).toBe('iPhone 15 Pro Max')
    expect(l.capacidadeGb).toBe(1024)
  })

  it('não aceita IMEI com dígito errado', () => {
    expect(lerPrintDoIphone('IMEI 35 693803 564381 8').imei).toBeNull()
  })

  it('descarta capacidade que o modelo nunca teve (leitura errada)', () => {
    expect(lerPrintDoIphone('Nome do Modelo iPhone 15 Pro Max\nCapacidade 128 GB').capacidadeGb).toBeNull()
  })

  it('não aceita bateria fora do possível', () => {
    expect(lerPrintDoIphone('Capacidade Máxima 8%').bateria).toBeNull()
    expect(lerPrintDoIphone('Capacidade Máxima 188%').bateria).toBeNull()
  })

  it('lê a contagem de ciclos', () => {
    expect(lerPrintDoIphone('Contagem de Ciclos  145').ciclos).toBe(145)
  })

  it('junta Sobre + Bateria e resume em uma linha (só o final do IMEI)', () => {
    const l = juntarLeituras(lerPrintDoIphone(SOBRE_PT), lerPrintDoIphone(BATERIA_PT))
    expect(l.bateria).toBe(88)
    expect(resumoLeitura(l)).toBe('iPhone 13 · 128 GB · bateria 88% · IMEI final 3817 · IMEI 2 final 3809 · série F2LXK0A1N72Q')
    expect(leituraVazia(lerPrintDoIphone('foto de um gato'))).toBe(true)
    // Juntar a partir do vazio (como o botão faz) não repete o IMEI como IMEI 2
    const doVazio = juntarLeituras(juntarLeituras(lerPrintDoIphone(''), lerPrintDoIphone('IMEI 35 693803 564381 7')), lerPrintDoIphone(BATERIA_PT))
    expect(doVazio.imei).toBe('356938035643817')
    expect(doVazio.imei2).toBeNull()
  })

  it('aponta o que está diferente do cadastro', () => {
    const l = juntarLeituras(lerPrintDoIphone(SOBRE_PT), lerPrintDoIphone(BATERIA_PT))
    expect(compararComCadastro(l, { modelo: 'iPhone 13', capacidade_gb: 128, bateria_saude: 88, imei: '356938035643817' })).toEqual([])
    const dif = compararComCadastro(l, { modelo: 'IPHONE 14', capacidade_gb: 256, bateria_saude: 90, imei: '490154203237518' })
    expect(dif.map((d) => d.campo)).toEqual(['modelo', 'capacidade', 'bateria', 'imei'])
    // O IMEI 2 do cadastro também vale
    expect(compararComCadastro(l, { modelo: null, capacidade_gb: null, bateria_saude: null, imei: '490154203237518', imei2: '356938035643817' })).toEqual([])
  })
})

describe('checklist da conferência', () => {
  it('só conclui com Face ID, Anatel e tela conferidos e com foto', () => {
    expect(faltaParaConcluir({}, {})).toEqual(['face_id', 'anatel', 'tela'])
    expect(faltaParaConcluir({ face_id: true, anatel: true, tela: true }, { face_id: 1, anatel: 1 })).toEqual(['tela'])
    expect(faltaParaConcluir({ face_id: true, anatel: true, tela: true }, { face_id: 1, anatel: 2, tela: 1 })).toEqual([])
  })

  it('traduz o aviso do banco para os nomes dos itens', () => {
    expect(faltaDoErro('CONFERENCIA_FALTANDO: face_id, tela')).toEqual(['Face ID funcionando', 'Tela conferida'])
    expect(faltaDoErro('outro erro')).toEqual([])
  })
})

import { mensagemErroAmigavel } from './erros'
describe('mensagens do banco na tela', () => {
  it('tira o prefixo técnico da conferência e da consignação, mas mantém o da Loja', () => {
    expect(mensagemErroAmigavel({ code: 'P0001', message: 'CONFERENCIA_CONCLUIDA: a conferência já foi concluída.' })).toBe('a conferência já foi concluída.')
    expect(mensagemErroAmigavel({ code: 'P0001', message: 'CONFERENCIA_FOTO: foto de prova não se altera.' })).toBe('foto de prova não se altera.')
    expect(mensagemErroAmigavel({ code: 'P0001', message: 'CONSIGNADO_ABAIXO_DO_MINIMO: venda abaixo do mínimo.' })).toBe('venda abaixo do mínimo.')
    expect(mensagemErroAmigavel({ code: 'P0001', message: 'PUBLICAR_FALTANDO: fotos' })).toBe('PUBLICAR_FALTANDO: fotos')
  })
})

// Textos exatos devolvidos pelo leitor (tesseract) para prints de teste no layout do iPhone.
const OCR_SOBRE = ['< Geral', 'Sobre', 'Nome', 'iPhone de José', 'Versao do iOS', '17.5.1', 'Nome do Modelo', 'iPhone 13', 'Ndmero do Modelo', 'MLPF3BR/A', 'Ndmero de Série', 'F2LXKOAIN72Q', 'Capacidade', '128 GB', 'Disponivel', '52,3GB', 'Operadora', 'Vivo 58.0', 'IMEI', '35 693803 564381 7', 'IMEI2', '35 693803 564380 9'].join('\n\n')
const OCR_BATERIA = ['< Geral', 'Saude da Bateria', 'Capacidade Maxima', '88%', 'Desempenho de Pico', 'Normal'].join('\n\n')
describe('leitura do texto real do leitor', () => {
  it('lê a tela Sobre do jeito que o leitor devolve (rótulo e valor em linhas separadas)', () => {
    const l = lerPrintDoIphone(OCR_SOBRE)
    expect(l.modelo?.nome).toBe('iPhone 13')
    expect(l.capacidadeGb).toBe(128)
    expect(l.imei).toBe('356938035643817')
    expect(l.imei2).toBe('356938035643809')
    expect(l.serie).toBe('F2LXKOAIN72Q')
  })
  it('lê a bateria do jeito que o leitor devolve', () => {
    expect(lerPrintDoIphone(OCR_BATERIA).bateria).toBe(88)
  })
})

import { juntarFileiras } from './conferenciaCompra'
describe('fileiras da tela', () => {
  it('junta rótulo e valor da mesma fileira, mesmo com o valor um pouco mais alto', () => {
    const t = juntarFileiras([
      { texto: '128 GB', x0: 900, y0: 1040, x1: 1080, y1: 1086 },
      { texto: 'Capacidade', x0: 90, y0: 1046, x1: 380, y1: 1094 },
      { texto: 'Disponivel', x0: 90, y0: 1178, x1: 360, y1: 1226 },
      { texto: '52,3 GB', x0: 880, y0: 1172, x1: 1080, y1: 1220 },
      { texto: '88%', x0: 960, y0: 300, x1: 1080, y1: 346 },
      { texto: 'Capacidade Maxima', x0: 90, y0: 306, x1: 560, y1: 354 },
    ])
    expect(t.split('\n')).toEqual(['Capacidade Maxima  88%', 'Capacidade  128 GB', 'Disponivel  52,3 GB'])
    const l = lerPrintDoIphone(t)
    expect(l.capacidadeGb).toBe(128)
    expect(l.bateria).toBe(88)
  })
  it('não junta fileiras diferentes', () => {
    expect(juntarFileiras([
      { texto: 'IMEI', x0: 90, y0: 2000, x1: 200, y1: 2046 },
      { texto: '35 693803 564381 7', x0: 600, y0: 2002, x1: 1080, y1: 2048 },
      { texto: 'IMEI2', x0: 90, y0: 2132, x1: 230, y1: 2178 },
      { texto: '35 693803 564380 9', x0: 600, y0: 2130, x1: 1080, y1: 2176 },
    ])).toBe('IMEI  35 693803 564381 7\nIMEI2  35 693803 564380 9')
  })
})
