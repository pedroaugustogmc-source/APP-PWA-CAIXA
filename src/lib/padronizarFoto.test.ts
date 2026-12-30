import { describe, expect, it } from 'vitest'
import { aplicarTabelas, calcularNiveis, montarTabelas, NIVEIS_NEUTROS, retanguloDoCorte } from './padronizarFoto'

/** Foto falsa (RGBA) a partir de uma lista de cores, repetidas até `total` pixels. */
function foto(cores: [number, number, number][], total = 4000): Uint8ClampedArray {
  const px = new Uint8ClampedArray(total * 4)
  for (let i = 0; i < total; i++) {
    const [r, g, b] = cores[i % cores.length]!
    px[i * 4] = r
    px[i * 4 + 1] = g
    px[i * 4 + 2] = b
    px[i * 4 + 3] = 255
  }
  return px
}

const cinzas = (de: number, ate: number): [number, number, number][] => Array.from({ length: ate - de + 1 }, (_, i) => [de + i, de + i, de + i])

describe('retanguloDoCorte', () => {
  it('foto deitada: o maior 4:5 que cabe, no centro', () => {
    expect(retanguloDoCorte(4000, 3000, 4 / 5)).toEqual({ x: 800, y: 0, w: 2400, h: 3000 })
  })

  it('foto em pé (3:4): usa a largura toda e corta em cima e embaixo', () => {
    expect(retanguloDoCorte(3000, 4000, 4 / 5)).toEqual({ x: 0, y: 125, w: 3000, h: 3750 })
  })

  it('zoom 2 corta metade da largura e da altura', () => {
    const r = retanguloDoCorte(4000, 3000, 4 / 5, { cx: 0.5, cy: 0.5, zoom: 2 })
    expect(r.w).toBe(1200)
    expect(r.h).toBe(1500)
    expect(r.x).toBe(1400)
    expect(r.y).toBe(750)
  })

  it('arrastado para a beira: nunca sai da foto', () => {
    const r = retanguloDoCorte(4000, 3000, 4 / 5, { cx: 0, cy: 1, zoom: 2 })
    expect(r.x).toBe(0)
    expect(r.y + r.h).toBe(3000)
    const r2 = retanguloDoCorte(4000, 3000, 4 / 5, { cx: 1, cy: 0, zoom: 1 })
    expect(r2.x + r2.w).toBe(4000)
    expect(r2.y).toBe(0)
  })

  it('zoom fora da faixa fica entre 1 e 4', () => {
    expect(retanguloDoCorte(4000, 3000, 4 / 5, { cx: 0.5, cy: 0.5, zoom: 0.2 })).toEqual(retanguloDoCorte(4000, 3000, 4 / 5))
    expect(retanguloDoCorte(4000, 3000, 4 / 5, { cx: 0.5, cy: 0.5, zoom: 10 }).w).toBe(600)
  })

  it('foto minúscula não quebra', () => {
    const r = retanguloDoCorte(1, 1, 4 / 5, { cx: 0.5, cy: 0.5, zoom: 4 })
    expect(r.w).toBeGreaterThanOrEqual(1)
    expect(r.h).toBeGreaterThanOrEqual(1)
  })
})

describe('calcularNiveis', () => {
  it('foto lisa (uma cor só): não mexe', () => {
    expect(calcularNiveis(foto([[120, 120, 120]]))).toBe(NIVEIS_NEUTROS)
  })

  it('sem pixels: não mexe', () => {
    expect(calcularNiveis(new Uint8ClampedArray(0))).toBe(NIVEIS_NEUTROS)
  })

  it('foto escura e lavada: estica os tons, sem passar dos limites', () => {
    const n = calcularNiveis(foto(cinzas(30, 170)), 1)
    expect(n.preto).toBeGreaterThanOrEqual(30)
    expect(n.preto).toBeLessThanOrEqual(40)
    expect(n.branco).toBe(200) // no máximo leva o 200 ao branco
    expect(n.gama).toBeGreaterThanOrEqual(0.7)
    expect(n.gama).toBeLessThanOrEqual(1.45)
  })

  it('foto que já usa todos os tons fica quase igual', () => {
    const n = calcularNiveis(foto(cinzas(0, 255)), 1)
    expect(n.preto).toBeLessThanOrEqual(2)
    expect(n.branco).toBeGreaterThanOrEqual(253)
    expect(Math.abs(n.gama - 1)).toBeLessThan(0.05)
  })

  it('fundo neutro amarelado: corrige de leve a cor (no máximo 5%)', () => {
    const fundo: [number, number, number][] = cinzas(60, 220).map(([v]) => [Math.min(255, v + 8), Math.min(255, v + 4), Math.max(0, v - 6)])
    const n = calcularNiveis(foto(fundo), 1)
    expect(n.ganho[0]).toBeLessThan(1)
    expect(n.ganho[2]).toBeGreaterThan(1)
    for (const g of n.ganho) {
      expect(g).toBeGreaterThanOrEqual(0.95)
      expect(g).toBeLessThanOrEqual(1.05)
    }
  })

  it('aparelho colorido sem fundo neutro: não mexe na cor', () => {
    const azul: [number, number, number][] = cinzas(40, 200).map(([v]) => [Math.round(v * 0.3), Math.round(v * 0.5), v])
    expect(calcularNiveis(foto(azul), 1).ganho).toEqual([1, 1, 1])
  })
})

describe('montarTabelas e aplicarTabelas', () => {
  it('níveis neutros e brilho 0: cada tom continua o mesmo', () => {
    const [r, g, b] = montarTabelas(NIVEIS_NEUTROS, 0)
    for (let v = 0; v < 256; v++) {
      expect(r[v]).toBe(v)
      expect(g[v]).toBe(v)
      expect(b[v]).toBe(v)
    }
  })

  it('tabelas sempre crescem (nenhum tom inverte)', () => {
    const [r] = montarTabelas({ preto: 30, branco: 210, gama: 0.8, ganho: [1, 1, 1] }, 2)
    for (let v = 1; v < 256; v++) expect(r[v]!).toBeGreaterThanOrEqual(r[v - 1]!)
  })

  it('brilho + clareia e brilho − escurece o meio dos tons', () => {
    const meio = (b: number) => montarTabelas(NIVEIS_NEUTROS, b)[0][128]!
    expect(meio(1)).toBeGreaterThan(meio(0))
    expect(meio(3)).toBeGreaterThan(meio(1))
    expect(meio(-1)).toBeLessThan(meio(0))
    expect(meio(-3)).toBeLessThan(meio(-1))
  })

  it('brilho fora da faixa fica em ±3', () => {
    expect(montarTabelas(NIVEIS_NEUTROS, 9)[0][128]).toBe(montarTabelas(NIVEIS_NEUTROS, 3)[0][128])
    expect(montarTabelas(NIVEIS_NEUTROS, -9)[0][128]).toBe(montarTabelas(NIVEIS_NEUTROS, -3)[0][128])
  })

  it('aplica nos pixels e não mexe na transparência', () => {
    const px = new Uint8ClampedArray([40, 120, 200, 77])
    aplicarTabelas(px, montarTabelas({ preto: 40, branco: 200, gama: 1, ganho: [1, 1, 1] }, 0))
    expect(px[0]).toBe(0)
    expect(px[1]).toBe(Math.round((255 * 80) / 160))
    expect(px[2]).toBe(255)
    expect(px[3]).toBe(77)
  })
})
