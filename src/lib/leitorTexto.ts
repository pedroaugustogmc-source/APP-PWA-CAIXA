// Leitor de texto (OCR) para o número do IMEI, rodando no próprio aparelho.
// Pedido do Pedro (24/12/2026): ler principalmente o número do IMEI, que no iPhone aparece
// só escrito (Ajustes › Geral › Sobre, ou *#06#), sem código de barras.
// Nada sai do celular: os arquivos vêm do próprio site (/ocr/, ver vite.config.ts) e a imagem
// é lida ali mesmo. Carrega só quando a câmera abre.
import { createWorker, OEM, PSM, type Worker } from 'tesseract.js'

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
