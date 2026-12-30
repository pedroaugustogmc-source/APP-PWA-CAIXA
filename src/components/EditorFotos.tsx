import { useCallback, useEffect, useRef, useState, type PointerEvent as PEvent } from 'react'
import { abrir, PROPORCAO_FOTO } from '../lib/fotosVitrine'
import { aplicarTabelas, calcularNiveis, montarTabelas, NIVEIS_NEUTROS, retanguloDoCorte, type AjusteFoto } from '../lib/padronizarFoto'

// Fotos padronizadas no próprio celular (aprovado pelo Pedro, 25/12/2026, noite): cada foto passa por aqui
// antes de subir. Proporção fixa 4:5 (a da Loja), enquadrar arrastando e com zoom, luz automática e brilho fino.
// A prévia é feita numa cópia pequena; a foto final sai do original, com o mesmo corte e a mesma luz.

export interface FotoAjustada {
  arquivo: File
  ajuste: AjusteFoto
}

const LARG = 480
const ALT = Math.round(LARG / PROPORCAO_FOTO)

export function EditorFotos({ arquivos, aoConcluir, aoCancelar }: { arquivos: File[]; aoConcluir: (fotos: FotoAjustada[]) => void; aoCancelar: () => void }) {
  const [indice, setIndice] = useState(0)
  const [prontas, setProntas] = useState<FotoAjustada[]>([])
  const [ajuste, setAjuste] = useState<Required<AjusteFoto>>({ recorte: { cx: 0.5, cy: 0.5, zoom: 1 }, luz: true, brilho: 0 })
  const [original, setOriginal] = useState(false)
  const [arrastando, setArrastando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [img, setImg] = useState<ImageBitmap | null>(null)
  const tela = useRef<HTMLCanvasElement>(null)
  const arrasto = useRef<{ x: number; y: number; cx: number; cy: number } | null>(null)
  const arquivo = arquivos[indice]

  // Abre a foto da vez (já virada do jeito certo) numa cópia de até 1.200 px.
  useEffect(() => {
    if (!arquivo) return
    let vivo = true
    setErro(null)
    setImg(null)
    void abrir(arquivo)
      .then(async (bm) => {
        const escala = Math.min(1, 1200 / Math.max(bm.width, bm.height))
        const pequena = escala < 1 ? await createImageBitmap(bm, { resizeWidth: Math.round(bm.width * escala), resizeHeight: Math.round(bm.height * escala), resizeQuality: 'high' }) : bm
        if (pequena !== bm) bm.close()
        if (vivo) setImg(pequena)
        else pequena.close()
      })
      .catch((e: unknown) => vivo && setErro(e instanceof Error && /HEIC|grande/.test(e.message) ? e.message : 'Não consegui abrir essa foto. Pule ou tente outra.'))
    return () => {
      vivo = false
    }
  }, [arquivo])

  // A cópia da foto é fechada quando sai de cena (próxima foto, enviar ou cancelar), nunca antes.
  useEffect(
    () => () => {
      img?.close()
    },
    [img],
  )

  // Desenha a prévia: o corte 4:5, com a luz.
  useEffect(() => {
    const c = tela.current
    if (!c || !img) return
    const ctx = c.getContext('2d', { willReadFrequently: true })!
    const r = retanguloDoCorte(img.width, img.height, PROPORCAO_FOTO, ajuste.recorte)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, r.x, r.y, r.w, r.h, 0, 0, LARG, ALT)
    if (!original && (ajuste.luz || ajuste.brilho)) {
      const dados = ctx.getImageData(0, 0, LARG, ALT)
      const niveis = ajuste.luz ? calcularNiveis(dados.data, 2) : NIVEIS_NEUTROS
      aplicarTabelas(dados.data, montarTabelas(niveis, ajuste.brilho))
      ctx.putImageData(dados, 0, 0)
    }
  }, [img, ajuste, original])

  const proxima = useCallback(
    (feitas: FotoAjustada[]) => {
      if (indice + 1 >= arquivos.length) {
        aoConcluir(feitas)
        return
      }
      // Solta a foto da vez antes de abrir a próxima (a prévia nunca desenha uma foto já fechada).
      setImg(null)
      setIndice(indice + 1)
      // A próxima foto começa com a mesma luz e o mesmo brilho, centralizada.
      setAjuste((a) => ({ ...a, recorte: { cx: 0.5, cy: 0.5, zoom: 1 } }))
    },
    [indice, arquivos.length, aoConcluir],
  )

  function usar() {
    if (!arquivo) return
    const feitas = [...prontas, { arquivo, ajuste: { ...ajuste, recorte: { ...ajuste.recorte } } }]
    setProntas(feitas)
    proxima(feitas)
  }
  function pular() {
    proxima(prontas)
  }
  function usarEmTodas() {
    if (!arquivo) return
    const resto = arquivos.slice(indice + 1).map((a) => ({ arquivo: a, ajuste: { luz: ajuste.luz, brilho: ajuste.brilho, recorte: { cx: 0.5, cy: 0.5, zoom: 1 } } }))
    aoConcluir([...prontas, { arquivo, ajuste: { ...ajuste, recorte: { ...ajuste.recorte } } }, ...resto])
  }

  function comecar(e: PEvent<HTMLCanvasElement>) {
    e.currentTarget.setPointerCapture(e.pointerId)
    arrasto.current = { x: e.clientX, y: e.clientY, cx: ajuste.recorte.cx, cy: ajuste.recorte.cy }
    setArrastando(true)
  }
  function mover(e: PEvent<HTMLCanvasElement>) {
    const a = arrasto.current
    if (!a || !img) return
    const caixa = e.currentTarget.getBoundingClientRect()
    const r = retanguloDoCorte(img.width, img.height, PROPORCAO_FOTO, ajuste.recorte)
    // Arrastar a foto para a direita mostra o que está à esquerda.
    const dx = ((e.clientX - a.x) / caixa.width) * (r.w / img.width)
    const dy = ((e.clientY - a.y) / caixa.height) * (r.h / img.height)
    const meioW = r.w / img.width / 2
    const meioH = r.h / img.height / 2
    setAjuste((s) => ({ ...s, recorte: { ...s.recorte, cx: Math.min(1 - meioW, Math.max(meioW, a.cx - dx)), cy: Math.min(1 - meioH, Math.max(meioH, a.cy - dy)) } }))
  }
  function soltar() {
    arrasto.current = null
    setArrastando(false)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center" role="dialog" aria-modal="true" aria-label="Padronizar fotos" data-editor-fotos>
      <div className="max-h-[100dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-papel p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:rounded-3xl sm:p-5">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 className="text-[17px] font-semibold text-grafite">Padronizar foto</h2>
          <span className="text-[13px] tabular-nums text-suave" data-editor-contagem>
            {indice + 1} de {arquivos.length}
          </span>
        </div>

        <div className="relative mx-auto w-full max-w-[360px] overflow-hidden rounded-2xl bg-vitrine" style={{ aspectRatio: '4 / 5' }}>
          <canvas
            ref={tela}
            width={LARG}
            height={ALT}
            className="h-full w-full touch-none select-none"
            style={{ cursor: arrastando ? 'grabbing' : 'grab' }}
            onPointerDown={comecar}
            onPointerMove={mover}
            onPointerUp={soltar}
            onPointerCancel={soltar}
            aria-label="Arraste para enquadrar"
            data-editor-tela
          />
          {/* grade dos terços, para centralizar o aparelho */}
          <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3" aria-hidden="true">
            {Array.from({ length: 9 }, (_, i) => (
              <div key={i} className="border border-white/25" />
            ))}
          </div>
          {!img && !erro && <p className="absolute inset-0 flex items-center justify-center text-[14px] text-suave">Abrindo…</p>}
          {erro && <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-[14px] text-loss">{erro}</p>}
          {original && img && <span className="absolute left-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[11.5px] font-medium text-white">Original</span>}
        </div>
        <p className="mt-1.5 text-center text-[12px] text-suave">Arraste para enquadrar · formato da Loja (4:5)</p>

        <div className="mt-3 space-y-3">
          <label className="block">
            <span className="flex justify-between text-[13px] text-suave">
              <span>Zoom</span>
              <span className="tabular-nums">{ajuste.recorte.zoom.toFixed(1).replace('.', ',')}×</span>
            </span>
            <input
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={ajuste.recorte.zoom}
              onChange={(e) => setAjuste((s) => ({ ...s, recorte: { ...s.recorte, zoom: Number(e.target.value) } }))}
              className="mt-1 w-full accent-grafite"
              data-editor-zoom
            />
          </label>
          <div className="flex items-center justify-between gap-3">
            <label className="inline-flex min-h-10 items-center gap-2.5 text-[14px] text-grafite">
              <input type="checkbox" checked={ajuste.luz} onChange={(e) => setAjuste((s) => ({ ...s, luz: e.target.checked }))} className="h-5 w-5 accent-grafite" data-editor-luz />
              Luz automática
            </label>
            <div className="flex items-center gap-1.5" role="group" aria-label="Brilho">
              <button type="button" onClick={() => setAjuste((s) => ({ ...s, brilho: Math.max(-3, s.brilho - 1) }))} disabled={ajuste.brilho <= -3} className="h-10 w-10 rounded-full border border-linha text-[18px] text-grafite disabled:opacity-40" aria-label="Menos brilho" data-editor-menos>
                −
              </button>
              <span className="w-16 text-center text-[13px] tabular-nums text-grafite" data-editor-brilho>
                Brilho {ajuste.brilho > 0 ? `+${ajuste.brilho}` : ajuste.brilho}
              </span>
              <button type="button" onClick={() => setAjuste((s) => ({ ...s, brilho: Math.min(3, s.brilho + 1) }))} disabled={ajuste.brilho >= 3} className="h-10 w-10 rounded-full border border-linha text-[18px] text-grafite disabled:opacity-40" aria-label="Mais brilho" data-editor-mais>
                +
              </button>
            </div>
          </div>
          <button
            type="button"
            onPointerDown={() => setOriginal(true)}
            onPointerUp={() => setOriginal(false)}
            onPointerLeave={() => setOriginal(false)}
            className="text-[13px] font-medium text-suave underline underline-offset-2"
            data-editor-original
          >
            Segure para ver a original
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <button type="button" disabled={!img} onClick={usar} className="col-span-2 min-h-11 rounded-full bg-grafite px-4 text-[15px] font-medium text-creme disabled:opacity-50" data-editor-usar>
            {indice + 1 < arquivos.length ? 'Usar e ir para a próxima' : 'Usar e enviar'}
          </button>
          {indice + 1 < arquivos.length && (
            <button type="button" disabled={!img} onClick={usarEmTodas} className="col-span-2 min-h-10 rounded-full border border-linha px-4 text-[14px] font-medium text-grafite disabled:opacity-50" data-editor-todas>
              Usar esta luz em todas e enviar
            </button>
          )}
          <button type="button" onClick={pular} className="min-h-10 rounded-full border border-linha px-4 text-[14px] font-medium text-grafite" data-editor-pular>
            Pular esta
          </button>
          <button
            type="button"
            onClick={aoCancelar}
            className="min-h-10 rounded-full px-4 text-[14px] font-medium text-suave underline underline-offset-2"
            data-editor-cancelar
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>
  )
}
