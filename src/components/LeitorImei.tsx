import { useEffect, useRef, useState } from 'react'
import { Button } from './Button'
import { ConfirmacaoDeLeitura, imeiDoTexto, imeiDoTextoLido, prepararParaLeitura } from '../lib/imeiCamera'

function mensagemDaCamera(e: unknown): string {
  const nome = e instanceof DOMException ? e.name : e instanceof Error ? e.message : ''
  const iphone = /iphone|ipad/i.test(navigator.userAgent)
  if (nome === 'NotAllowedError' || nome === 'SecurityError')
    return iphone
      ? 'A câmera está bloqueada para o PhoneItz. No iPhone: Ajustes › Safari (ou o app PhoneItz) › Câmera › Permitir. Depois toque em Ler pela câmera de novo.'
      : 'A câmera está bloqueada para o PhoneItz. Toque no cadeado ao lado do endereço › Permissões › Câmera › Permitir. Depois toque em Ler pela câmera de novo.'
  if (nome === 'NotFoundError' || nome === 'OverconstrainedError' || nome === 'sem-camera') return 'Este aparelho não tem câmera disponível aqui. Digite o IMEI.'
  if (nome === 'NotReadableError') return 'A câmera está sendo usada por outro app. Feche o outro app e tente de novo.'
  return 'Não deu para abrir a câmera. Digite o IMEI.'
}

/**
 * Lê o IMEI pela câmera de dois jeitos ao mesmo tempo:
 * - o NÚMERO escrito (tela "Sobre" ou *#06# do iPhone, etiqueta da caixa), pelo leitor de texto;
 * - o código de barras (etiqueta da caixa, *#06# no Android).
 * Só aceita IMEI com dígito verificador certo; o número escrito precisa sair igual em duas leituras.
 */
