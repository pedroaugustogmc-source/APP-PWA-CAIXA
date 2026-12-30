// Cores do app tiradas da logo da loja (pedido do Pedro, 24/12/2026).
// A cor mais marcante da logo vira o destaque; a mais escura vira o tom principal (botões e textos);
// o fundo, as linhas e os cinzas ganham um toque da cor da logo. Toda combinação de texto e fundo
// é conferida pela regra de contraste da WCAG (4,5:1 ou mais): a tela continua fácil de ler.

export type Tema = Record<string, string>

/** Os nomes de cor que o app usa (iguais aos do index.css). Só estes podem ser trocados. */
export const CHAVES_TEMA = [
  'grafite', 'terracota', 'creme', 'papel', 'suave', 'vitrine', 'linha', 'linha-forte',
  'brand', 'brand-hover', 'brand-active',
  'slate-50', 'slate-100', 'slate-200', 'slate-300', 'slate-400', 'slate-500', 'slate-600', 'slate-700', 'slate-800', 'slate-900', 'slate-950',
  'white',
] as const

const HEX = /^#[0-9a-f]{6}$/i

export interface Hsl {
  h: number
  s: number
  l: number
}

export function rgbParaHsl(r: number, g: number, b: number): Hsl {
  const rn = r / 255, gn = g / 255, bn = b / 255
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn)
  const l = (max + min) / 2
  if (max === min) return { h: 0, s: 0, l }
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h = 0
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0)
  else if (max === gn) h = (bn - rn) / d + 2
  else h = (rn - gn) / d + 4
  return { h: h * 60, s, l }
}

export function hslParaHex({ h, s, l }: Hsl): string {
  const sat = Math.max(0, Math.min(1, s))
  const lum = Math.max(0, Math.min(1, l))
  const c = (1 - Math.abs(2 * lum - 1)) * sat
  const hh = (((h % 360) + 360) % 360) / 60
  const x = c * (1 - Math.abs((hh % 2) - 1))
  const [r1, g1, b1] = hh < 1 ? [c, x, 0] : hh < 2 ? [x, c, 0] : hh < 3 ? [0, c, x] : hh < 4 ? [0, x, c] : hh < 5 ? [x, 0, c] : [c, 0, x]
  const m = lum - c / 2
  const hex = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, '0')
  return `#${hex(r1)}${hex(g1)}${hex(b1)}`
}

function hexParaRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** Luminância relativa (WCAG). */
function luminancia(hex: string): number {
  const canal = (v: number) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  const [r, g, b] = hexParaRgb(hex)
  return 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b)
}

/** Contraste entre duas cores (1 a 21). */
export function contraste(a: string, b: string): number {
  const la = luminancia(a), lb = luminancia(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

/** Escurece a cor (mesmo tom) até ter o contraste pedido sobre o fundo. */
function escurecerAte(cor: Hsl, fundo: string, minimo: number): string {
  const c = { ...cor }
  let hex = hslParaHex(c)
  for (let i = 0; i < 100 && contraste(hex, fundo) < minimo && c.l > 0; i++) {
    c.l = Math.max(0, c.l - 0.01)
    hex = hslParaHex(c)
  }
  return hex
}

export interface CoresDaLogo {
  /** A cor mais marcante (colorida) da logo, se houver. */
  destaque: Hsl | null
  /** A cor escura da logo, se houver. */
  escura: Hsl | null
}

/**
 * Lê os pixels da logo (RGBA) e acha a cor de destaque e a cor escura.
 * Ignora transparente, quase branco e quase preto puro na escolha do destaque.
 */
export function coresDaLogo(pixels: Uint8ClampedArray | number[]): CoresDaLogo {
  const caixas = new Map<number, { r: number; g: number; b: number; n: number }>()
  let opacos = 0
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    const a = pixels[i + 3]!
    if (a < 200) continue
    const r = pixels[i]!, g = pixels[i + 1]!, b = pixels[i + 2]!
    opacos++
    const chave = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4)
    const cx = caixas.get(chave) ?? { r: 0, g: 0, b: 0, n: 0 }
    cx.r += r; cx.g += g; cx.b += b; cx.n++
    caixas.set(chave, cx)
  }
  if (opacos === 0) return { destaque: null, escura: null }
  let melhorDestaque: { hsl: Hsl; peso: number } | null = null
  let escuras = { r: 0, g: 0, b: 0, n: 0 }
  for (const cx of caixas.values()) {
    const hsl = rgbParaHsl(cx.r / cx.n, cx.g / cx.n, cx.b / cx.n)
    if (hsl.s >= 0.25 && hsl.l >= 0.15 && hsl.l <= 0.8) {
      const peso = cx.n * hsl.s
      if (!melhorDestaque || peso > melhorDestaque.peso) melhorDestaque = { hsl, peso }
    }
    if (hsl.l < 0.25) escuras = { r: escuras.r + cx.r, g: escuras.g + cx.g, b: escuras.b + cx.b, n: escuras.n + cx.n }
  }
  // Destaque precisa ocupar pelo menos 2% da logo, senão é detalhe (ou borda serrilhada).
  const destaque = melhorDestaque && melhorDestaque.peso / melhorDestaque.hsl.s >= opacos * 0.02 ? melhorDestaque.hsl : null
  const escura = escuras.n >= opacos * 0.02 ? rgbParaHsl(escuras.r / escuras.n, escuras.g / escuras.n, escuras.b / escuras.n) : null
  return { destaque, escura }
}

