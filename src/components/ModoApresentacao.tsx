import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { urlFoto, type VitrineAparelho, type VitrineFoto } from '../lib/vitrineApi'
import { formatarCentavos, rotuloCapacidade } from '../lib/vitrine'
import { fichaDoCliente } from '../lib/fichaCliente'
import { tabelaParcelas } from '../loja/lib/dinheiro'
export { fichaDoCliente } from '../lib/fichaCliente'

// Modo apresentação (fila aprovada pelo Pedro): o aparelho em tela cheia para mostrar ao cliente no encontro.
// Só o que o cliente pode ver: fotos, ficha, preço e parcelas. Nada de custo, lucro, IMEI, dono de consignado
// ou outra tela do painel. Para sair é preciso SEGURAR o botão (o cliente não sai do modo sem querer).

export interface ConfigApresentacao {
  nome_publico?: string | null
  taxas_bp?: unknown
  garantia_padrao?: string | null
}

function taxasDe(config: ConfigApresentacao | null): (number | null)[] {
  const lista = Array.isArray(config?.taxas_bp) ? (config!.taxas_bp as unknown[]) : []
  return Array.from({ length: 12 }, (_, i) => {
    const t = lista[i]
    return typeof t === 'number' && Number.isInteger(t) && t >= 0 && t < 10000 ? t : null
  })
}

