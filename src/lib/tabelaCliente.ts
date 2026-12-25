import { formatarReais, type Parcela } from '../loja/lib/dinheiro'

// Tabela de parcelas para mandar ao cliente (pedido do Pedro, 25/12/2026): no painel aparecem a parcela,
// o total que o cliente paga e o que você recebe; o que vai para o cliente tem só o que ELE paga
// (a parcela e o total), sempre com a taxa da maquininha repassada. Vai como imagem no mesmo modelo
// da tabela da tela, ou como texto com as colunas alinhadas.

export interface LinhaCliente {
  rotulo: string
  /** Valor de cada parcela, em centavos. */
  parcela: number
  /** Total que o cliente paga, em centavos (= parcela × vezes). */
  total: number
}

export function linhasParaCliente(precoCentavos: number, tabela: Parcela[]): LinhaCliente[] {
  return [{ rotulo: 'Pix', parcela: precoCentavos, total: precoCentavos }, ...tabela.map((p) => ({ rotulo: `${p.vezes}x`, parcela: p.parcela, total: p.total }))]
}

const real = (centavos: number) => formatarReais(centavos).replace(/\u00a0/g, ' ')

/**
 * Texto com as colunas alinhadas. As três crases fazem o WhatsApp mostrar em letra de largura fixa,
 * e aí a tabela fica alinhada no celular do cliente.
 */
export function textoParaCliente(titulo: string | null, linhas: LinhaCliente[]): string {
  const cab = ['Parcelas', 'Parcela', 'Total']
  const corpo = linhas.map((l) => [l.rotulo, real(l.parcela), real(l.total)])
  const larg = [0, 1, 2].map((i) => Math.max(cab[i]!.length, ...corpo.map((c) => c[i]!.length)))
  const linha = (c: string[]) => `${c[0]!.padEnd(larg[0]!)}  ${c[1]!.padStart(larg[1]!)}  ${c[2]!.padStart(larg[2]!)}`
  const tabela = [linha(cab), ...corpo.map(linha)].join('\n')
  return [titulo?.trim() || null, '```' + tabela + '```'].filter(Boolean).join('\n')
}

const CORES = {
  fundo: '#f9f7f2',
  cartao: '#fffefb',
  cabecalho: '#f1eee7',
  borda: '#e3dfd6',
  divisoria: '#ece8df',
  texto: '#2c2d2b',
  suave: '#5f5d58',
}
const FONTE = '"IBM Plex Sans", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'

export interface DesenhoTabela {
  largura: number
  altura: number
  /** Cada texto escrito, na ordem (para conferir que nada do lojista vai junto). */
  textos: string[]
}

/** Desenha a tabela do cliente num canvas, em tamanho dobrado (fica nítida no celular). */
export function desenharTabelaCliente(canvas: HTMLCanvasElement, titulo: string | null, linhas: LinhaCliente[], rodape: string | null): DesenhoTabela {
  const E = 2
  const margem = 24 * E
  const largura = 540 * E
  const alturaLinha = 37 * E
  const alturaCab = 34 * E
  const alturaTitulo = titulo ? 44 * E : 0
  const alturaRodape = rodape ? 34 * E : 0
  const alturaCartao = alturaCab + alturaLinha * linhas.length
  const altura = margem + alturaTitulo + alturaCartao + alturaRodape + margem
  canvas.width = largura
  canvas.height = altura
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas')
  const textos: string[] = []
  const escrever = (t: string, x: number, y: number, fonte: string, cor: string, alinhar: CanvasTextAlign) => {
    ctx.font = fonte
    ctx.fillStyle = cor
    ctx.textAlign = alinhar
    ctx.textBaseline = 'middle'
    ctx.fillText(t, x, y)
    textos.push(t)
  }

  ctx.fillStyle = CORES.fundo
  ctx.fillRect(0, 0, largura, altura)
  const x0 = margem
  const larguraCartao = largura - margem * 2
  if (titulo) escrever(titulo, x0 + 4 * E, margem + alturaTitulo / 2 - 4 * E, `600 ${19 * E}px ${FONTE}`, CORES.texto, 'left')

  const y0 = margem + alturaTitulo
  const raio = 18 * E
  const cartao = new Path2D()
  cartao.roundRect(x0, y0, larguraCartao, alturaCartao, raio)
  ctx.save()
  ctx.clip(cartao)
  ctx.fillStyle = CORES.cartao
  ctx.fillRect(x0, y0, larguraCartao, alturaCartao)
  ctx.fillStyle = CORES.cabecalho
  ctx.fillRect(x0, y0, larguraCartao, alturaCab)
  ctx.fillStyle = CORES.divisoria
  for (let i = 1; i < linhas.length; i++) ctx.fillRect(x0, y0 + alturaCab + alturaLinha * i, larguraCartao, E / 2)
  ctx.restore()
  ctx.strokeStyle = CORES.borda
  ctx.lineWidth = E
  const borda = new Path2D()
  borda.roundRect(x0 + E / 2, y0 + E / 2, larguraCartao - E, alturaCartao - E, raio)
  ctx.stroke(borda)

  const xRotulo = x0 + 16 * E
  const xParcela = x0 + larguraCartao * 0.6
  const xTotal = x0 + larguraCartao - 16 * E
  const yCab = y0 + alturaCab / 2
  const fonteCab = `500 ${13 * E}px ${FONTE}`
  escrever('Parcelas', xRotulo, yCab, fonteCab, CORES.suave, 'left')
  escrever('Valor da parcela', xParcela, yCab, fonteCab, CORES.suave, 'right')
  escrever('Total', xTotal, yCab, fonteCab, CORES.suave, 'right')
  linhas.forEach((l, i) => {
    const y = y0 + alturaCab + alturaLinha * i + alturaLinha / 2
    escrever(l.rotulo, xRotulo, y, `400 ${15 * E}px ${FONTE}`, CORES.texto, 'left')
    escrever(real(l.parcela), xParcela, y, `600 ${15 * E}px ${FONTE}`, CORES.texto, 'right')
    escrever(real(l.total), xTotal, y, `400 ${15 * E}px ${FONTE}`, CORES.suave, 'right')
  })
  if (rodape) escrever(rodape, x0 + 4 * E, y0 + alturaCartao + alturaRodape / 2 + 2 * E, `400 ${12 * E}px ${FONTE}`, CORES.suave, 'left')
  return { largura, altura, textos }
}

/** A imagem da tabela (PNG), já com a fonte da loja carregada. */
export async function imagemTabelaCliente(titulo: string | null, linhas: LinhaCliente[], rodape: string | null): Promise<Blob> {
  try {
    await Promise.all([document.fonts.load(`400 30px "IBM Plex Sans"`), document.fonts.load(`500 26px "IBM Plex Sans"`), document.fonts.load(`600 30px "IBM Plex Sans"`)])
  } catch {
    /* sem a fonte da loja: usa a do sistema */
  }
  const canvas = document.createElement('canvas')
  desenharTabelaCliente(canvas, titulo, linhas, rodape)
  return await new Promise<Blob>((ok, erro) => canvas.toBlob((b) => (b ? ok(b) : erro(new Error('imagem'))), 'image/png'))
}

export function nomeArquivoTabela(titulo: string | null): string {
  const base = (titulo ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
  return `parcelas${base ? `-${base}` : ''}.png`
}
