import { describe, expect, it } from 'vitest'
import { assistenteDesconto, fraseDosFatos, reais } from './desconto'

const BASE = { precoCentavos: 239_000, custoCentavos: 194_000, lucroMinimoCentavos: 25_000 }
const FATOS = { bateria: 88, todoOriginal: true, anatel: true }

describe('assistente de desconto', () => {
  it('calcula o último preço (custo + lucro mínimo, para cima em R$ 50) e a folga', () => {
    const r = assistenteDesconto(BASE)
    expect(r.piso).toBe(220_000)
    expect(r.folga).toBe(19_000)
  })

  it('monta os passos da negociação com o lucro de cada um', () => {
    const r = assistenteDesconto(BASE)
    expect(r.passos).toEqual([
      { rotulo: '1ª oferta', preco: 234_000, lucro: 40_000 },
      { rotulo: 'Para fechar hoje', preco: 229_000, lucro: 35_000 },
      { rotulo: 'Último preço', preco: 220_000, lucro: 26_000 },
    ])
  })

  it('escreve as respostas no tom do Pedro, só com o que é verdade', () => {
    const r = assistenteDesconto({ ...BASE, fatos: FATOS })
    expect(r.respostas.map((x) => x.texto)).toEqual([
      'Consigo fazer por R$ 2.340 no Pix. Ele tá com 88% de bateria, é todo original e tem o IMEI conferido na Anatel.',
      'Pra fechar hoje, deixo por R$ 2.290 no Pix. Abaixo disso não consigo.',
      'Meu último preço nele é R$ 2.200 no Pix. Se quiser, já separo pra você.',
    ])
    // sem os fatos, não inventa nada
    expect(assistenteDesconto(BASE).respostas[0]!.texto).toBe('Consigo fazer por R$ 2.340 no Pix.')
    expect(fraseDosFatos({ bateria: 91 })).toBe('Ele tá com 91% de bateria.')
    expect(fraseDosFatos({ todoOriginal: true, anatel: true })).toBe('Ele é todo original e tem o IMEI conferido na Anatel.')
    expect(fraseDosFatos({})).toBe('')
  })

  it('proposta acima do mínimo: aceita, com o lucro', () => {
    const a = assistenteDesconto({ ...BASE, ofertaCentavos: 222_000 }).avaliacao!
    expect(a.tipo).toBe('aceita')
    expect(a.lucro).toBe(28_000)
    expect(a.frase).toBe('Fechado, R$ 2.220 no Pix. Me passa seu nome que eu já separo.')
  })

  it('proposta abaixo do mínimo: contraproposta no meio do caminho, nunca abaixo do mínimo', () => {
    const a = assistenteDesconto({ ...BASE, ofertaCentavos: 210_000 }).avaliacao!
    expect(a.tipo).toBe('contraproposta')
    expect(a.contraproposta).toBe(225_000)
    expect(a.lucroContraproposta).toBe(31_000)
    expect(a.lucro).toBe(16_000)
    expect(a.frase).toBe('Por R$ 2.100 não consigo, mas faço R$ 2.250 no Pix.')
    const baixa = assistenteDesconto({ ...BASE, ofertaCentavos: 150_000 }).avaliacao!
    expect(baixa.contraproposta).toBe(220_000) // o meio daria 194.500: fica no mínimo
  })

  it('proposta igual ou acima do preço: sem desconto', () => {
    expect(assistenteDesconto({ ...BASE, ofertaCentavos: 239_000 }).avaliacao!.tipo).toBe('sem_desconto')
  })

  it('preço já no mínimo: segura o preço', () => {
    const r = assistenteDesconto({ ...BASE, precoCentavos: 220_000, fatos: { bateria: 88 } })
    expect(r.passos).toEqual([])
    expect(r.respostas).toEqual([{ titulo: 'Segurar o preço', texto: 'Esse já tá no menor preço que eu consigo fazer: R$ 2.200 no Pix. Ele tá com 88% de bateria.' }])
  })

  it('folga pequena (menos de R$ 100): não repete preço', () => {
    const r = assistenteDesconto({ ...BASE, precoCentavos: 225_000 })
    expect(r.passos.map((p) => p.preco)).toEqual([220_000])
    expect(r.respostas.map((x) => x.titulo)).toEqual(['1ª oferta', 'Último preço'])
  })

  it('sem custo cadastrado: não calcula mínimo e avisa', () => {
    const r = assistenteDesconto({ ...BASE, custoCentavos: null })
    expect(r.semCusto).toBe(true)
    expect(r.piso).toBeNull()
    expect(r.passos).toEqual([])
  })

  it('consignado: o mínimo é o do dono e o lucro é a comissão', () => {
    const r = assistenteDesconto({
      precoCentavos: 195_000,
      custoCentavos: null,
      lucroMinimoCentavos: 25_000,
      consignado: { precoMinimoCentavos: 180_000, lucroCentavos: (p) => Math.max(Math.round(p * 0.1), 20_000) },
    })
    expect(r.piso).toBe(180_000)
    expect(r.passos.at(-1)).toEqual({ rotulo: 'Último preço', preco: 180_000, lucro: 20_000 })
  })

  it('formata reais', () => {
    expect(reais(234_000)).toBe('R$ 2.340')
    expect(reais(234_050)).toBe('R$ 2.340,50')
  })
})