export function ModoApresentacao({
  aparelho: a,
  fotos,
  nomeModelo,
  config,
  aoSair,
}: {
  aparelho: VitrineAparelho
  fotos: VitrineFoto[]
  nomeModelo: string
  config: ConfigApresentacao | null
  aoSair: () => void
}) {
  const ordenadas = [...fotos].sort((x, y) => x.ordem - y.ordem)
  const [foto, setFoto] = useState(0)
  const [segurando, setSegurando] = useState(0)
  const timer = useRef<number | null>(null)
  const toqueX = useRef<number | null>(null)
  const sair = useRef(aoSair)
  sair.current = aoSair
  const preco = a.preco_centavos
  const parcelas = preco ? tabelaParcelas(preco, taxasDe(config)) : []
  const maior = parcelas.length ? parcelas[parcelas.length - 1]! : null
  const ficha = fichaDoCliente(a, config?.garantia_padrao ?? null)
  const loja = config?.nome_publico?.trim() || 'PhoneItz'

  useEffect(() => {
    const corpo = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    // Tela cheia de verdade onde o navegador deixa (no iPhone a tela já ocupa tudo).
    try {
      void document.documentElement.requestFullscreen?.().catch(() => {})
    } catch {
      /* nada */
    }
    // Voltar do navegador também sai (sem levar o cliente para outra tela do painel).
    const voltar = () => sair.current()
    window.history.pushState({ apresentacao: true }, '')
    window.addEventListener('popstate', voltar)
    return () => {
      document.body.style.overflow = corpo
      window.removeEventListener('popstate', voltar)
      try {
        if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => {})
      } catch {
        /* nada */
      }
    }
  }, [])

  function comecarSair() {
    pararSair()
    const inicio = Date.now()
    timer.current = window.setInterval(() => {
      const p = Math.min(1, (Date.now() - inicio) / 1200)
      setSegurando(p)
      if (p >= 1) {
        pararSair()
        if ((window.history.state as { apresentacao?: boolean } | null)?.apresentacao) window.history.back()
        else sair.current()
      }
    }, 40)
  }
  function pararSair() {
    if (timer.current) window.clearInterval(timer.current)
    timer.current = null
    setSegurando(0)
  }

  const passar = (d: number) => ordenadas.length && setFoto((f) => (f + d + ordenadas.length) % ordenadas.length)

  return createPortal(
    <div data-sempre-claro className="fixed inset-0 z-[80] flex flex-col overflow-y-auto bg-papel text-grafite" role="dialog" aria-modal="true" aria-label={`Apresentação do ${nomeModelo}`} data-modo-apresentacao>
      <div className="flex items-center justify-between px-5 pb-2 pt-[max(1rem,env(safe-area-inset-top))]">
        <p className="text-[15px] font-semibold tracking-[-0.01em]">{loja}</p>
        <button
          type="button"
          onPointerDown={comecarSair}
          onPointerUp={pararSair}
          onPointerLeave={pararSair}
          onPointerCancel={pararSair}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && !e.repeat && comecarSair()}
          onKeyUp={pararSair}
          onContextMenu={(e) => e.preventDefault()}
          className="relative min-h-10 select-none overflow-hidden rounded-full border border-linha px-4 text-[13px] font-medium text-suave"
          aria-label="Segure para sair da apresentação"
          data-apresentacao-sair
        >
          <span className="absolute inset-y-0 left-0 bg-linha" style={{ width: `${segurando * 100}%` }} aria-hidden="true" />
          <span className="relative">Segure para sair</span>
        </button>
      </div>

      <div className="mx-auto w-full max-w-xl flex-1 px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        {ordenadas.length > 0 ? (
          <div
            className="relative overflow-hidden rounded-3xl bg-creme"
            onTouchStart={(e) => (toqueX.current = e.touches[0]?.clientX ?? null)}
            onTouchEnd={(e) => {
              const x0 = toqueX.current
              const x1 = e.changedTouches[0]?.clientX
              if (x0 != null && x1 != null && Math.abs(x1 - x0) > 40) passar(x1 < x0 ? 1 : -1)
              toqueX.current = null
            }}
          >
            <img src={urlFoto(ordenadas[foto]!.caminho_grande)} alt={`${nomeModelo}, foto ${foto + 1} de ${ordenadas.length}`} className="aspect-[4/5] w-full object-cover" data-apresentacao-foto={foto} />
            {ordenadas.length > 1 && (
              <>
                <button type="button" onClick={() => passar(-1)} aria-label="Foto anterior" className="absolute left-2 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-[20px] shadow">
                  ‹
                </button>
                <button type="button" onClick={() => passar(1)} aria-label="Próxima foto" className="absolute right-2 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-[20px] shadow" data-apresentacao-proxima>
                  ›
                </button>
                <div className="absolute bottom-3 left-0 right-0 flex justify-center gap-1.5" aria-hidden="true">
                  {ordenadas.map((x, i) => (
                    <span key={x.id} className={`h-1.5 rounded-full transition-all ${i === foto ? 'w-5 bg-grafite' : 'w-1.5 bg-grafite/30'}`} />
                  ))}
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="grid aspect-[4/5] place-items-center rounded-3xl bg-creme text-[14px] text-suave">Sem fotos ainda</div>
        )}

        <h1 className="mt-5 text-[26px] font-semibold leading-tight tracking-[-0.02em]" data-apresentacao-nome>
          {nomeModelo} {rotuloCapacidade(a.capacidade_gb)} {a.cor}
        </h1>
        {preco ? (
          <div className="mt-2" data-apresentacao-preco>
            <p className="text-[30px] font-semibold tabular-nums leading-tight">{formatarCentavos(preco)}</p>
            {maior && maior.vezes > 1 && (
              <p className="text-[15px] text-suave">
                ou {maior.vezes}x de {formatarCentavos(maior.parcela)} no cartão
              </p>
            )}
          </div>
        ) : (
          <p className="mt-2 text-[15px] text-suave">Preço a combinar</p>
        )}

        <dl className="mt-5 divide-y divide-linha rounded-3xl border border-linha bg-papel px-4" data-apresentacao-ficha>
          {ficha.map((l) => (
            <div key={l.rotulo} className="flex items-baseline justify-between gap-4 py-3">
              <dt className="shrink-0 text-[14px] text-suave">{l.rotulo}</dt>
              <dd className="text-right text-[15px] font-medium">{l.valor}</dd>
            </div>
          ))}
        </dl>

        {parcelas.length > 0 && (
          <div className="mt-5 rounded-3xl border border-linha bg-papel p-4" data-apresentacao-parcelas>
            <p className="text-[13px] font-semibold uppercase tracking-[0.06em] text-suave">Parcelas no cartão</p>
            <table className="mt-2 w-full text-[15px] tabular-nums">
              <thead>
                <tr className="text-left text-[12.5px] text-suave">
                  <th className="py-1 font-medium">Vezes</th>
                  <th className="py-1 font-medium">Parcela</th>
                  <th className="py-1 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody>
                {parcelas.map((p) => (
                  <tr key={p.vezes} className="border-t border-linha/70">
                    <td className="py-1.5">{p.vezes}x</td>
                    <td className="py-1.5">{formatarCentavos(p.parcela)}</td>
                    <td className="py-1.5 text-right">{formatarCentavos(p.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-5 text-center text-[12.5px] text-suave">{a.codigo}</p>
      </div>
    </div>,
    document.body,
  )
}
