import { useAoMudarDados } from '../lib/sincronia'
import { useCallback, useEffect, useState } from 'react'
import { enviarFotoConsignacao, ladosFaltando, LADOS_ENTRADA, lerFotosConsignacao, linkAcompanhamento, type FotoConsignacao, type LadoEntrada } from '../lib/consignacaoFotos'
import { precoContraMercado } from '../lib/saudeEstoque'
import { copiarTexto } from '../lib/copiar'

// No cartão do consignado (aprovado pelo Pedro, 25/12/2026, noite): preço do dono contra o mercado,
// fotos de entrada com data (obrigatórias) e o link só de leitura para acompanhar.

const dataHora = (iso: string | null | undefined) => {
  const d = iso ? new Date(iso) : null
  if (!d || Number.isNaN(d.getTime())) return 'data a conferir'
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Fortaleza', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(d)
}

export function ConsignacaoExtras({ c, mediana }: { c: { id: string; loja_id: string; status: string; preco_anuncio: number; preco_minimo: number; token_publico?: string | null }; mediana: number | null }) {
  const [fotos, setFotos] = useState<FotoConsignacao[] | null>(null)
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [enviando, setEnviando] = useState<LadoEntrada | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [copiado, setCopiado] = useState(false)

  const carregar = useCallback(async () => {
    const r = await lerFotosConsignacao(c.id)
    setFotos(r.fotos)
    setUrls(r.urls)
  }, [c.id])
  useAoMudarDados(carregar)
  useEffect(() => {
    void carregar()
  }, [carregar])

  async function enviar(lado: LadoEntrada, arquivo: File | undefined) {
    if (!arquivo) return
    setErro(null)
    setEnviando(lado)
    const r = await enviarFotoConsignacao(c.loja_id, c.id, lado, arquivo)
    setEnviando(null)
    if (r.error) return setErro(r.error)
    await carregar()
  }

  const comp = precoContraMercado(c.preco_anuncio, mediana)
  const compMinimo = precoContraMercado(c.preco_minimo, mediana)
  const faltam = fotos ? ladosFaltando(fotos) : []
  const link = c.token_publico ? linkAcompanhamento(c.token_publico) : null

  return (
    <div className="mt-3 space-y-3 border-t border-linha pt-3" data-consignacao-extras>
      {/* Preço do dono contra o mercado */}
      {c.status === 'na_loja' && (
        <div className="text-[13px] leading-snug" data-consignacao-mercado={comp?.situacao ?? 'sem'}>
          {comp ? (
            <>
              <p className={comp.situacao === 'muito_acima' ? 'font-medium text-loss' : comp.situacao === 'acima' ? 'text-alerta' : 'text-grafite'}>Anúncio: {comp.texto}</p>
              {compMinimo && compMinimo.situacao !== comp.situacao && <p className="text-suave">Mínimo do dono: {compMinimo.texto}</p>}
            </>
          ) : (
            <p className="text-suave">Sem preço de mercado deste modelo para comparar. Confira 2 ou 3 anúncios da cidade.</p>
          )}
        </div>
      )}

      {/* Fotos de entrada */}
      <div data-consignacao-fotos={fotos ? fotos.length : 'carregando'}>
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-[13px] font-medium text-grafite">Fotos de entrada</p>
          {fotos && fotos.length > 0 && <p className="text-[12px] text-suave">tiradas em {dataHora(fotos[0]!.tirada_em)}</p>}
        </div>
        {fotos && faltam.length > 0 && (
          <p className="mt-0.5 text-[12.5px] font-medium text-loss" data-consignacao-faltam-fotos>
            Faltam {faltam.length === 4 ? 'as 4 fotos' : `${faltam.length} ${faltam.length === 1 ? 'foto' : 'fotos'}`}: são a prova do estado em que o aparelho chegou.
          </p>
        )}
        <div className="mt-2 grid grid-cols-4 gap-2">
          {LADOS_ENTRADA.map((l) => {
            const f = fotos?.find((x) => x.lado === l.id)
            return (
              <div key={l.id} className="min-w-0">
                {f ? (
                  <a href={urls[f.caminho]} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-xl border border-linha bg-vitrine" title={`${l.titulo} · ${dataHora(f.tirada_em)}`}>
                    {urls[f.caminho] ? <img src={urls[f.caminho]} alt={`${l.titulo}, tirada em ${dataHora(f.tirada_em)}`} className="aspect-square w-full object-cover" loading="lazy" /> : <div className="aspect-square" />}
                  </a>
                ) : (
                  <label className={`flex aspect-square cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-1 text-center ${enviando === l.id ? 'border-grafite' : 'border-linha-forte'} bg-papel`}>
                    <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={!!enviando} onChange={(e) => void enviar(l.id, e.target.files?.[0])} data-foto-entrada={l.id} />
                    <span className="text-[18px] leading-none text-suave" aria-hidden="true">+</span>
                    <span className="mt-1 text-[10.5px] leading-tight text-suave">{enviando === l.id ? 'Enviando…' : l.titulo}</span>
                  </label>
                )}
                <p className="mt-0.5 truncate text-center text-[10.5px] text-suave">{l.titulo}</p>
              </div>
            )
          })}
        </div>
        {erro && <p className="mt-1 text-[12.5px] text-loss">{erro}</p>}
      </div>

      {/* Link só de leitura */}
      {link && (
        <div className="flex flex-wrap items-center gap-2" data-consignacao-link>
          <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center rounded-full border border-linha px-3 text-[13px] font-medium text-grafite hover:border-grafite">
            Acompanhar
          </a>
          <button type="button" onClick={() => void copiarTexto(link).then((ok) => ok && (setCopiado(true), window.setTimeout(() => setCopiado(false), 2500)))} className="text-[13px] font-medium text-suave underline underline-offset-2" data-copiar-link-consignado>
            {copiado ? 'Link copiado' : 'Copiar link de acompanhamento'}
          </button>
          <span className="w-full text-[11.5px] text-suave">Só leitura: mostra o andamento, sem dado de cliente nem IMEI inteiro. Dá para mandar ao dono do aparelho.</span>
        </div>
      )}
    </div>
  )
}
