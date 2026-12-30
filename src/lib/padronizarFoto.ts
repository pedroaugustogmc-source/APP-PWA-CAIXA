// Fotos padronizadas no próprio celular (aprovado pelo Pedro, 25/12/2026, noite: "SIM"):
// brilho (luz automática + ajuste fino), corte (enquadrar arrastando e com zoom) e proporção fixa 4:5.
// Tudo roda no aparelho, antes de enviar: nada da foto original sai do celular.

/** Ajuste escolhido no editor. Sem ajuste: corte pelo centro e foto como veio. */
export interface AjusteFoto {
  /** Centro do corte (0 a 1 na largura e na altura da foto) e zoom (1 = o maior 4:5 que cabe). */
  recorte?: { cx: number; cy: number; zoom: number }
  /** Luz automática: estica os tons e acerta a exposição para todas as fotos ficarem iguais. */
  luz?: boolean
  /** Ajuste fino de brilho, em passos de -3 a +3. */
  brilho?: number
}

export interface Niveis {
  preto: number
  branco: number
  gama: number
  ganho: [number, number, number]
}

export const NIVEIS_NEUTROS: Niveis = { preto: 0, branco: 255, gama: 1, ganho: [1, 1, 1] }

const limitar = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

/** Retângulo do corte 4:5 dentro de uma foto de `w`×`h`, com centro e zoom; sempre dentro da foto. */
export function retanguloDoCorte(w: number, h: number, proporcao: number, recorte?: AjusteFoto['recorte']): { x: number; y: number; w: number; h: number } {
  let cw = w
  let ch = Math.round(w / proporcao)
  if (ch > h) {
    ch = h
    cw = Math.round(h * proporcao)
  }
  const zoom = limitar(recorte?.zoom ?? 1, 1, 4)
  cw = Math.max(1, Math.round(cw / zoom))
  ch = Math.max(1, Math.round(ch / zoom))
  const cx = (recorte?.cx ?? 0.5) * w
  const cy = (recorte?.cy ?? 0.5) * h
  const x = Math.round(limitar(cx - cw / 2, 0, w - cw))
  const y = Math.round(limitar(cy - ch / 2, 0, h - ch))
  return { x, y, w: cw, h: ch }
}

/**
 * Luz automática a partir dos pixels (RGBA). Estica os tons entre os 0,5% mais escuros e os 0,5% mais claros
 * (sem exagerar numa foto que já é escura ou clara de propósito), põe o meio dos tons perto do meio e corrige
 * de leve a cor do fundo neutro (só pelos pixels sem cor, para não mudar a cor do aparelho).
 */
export function calcularNiveis(pixels: Uint8ClampedArray, passo = 4): Niveis {
  const hist = new Uint32Array(256)
  let n = 0
  let neutros = 0
  let sr = 0
  let sg = 0
  let sb = 0
  for (let i = 0; i < pixels.length; i += 4 * passo) {
    const r = pixels[i]!
    const g = pixels[i + 1]!
    const b = pixels[i + 2]!
    const y = Math.round(0.299 * r + 0.587 * g + 0.114 * b)
    hist[y]!++
    n++
    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    // fundo neutro: pouca cor, nem estourado nem preto
    if (max - min < 18 && y > 40 && y < 235) {
      neutros++
      sr += r
      sg += g
      sb += b
    }
  }
  if (!n) return NIVEIS_NEUTROS
  const percentil = (p: number) => {
    const alvo = n * p
    let acc = 0
    for (let v = 0; v < 256; v++) {
      acc += hist[v]!
      if (acc >= alvo) return v
    }
    return 255
  }
  const maisEscuro = percentil(0.005)
  const maisClaro = percentil(0.995)
  // Foto quase lisa (fundo de uma cor só): não há tons para esticar, fica como veio.
  if (maisClaro - maisEscuro < 24) return NIVEIS_NEUTROS
  // Não exagera: no máximo leva o tom 40 ao preto e o 200 ao branco.
  const preto = Math.min(maisEscuro, 40)
  const branco = Math.max(maisClaro, 200)
  const mediana = percentil(0.5)
  const m = limitar((mediana - preto) / (branco - preto), 0.05, 0.95)
  const gama = limitar(Math.log(0.5) / Math.log(m), 0.7, 1.45)
  let ganho: [number, number, number] = [1, 1, 1]
  if (neutros >= n * 0.15) {
    const media = (sr + sg + sb) / (3 * neutros)
    ganho = [limitar(media / (sr / neutros), 0.95, 1.05), limitar(media / (sg / neutros), 0.95, 1.05), limitar(media / (sb / neutros), 0.95, 1.05)]
  }
  return { preto, branco, gama, ganho }
}

/** Tabelas (uma por canal) com a luz automática e o ajuste fino de brilho (cada passo ≈ 12%). */
export function montarTabelas(niveis: Niveis, brilho = 0): [Uint8ClampedArray, Uint8ClampedArray, Uint8ClampedArray] {
  const passo = limitar(Math.round(brilho), -3, 3)
  const gama = niveis.gama * 1.12 ** -passo
  const faixa = Math.max(1, niveis.branco - niveis.preto)
  const tabela = (ganho: number) => {
    const t = new Uint8ClampedArray(256)
    for (let v = 0; v < 256; v++) {
      const x = limitar((v * ganho - niveis.preto) / faixa, 0, 1)
      t[v] = Math.round(255 * x ** gama)
    }
    return t
  }
  return [tabela(niveis.ganho[0]), tabela(niveis.ganho[1]), tabela(niveis.ganho[2])]
}

/** Aplica as tabelas nos pixels (RGBA), no lugar. */
export function aplicarTabelas(pixels: Uint8ClampedArray, [tr, tg, tb]: [Uint8ClampedArray, Uint8ClampedArray, Uint8ClampedArray]) {
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = tr[pixels[i]!]!
    pixels[i + 1] = tg[pixels[i + 1]!]!
    pixels[i + 2] = tb[pixels[i + 2]!]!
  }
}

/** Aplica a luz no quadro inteiro. `niveis` vem de uma versão pequena (mais rápido e igual no resultado). */
export function aplicarLuz(tela: HTMLCanvasElement, niveis: Niveis, brilho = 0) {
  if (niveis === NIVEIS_NEUTROS && !brilho) return
  const ctx = tela.getContext('2d')!
  const dados = ctx.getImageData(0, 0, tela.width, tela.height)
  aplicarTabelas(dados.data, montarTabelas(niveis, brilho))
  ctx.putImageData(dados, 0, 0)
}

/** Níveis medidos numa cópia pequena do quadro (até 400 px). */
export function medirNiveis(tela: HTMLCanvasElement): Niveis {
  const escala = Math.min(1, 400 / Math.max(tela.width, tela.height))
  const p = document.createElement('canvas')
  p.width = Math.max(1, Math.round(tela.width * escala))
  p.height = Math.max(1, Math.round(tela.height * escala))
  const c = p.getContext('2d', { willReadFrequently: true })!
  c.drawImage(tela, 0, 0, p.width, p.height)
  return calcularNiveis(c.getImageData(0, 0, p.width, p.height).data, 1)
}
