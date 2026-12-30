import { describe, expect, it } from 'vitest'
import { contraste, coresDaLogo, temaDasCores, temaSeguro, CHAVES_TEMA, type Tema } from './temaDaLogo'

/** Logo de teste: blocos de cor (RGBA), com fundo transparente. */
function logo(blocos: { cor: [number, number, number]; pixels: number }[], transparentes = 0): Uint8ClampedArray {
  const total = blocos.reduce((t, b) => t + b.pixels, 0) + transparentes
  const px = new Uint8ClampedArray(total * 4)
  let i = 0
  for (const b of blocos) for (let k = 0; k < b.pixels; k++, i += 4) px.set([...b.cor, 255], i)
  return px
}

function conferirLeitura(t: Tema) {
  expect(contraste(t.grafite!, t.creme!)).toBeGreaterThanOrEqual(12) // texto e botão principal
  expect(contraste(t.creme!, t.grafite!)).toBeGreaterThanOrEqual(12) // texto claro no botão escuro
  expect(contraste(t.terracota!, t.creme!)).toBeGreaterThanOrEqual(4.5) // links e destaques
  expect(contraste(t.terracota!, t.papel!)).toBeGreaterThanOrEqual(4.5)
  expect(contraste(t.suave!, t.vitrine!)).toBeGreaterThanOrEqual(4.5) // textos de apoio
  expect(contraste(t.suave!, t.papel!)).toBeGreaterThanOrEqual(4.5)
  expect(contraste(t['slate-500']!, t.creme!)).toBeGreaterThanOrEqual(4.5)
  expect(contraste(t['slate-400']!, t.grafite!)).toBeGreaterThanOrEqual(3) // rótulo no cartão escuro
  for (const v of Object.values(t)) expect(v).toMatch(/^#[0-9a-f]{6}$/)
  for (const k of Object.keys(t)) expect(CHAVES_TEMA as readonly string[]).toContain(k)
}

describe('cores tiradas da logo', () => {
  it('logo vermelha com letra preta: destaque vermelho, tom principal escuro', () => {
    const c = coresDaLogo(logo([{ cor: [200, 30, 40], pixels: 400 }, { cor: [20, 20, 22], pixels: 300 }, { cor: [255, 255, 255], pixels: 300 }], 500))
    expect(c.destaque!.h < 10 || c.destaque!.h > 350).toBe(true) // vermelho (o círculo de cor dá a volta no 360)
    expect(c.escura!.l).toBeLessThan(0.2)
    const t = temaDasCores(c)!
    conferirLeitura(t)
  })

  it('logo azul clara: escurece o azul só o necessário para ler', () => {
    const c = coresDaLogo(logo([{ cor: [80, 170, 240], pixels: 800 }], 200))
    const t = temaDasCores(c)!
    conferirLeitura(t)
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(t.terracota!.slice(i, i + 2), 16))
    expect(b!).toBeGreaterThan(r!) // continua azul
    expect(b!).toBeGreaterThan(g!)
  })

  it('logo amarela (difícil de ler): vira um tom legível', () => {
    const t = temaDasCores(coresDaLogo(logo([{ cor: [250, 210, 20], pixels: 900 }])))!
    conferirLeitura(t)
  })

  it('logo preto e branco: tema neutro, sem cor inventada', () => {
    const c = coresDaLogo(logo([{ cor: [15, 15, 15], pixels: 500 }, { cor: [250, 250, 250], pixels: 500 }]))
    expect(c.destaque).toBeNull()
    const t = temaDasCores(c)!
    conferirLeitura(t)
    expect(t.terracota).toBe(t.grafite)
  })

  it('a cor da PhoneItz (terracota) gera um tema legível', () => {
    const t = temaDasCores(coresDaLogo(logo([{ cor: [173, 92, 48], pixels: 300 }, { cor: [44, 45, 43], pixels: 300 }])))!
    conferirLeitura(t)
  })

  it('detalhe pequeno (menos de 2% da logo) não vira destaque', () => {
    const c = coresDaLogo(logo([{ cor: [10, 10, 10], pixels: 990 }, { cor: [0, 200, 0], pixels: 10 }]))
    expect(c.destaque).toBeNull()
  })

  it('logo toda transparente ou branca: sem tema', () => {
    expect(temaDasCores(coresDaLogo(logo([], 100)))).toBeNull()
    expect(temaDasCores(coresDaLogo(logo([{ cor: [255, 255, 255], pixels: 100 }])))).toBeNull()
  })
})

describe('temaSeguro', () => {
  it('deixa passar só nomes conhecidos com #RRGGBB', () => {
    expect(temaSeguro({ grafite: '#112233', terracota: 'red', 'x;y': '#000000', creme: '#FFFFFF' })).toEqual({ grafite: '#112233', creme: '#ffffff' })
  })
  it('recusa o que não é lista de cores', () => {
    expect(temaSeguro(null)).toBeNull()
    expect(temaSeguro([1, 2])).toBeNull()
    expect(temaSeguro({ grafite: 'url(javascript:alert(1))' })).toBeNull()
  })
})

describe('modo escuro do painel', () => {
  it('a paleta escura tem todas as cores que o app usa', async () => {
    const { PALETA_ESCURA, CHAVES_EXTRAS } = await import('./temaDaLogo')
    for (const k of [...CHAVES_TEMA, ...CHAVES_EXTRAS]) expect(PALETA_ESCURA[k], k).toMatch(/^#[0-9a-f]{6}$/)
  })

  it('todo texto lê bem no escuro (4,5:1 ou mais) sobre o fundo e sobre o cartão', async () => {
    const { PALETA_ESCURA: p } = await import('./temaDaLogo')
    for (const texto of ['grafite', 'suave', 'terracota', 'profit', 'loss', 'stale', 'alerta', 'slate-500', 'slate-600', 'slate-700']) {
      for (const fundo of ['creme', 'papel', 'vitrine']) expect(contraste(p[texto]!, p[fundo]!), `${texto} sobre ${fundo}`).toBeGreaterThanOrEqual(4.5)
    }
    // Botão principal invertido: texto (creme escuro) sobre o botão (grafite claro).
    expect(contraste(p.creme!, p.grafite!)).toBeGreaterThanOrEqual(4.5)
    // Cartão do mês: texto sobre a "noite".
    expect(contraste(p['noite-texto']!, p.noite!)).toBeGreaterThanOrEqual(4.5)
  })

  it('com logo, o destaque continua a cor da logo, clareada até ler bem no escuro', async () => {
    const { paletaEscura } = await import('./temaDaLogo')
    const azulEscuro = paletaEscura({ terracota: '#1f3a8a' } as Tema)
    expect(contraste(azulEscuro.terracota!, azulEscuro.papel!)).toBeGreaterThanOrEqual(4.6)
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(azulEscuro.terracota!.slice(i, i + 2), 16))
    expect(b!).toBeGreaterThan(r!) // continua azul
    expect(b!).toBeGreaterThan(g!)
    expect(paletaEscura(null).terracota).toBe('#d27c4a')
  })
})
