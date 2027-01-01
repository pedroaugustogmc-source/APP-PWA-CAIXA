// Story pronto do anúncio (aprovado pelo Pedro, 25/12/2026): imagem 1080 x 1920 com a foto real,
// preço e parcela, no padrão visual da loja. Nada de IMEI, código interno ou garantia.
import { SIMBOLO_PNG } from './marcaArquivos'
import { formatarReais, formatarReaisCurto, type Parcela } from '../loja/lib/dinheiro'

export interface DadosDoStory {
  nome: string
  linha: string
  precoCentavos: number
  maior: Parcela | null
  foto: string
}

export function textosDoStory(d: Pick<DadosDoStory, 'precoCentavos' | 'maior'>): { preco: string; parcela: string } {
  return {
    preco: formatarReaisCurto(d.precoCentavos),
    parcela: d.maior && d.maior.vezes > 1 ? `ou ${d.maior.vezes}x de ${formatarReais(d.maior.parcela)} no cartão` : 'no Pix',
  }
}

function imagem(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, erro) => {
    const i = new Image()
    i.crossOrigin = 'anonymous'
    i.onload = () => ok(i)
    i.onerror = () => erro(new Error('foto'))
    i.src = src
  })
}

export async function gerarStory(d: DadosDoStory): Promise<Blob> {
  const [foto, simbolo] = await Promise.all([imagem(d.foto), imagem(SIMBOLO_PNG)])
  await Promise.all([document.fonts.load('600 64px "IBM Plex Sans"'), document.fonts.load('400 40px "IBM Plex Sans"')]).catch(() => undefined)
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = 1920
  const c = canvas.getContext('2d')
  if (!c) throw new Error('canvas')
  c.fillStyle = '#f9f7f2'
  c.fillRect(0, 0, 1080, 1920)

  // A foto inteira, sem cortar o aparelho, dentro da área segura do story.
  const caixa = { x: 80, y: 230, l: 920, a: 1060 }
  const escala = Math.min(caixa.l / foto.width, caixa.a / foto.height)
  const l = foto.width * escala
  const a = foto.height * escala
  c.drawImage(foto, caixa.x + (caixa.l - l) / 2, caixa.y + (caixa.a - a) / 2, l, a)

  const fonte = (peso: number, px: number) => `${peso} ${px}px "IBM Plex Sans", system-ui, sans-serif`
  c.textAlign = 'center'
  c.fillStyle = '#2c2d2b'
  c.font = fonte(600, 64)
  c.fillText(d.nome, 540, 1400, 920)
  c.fillStyle = '#5f5d58'
  c.font = fonte(400, 38)
  c.fillText(d.linha, 540, 1462, 920)
  const t = textosDoStory(d)
  c.fillStyle = '#ad5c30'
  c.font = fonte(600, 110)
  c.fillText(t.preco, 540, 1590, 920)
  c.fillStyle = '#2c2d2b'
  c.font = fonte(400, 40)
  c.fillText(t.parcela, 540, 1656, 920)

  const altura = 74
  const largura = (simbolo.width / simbolo.height) * altura
  c.drawImage(simbolo, 540 - largura / 2, 80, largura, altura)
  c.fillStyle = '#5f5d58'
  c.font = fonte(400, 32)
  c.fillText('PhoneItz · Imperatriz', 540, 1760)

  return new Promise((ok, erro) => canvas.toBlob((b) => (b ? ok(b) : erro(new Error('imagem'))), 'image/jpeg', 0.92))
}

export async function entregarImagem(blob: Blob, nome: string): Promise<'compartilhado' | 'baixado'> {
  const arquivo = new File([blob], nome, { type: 'image/jpeg' })
  if (navigator.canShare?.({ files: [arquivo] })) {
    try {
      await navigator.share({ files: [arquivo] })
      return 'compartilhado'
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'compartilhado'
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
  return 'baixado'
}