/** Monta todas as cores do app a partir das cores da logo. Sempre com contraste de leitura. */
export function temaDasCores({ destaque, escura }: CoresDaLogo): Tema | null {
  if (!destaque && !escura) return null
  const base = destaque ?? escura!
  const h = base.h
  const sDestaque = destaque ? destaque.s : 0
  const tinta = Math.min(sDestaque * 0.35, 0.3)

  const creme = hslParaHex({ h, s: tinta, l: 0.972 })
  const papel = hslParaHex({ h, s: Math.min(sDestaque * 0.3, 0.25), l: 0.995 })
  const vitrine = hslParaHex({ h, s: Math.min(sDestaque * 0.3, 0.22), l: 0.935 })
  const linha = hslParaHex({ h, s: Math.min(sDestaque * 0.22, 0.16), l: 0.865 })
  const linhaForte = hslParaHex({ h, s: Math.min(sDestaque * 0.22, 0.14), l: 0.785 })

  // Tom principal (botões, títulos): a cor escura da logo, ou o tom do destaque bem escuro.
  const escuraBase: Hsl = escura ? { ...escura, l: Math.min(escura.l, 0.2) } : { h, s: Math.min(sDestaque, 0.3), l: 0.17 }
  const grafite = escurecerAte(escuraBase, creme, 12)
  const g = rgbParaHsl(...hexParaRgb(grafite))
  const brandHover = hslParaHex({ ...g, l: g.l * 0.72 })
  const brandActive = hslParaHex({ ...g, l: g.l * 0.45 })

  // Destaque (links, avisos): a cor da logo, escurecida só o necessário para ler sobre o fundo.
  const terracota = destaque ? escurecerAte(destaque, creme, 4.6) : grafite

  const neutro = { h: escura ? escura.h : h, s: Math.min((escura ? escura.s : sDestaque) * 0.25, 0.1) }
  const suave = escurecerAte({ ...neutro, l: 0.38 }, vitrine, 5.2)
  const slate400 = escurecerAte({ ...neutro, l: 0.58 }, creme, 3)
  const slate500 = escurecerAte({ ...neutro, l: 0.45 }, creme, 4.6)
  const slate700 = hslParaHex({ ...neutro, l: 0.28 })
  const slate800 = hslParaHex({ ...neutro, l: 0.22 })

  return {
    grafite,
    terracota,
    creme,
    papel,
    suave,
    vitrine,
    linha,
    'linha-forte': linhaForte,
    brand: grafite,
    'brand-hover': brandHover,
    'brand-active': brandActive,
    'slate-50': creme,
    'slate-100': vitrine,
    'slate-200': linha,
    'slate-300': linhaForte,
    'slate-400': slate400,
    'slate-500': slate500,
    'slate-600': suave,
    'slate-700': slate700,
    'slate-800': slate800,
    'slate-900': grafite,
    'slate-950': brandActive,
    white: papel,
  }
}

/** Só deixa passar nomes conhecidos com valor #RRGGBB (mesma regra do banco). */
export function temaSeguro(t: unknown): Tema | null {
  if (!t || typeof t !== 'object' || Array.isArray(t)) return null
  const saida: Tema = {}
  for (const chave of CHAVES_TEMA) {
    const v = (t as Record<string, unknown>)[chave]
    if (typeof v === 'string' && HEX.test(v)) saida[chave] = v.toLowerCase()
  }
  return Object.keys(saida).length ? saida : null
}

