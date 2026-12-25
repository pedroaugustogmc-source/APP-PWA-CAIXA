// Leitor de texto (OCR) para o número do IMEI, rodando no próprio aparelho.
// Pedido do Pedro (24/12/2026): ler principalmente o número do IMEI, que no iPhone aparece
// só escrito (Ajustes › Geral › Sobre, ou *#06#), sem código de barras.
// Nada sai do celular: os arquivos vêm do próprio site (/ocr/, ver vite.config.ts) e a imagem
// é lida ali mesmo. Carrega só quando a câmera abre.
import { createWorker, OEM, PSM, type Worker } from 'tesseract.js'
import { juntarFileiras, type TrechoLido } from './conferenciaCompra'

let promessa: Promise<Worker> | null = null

export function prepararLeitorTexto(): Promise<Worker> {
  if (!promessa) {
    promessa = (async () => {
      const w = await createWorker('eng', OEM.LSTM_ONLY, {
        workerPath: '/ocr/worker.min.js',
        corePath: '/ocr',
        langPath: '/ocr',
        workerBlobURL: false,
        gzip: true,
      })
      await w.setParameters({
        // Só o que aparece perto do IMEI: números e as letras de "IMEI", "MEID", "EID".
        tessedit_char_whitelist: '0123456789IMEDS: ',
        tessedit_pageseg_mode: PSM.SPARSE_TEXT,
      })
      return w
    })()
    promessa.catch(() => {
      promessa = null
    })
  }
  return promessa
}

export async function lerTexto(imagem: HTMLCanvasElement): Promise<string> {
  const w = await prepararLeitorTexto()
  const { data } = await w.recognize(imagem)
  return data.text ?? ''
}

export async function encerrarLeitorTexto(): Promise<void> {
  const atual = promessa
  promessa = null
  if (!atual) return
  try {
    await (await atual).terminate()
  } catch {
    /* já encerrado */
  }
}

// ---------------------------------------------------------------------
// Leitura do print inteiro (tela Sobre / Saúde da Bateria), para a conferência de compra.
// Outro leitor, sem a lista de caracteres do IMEI: precisa ler "Nome do Modelo iPhone 13".
// Também roda no próprio aparelho, com os mesmos arquivos de /ocr/.
// ---------------------------------------------------------------------
let promessaLivre: Promise<Worker> | null = null

function prepararLeitorLivre(): Promise<Worker> {
  if (!promessaLivre) {
    promessaLivre = (async () => {
      const w = await createWorker('eng', OEM.LSTM_ONLY, {
        workerPath: '/ocr/worker.min.js',
        corePath: '/ocr',
        langPath: '/ocr',
        workerBlobURL: false,
        gzip: true,
      })
      await w.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT, preserve_interword_spaces: '1' })
      return w
    })()
    promessaLivre.catch(() => {
      promessaLivre = null
    })
  }
  return promessaLivre
}

/**
 * Lê todo o texto de um print, uma fileira da tela por linha ("Capacidade  128 GB"),
 * usando a posição de cada trecho lido. Sem as posições, devolve o texto simples.
 */
export async function lerTextoLivre(imagem: HTMLCanvasElement): Promise<string> {
  const w = await prepararLeitorLivre()
  const { data } = await w.recognize(imagem, {}, { text: true, blocks: true })
  const trechos: TrechoLido[] = []
  for (const bloco of data.blocks ?? []) {
    for (const par of bloco.paragraphs ?? []) {
      for (const linha of par.lines ?? []) trechos.push({ texto: linha.text, ...linha.bbox })
    }
  }
  const fileiras = juntarFileiras(trechos)
  return fileiras || (data.text ?? '')
}

export async function encerrarLeitorLivre(): Promise<void> {
  const atual = promessaLivre
  promessaLivre = null
  if (!atual) return
  try {
    await (await atual).terminate()
  } catch {
    /* já encerrado */
  }
}