export default function LeitorImei({ titulo, aoLer, aoFechar }: { titulo: string; aoLer: (imei: string) => void; aoFechar: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [dica, setDica] = useState<string | null>(null)
  const [abrindo, setAbrindo] = useState(true)
  const [lendoNumero, setLendoNumero] = useState(false)
  const [fotografando, setFotografando] = useState(false)
  const lerFotoRef = useRef<(() => Promise<boolean>) | null>(null)

  async function tirarFoto() {
    if (!lerFotoRef.current || fotografando) return
    setFotografando(true)
    setDica('Lendo a foto…')
    const achou = await lerFotoRef.current()
    setFotografando(false)
    if (!achou) setDica('Não achei um IMEI válido na foto. Chegue mais perto, deixe só o número dentro do retângulo e tente de novo.')
  }

  useEffect(() => {
    let vivo = true
    let fluxo: MediaStream | null = null
    let timer = 0
    let timerTexto = 0
    const parar = () => {
      window.clearTimeout(timer)
      window.clearTimeout(timerTexto)
      fluxo?.getTracks().forEach((t) => t.stop())
    }
    const achou = (imei: string) => {
      if (!vivo) return
      vivo = false
      try {
        navigator.vibrate?.(60)
      } catch {
        /* sem vibração */
      }
      parar()
      aoLer(imei)
    }
    void (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('sem-camera')
        fluxo = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        })
        if (!vivo || !video.current) return parar()
        const el = video.current
        el.srcObject = fluxo
        await el.play().catch(() => {})
        const Z = await import('@zxing/library')
        const dicas = new Map<number, unknown>([
          [Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.CODE_128, Z.BarcodeFormat.CODE_39, Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.QR_CODE, Z.BarcodeFormat.DATA_MATRIX]],
          [Z.DecodeHintType.TRY_HARDER, true],
        ])
        const leitor = new Z.MultiFormatReader()
        leitor.setHints(dicas as Map<never, unknown>)
        const tela = document.createElement('canvas')
        const ctx = tela.getContext('2d', { willReadFrequently: true })
        if (!ctx) throw new Error('sem-camera')
        setAbrindo(false)

        const tentar = () => {
          if (!vivo) return
          const w = el.videoWidth
          const h = el.videoHeight
          if (w && h) {
            // Lê no tamanho máximo de 1280 de largura: rápido e com detalhe suficiente para o código.
            const escala = Math.min(1, 1280 / w)
            tela.width = Math.round(w * escala)
            tela.height = Math.round(h * escala)
            ctx.drawImage(el, 0, 0, tela.width, tela.height)
            try {
              const fonte = new Z.HTMLCanvasElementLuminanceSource(tela)
              const resultado = leitor.decodeWithState(new Z.BinaryBitmap(new Z.HybridBinarizer(fonte)))
              const imei = imeiDoTexto(resultado.getText())
              if (imei) {
                achou(imei)
                return
              }
              setDica('Esse código não é o IMEI. Aponte para o código que tem "IMEI" escrito do lado.')
            } catch {
              /* nenhum código neste quadro: tenta de novo */
            }
          }
          timer = window.setTimeout(tentar, 180)
        }
        tentar()

        // Ao mesmo tempo, lê o número escrito na faixa do meio da imagem (onde fica o retângulo).
        const confirmar = new ConfirmacaoDeLeitura()
        const recorte = document.createElement('canvas')
        const rctx = recorte.getContext('2d', { willReadFrequently: true })
        // Recorta a faixa do meio (alta/larga), aumenta e, se pedir, deixa preto e branco (tela escura vira clara).
        const recortar = (alturaPct: number, larguraPct: number, tratar: boolean) => {
          const w = el.videoWidth
          const h = el.videoHeight
          if (!w || !h || !rctx) return false
          const cw = Math.round(w * larguraPct)
          const ch = Math.round(h * alturaPct)
          const escala = Math.min(2, 1600 / cw)
          recorte.width = Math.round(cw * escala)
          recorte.height = Math.round(ch * escala)
          rctx.drawImage(el, Math.round((w - cw) / 2), Math.round((h - ch) / 2), cw, ch, 0, 0, recorte.width, recorte.height)
          if (tratar) {
            const dados = rctx.getImageData(0, 0, recorte.width, recorte.height)
            prepararParaLeitura(dados.data, 'auto')
            rctx.putImageData(dados, 0, 0)
          }
          return true
        }
        const JEITOS: [number, number, boolean][] = [
          [0.34, 0.9, true],
          [0.34, 0.9, false],
          [0.6, 0.96, true],
        ]
        // Botão "Tirar foto e ler": tenta todos os jeitos na mesma imagem; um IMEI com dígito verificador certo basta.
        lerFotoRef.current = async () => {
          try {
            const { lerTexto } = await import('../lib/leitorTexto')
            for (const [a, l, t] of [...JEITOS, [0.9, 1, true] as [number, number, boolean]]) {
              if (!vivo) return true
              if (!recortar(a, l, t)) continue
              const imei = imeiDoTextoLido(await lerTexto(recorte))
              if (imei) {
                achou(imei)
                return true
              }
            }
          } catch {
            /* leitor indisponível */
          }
          return false
        }
        void (async () => {
          if (!rctx) return
          try {
            const { lerTexto } = await import('../lib/leitorTexto')
            if (!vivo) return
            setLendoNumero(true)
            let vez = 0
            while (vivo) {
              const [a, l, t] = JEITOS[vez++ % JEITOS.length]!
              if (recortar(a, l, t)) {
                const imei = confirmar.ver(imeiDoTextoLido(await lerTexto(recorte)))
                if (imei) {
                  achou(imei)
                  return
                }
              }
              await new Promise<void>((pronto) => {
                timerTexto = window.setTimeout(pronto, 250)
              })
            }
          } catch {
            // Leitor de texto indisponível neste aparelho: segue só com o código de barras.
            if (vivo) setLendoNumero(false)
          }
        })()
      } catch (e) {
        parar()
        if (vivo) {
          setAbrindo(false)
          setErro(mensagemDaCamera(e))
        }
      }
    })()
    return () => {
      vivo = false
      parar()
      void import('../lib/leitorTexto').then((m) => m.encerrarLeitorTexto()).catch(() => {})
    }
  }, [aoLer])

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-grafite text-creme" role="dialog" aria-modal="true" aria-label={titulo} data-leitor-imei>
      <div className="flex items-center justify-between px-4 pb-3 pt-[max(1rem,env(safe-area-inset-top))]">
        <p className="text-[16px] font-medium">{titulo}</p>
        <button type="button" onClick={aoFechar} className="rounded-full px-3 py-1.5 text-[14px] font-medium text-creme/80 hover:bg-creme/10">
          Fechar
        </button>
      </div>
      <div className="relative flex-1 overflow-hidden">
        <video ref={video} className="h-full w-full object-cover" playsInline muted aria-hidden="true" />
        {!erro && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="h-28 w-[82%] max-w-md rounded-2xl border-2 border-creme/90 shadow-[0_0_0_100vmax_rgba(0,0,0,0.45)]" />
          </div>
        )}
        {(abrindo || erro) && (
          <div className="absolute inset-0 flex items-center justify-center p-6">
            <p className="max-w-sm rounded-2xl bg-grafite/90 px-4 py-3 text-center text-[14.5px] leading-snug">{erro ?? 'Abrindo a câmera…'}</p>
          </div>
        )}
      </div>
      <div className="space-y-2 px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">
        <p className="text-[13.5px] leading-snug text-creme/80">
          {dica ??
            'Deixe o número do IMEI dentro do retângulo. No iPhone: Ajustes › Geral › Sobre, ou disque *#06#. Na caixa: etiqueta de trás, ao lado de "IMEI".'}
        </p>
        {!erro && !abrindo && (
          <p className="text-[12.5px] text-creme/60" data-lendo-numero={lendoNumero ? 'sim' : 'nao'}>
            {lendoNumero ? 'Lendo o número e o código de barras…' : 'Lendo o código de barras… (preparando a leitura do número)'}
          </p>
        )}
        {!erro && !abrindo && (
          <Button fullWidth onClick={() => void tirarFoto()} disabled={fotografando} data-leitor-foto>
            {fotografando ? 'Lendo a foto…' : 'Tirar foto e ler'}
          </Button>
        )}
        <Button variant="secondary" fullWidth onClick={aoFechar}>
          Digitar o IMEI
        </Button>
      </div>
    </div>
  )
}