/* ---------- Modo escuro do painel (fila aprovada pelo Pedro, 25/12/2026) ---------- */

/** Cores que não vêm da logo, mas mudam no modo escuro (dinheiro, avisos e o cartão escuro do Início). */
export const CHAVES_EXTRAS = ['alerta', 'ok', 'profit', 'loss', 'stale', 'noite', 'noite-texto'] as const

/**
 * Paleta escura: fundo quase preto quente, cartões um tom acima, texto creme.
 * Contraste conferido (WCAG 4,5:1 ou mais) de cada texto sobre o fundo e sobre o cartão.
 */
export const PALETA_ESCURA: Tema = {
  grafite: '#ebe8e1',
  terracota: '#d27c4a',
  creme: '#151614',
  papel: '#1e1f1d',
  suave: '#aaa69d',
  vitrine: '#262724',
  linha: '#33342f',
  'linha-forte': '#46473f',
  brand: '#ebe8e1',
  'brand-hover': '#ffffff',
  'brand-active': '#d6d2c9',
  'slate-50': '#151614',
  'slate-100': '#262724',
  'slate-200': '#33342f',
  'slate-300': '#46473f',
  'slate-400': '#8a877f',
  'slate-500': '#a19e95',
  'slate-600': '#aaa69d',
  'slate-700': '#c6c2b9',
  'slate-800': '#dbd7ce',
  'slate-900': '#ebe8e1',
  'slate-950': '#f6f3ec',
  white: '#1e1f1d',
  alerta: '#ea9a70',
  ok: '#7fc792',
  profit: '#7fc792',
  loss: '#f0846a',
  stale: '#e2ad58',
  noite: '#2a2b28',
  'noite-texto': '#f4f1ea',
}

/** Clareia a cor (mesmo tom) até ter o contraste pedido sobre um fundo escuro. */
function clarearAte(cor: Hsl, fundo: string, minimo: number): string {
  const c = { ...cor }
  let hex = hslParaHex(c)
  for (let i = 0; i < 100 && contraste(hex, fundo) < minimo && c.l < 1; i++) {
    c.l = Math.min(1, c.l + 0.01)
    hex = hslParaHex(c)
  }
  return hex
}

/** A paleta escura; com logo, o destaque continua sendo a cor da logo (clareada para ler bem no escuro). */
export function paletaEscura(claro: Tema | null): Tema {
  const p = { ...PALETA_ESCURA }
  if (claro?.terracota) {
    const [r, g, b] = hexParaRgb(claro.terracota)
    p.terracota = clarearAte(rgbParaHsl(r, g, b), p.papel!, 4.6)
  }
  return p
}

let ultimoTema: Tema | null = null
let escuro = false

/** Liga ou desliga o modo escuro (quem decide é modoEscuro.ts: preferência + só dentro do painel). */
export function definirEscuro(sim: boolean): void {
  if (escuro === sim) return
  escuro = sim
  aplicarTema(ultimoTema)
}

/**
 * Aplica as cores no app inteiro (painel e loja), por cima das cores padrão.
 * As cores claras ficam sempre guardadas em --claro-*: o que o cliente vê (modo apresentação) usa essas.
 */
export function aplicarTema(t: Tema | null): void {
  ultimoTema = t
  if (typeof document === 'undefined') return
  const raiz = document.documentElement
  for (const chave of [...CHAVES_TEMA, ...CHAVES_EXTRAS]) {
    raiz.style.removeProperty(`--color-${chave}`)
    raiz.style.removeProperty(`--claro-${chave}`)
  }
  const seguro = temaSeguro(t)
  if (seguro) for (const [chave, valor] of Object.entries(seguro)) raiz.style.setProperty(`--claro-${chave}`, valor)
  if (escuro) for (const [chave, valor] of Object.entries(paletaEscura(seguro))) raiz.style.setProperty(`--color-${chave}`, valor)
  else if (seguro) for (const [chave, valor] of Object.entries(seguro)) raiz.style.setProperty(`--color-${chave}`, valor)
  raiz.dataset.tema = escuro ? 'escuro' : 'claro'
  raiz.style.colorScheme = escuro ? 'dark' : 'light'
  const fundo = escuro ? PALETA_ESCURA.creme! : (seguro?.creme ?? '#f9f7f2')
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', fundo)
}
