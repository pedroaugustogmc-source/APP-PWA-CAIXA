import { enderecoPublico } from '../../lib/enderecoPublico'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import QRCode from 'qrcode'
import { capa, nomeAparelho } from '../lib/aparelho'
import { buscarAparelhoPorSlug } from '../lib/dados'
import { urlFoto } from '../lib/supabase/config'
import type { AparelhoCompleto } from '../lib/tipos'
import { useLoja } from '../contexto'
import { definirTitulo } from './LojaLayout'
import { fichaDoCliente } from '../../lib/fichaCliente'

// Laudo do aparelho (fila aprovada pelo Pedro): página só de leitura com o estado técnico do aparelho, para o
// cliente conferir antes e guardar depois da compra. Sem o IMEI (nem parte dele: regra do Pedro), sem preço
// (o preço muda; o laudo fica) e sem nenhum dado do painel. Abre para o público só com a loja no ar;
// antes disso, só para quem é da loja (prévia).

type Estado = { tipo: 'carregando' } | { tipo: 'erro' } | { tipo: 'sumiu' } | { tipo: 'ok'; aparelho: AparelhoCompleto; qr: string }

function dataBr(iso: string | null): string | null {
  if (!iso) return null
  const dia = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Fortaleza', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(iso))
  return dia
}

import { FaixaVendido } from '../components/loja/FaixaVendido'

export function LojaLaudo() {
  const { slug = '' } = useParams<{ slug: string }>()
  const { loja, config, previa } = useLoja()
  const [estado, setEstado] = useState<Estado>({ tipo: 'carregando' })

  useEffect(() => {
    if (!loja) return
    let vivo = true
    setEstado({ tipo: 'carregando' })
    buscarAparelhoPorSlug(loja, slug, previa)
      .then(async (a) => {
        if (!vivo) return
        if (!a) return setEstado({ tipo: 'sumiu' })
        const qr = await QRCode.toDataURL(`${enderecoPublico()}/loja/laudo/${a.slug}`, { margin: 0, width: 220, errorCorrectionLevel: 'M', color: { dark: '#2C2D2B', light: '#FFFFFF' } })
        if (!vivo) return
        setEstado({ tipo: 'ok', aparelho: a, qr })
        definirTitulo(`Laudo · ${nomeAparelho(a, a.modelo)}`)
      })
      .catch(() => vivo && setEstado({ tipo: 'erro' }))
    return () => {
      vivo = false
    }
  }, [loja, slug, previa])

  if (estado.tipo === 'carregando') return <p className="px-5 py-16 text-center text-[15px] text-[#5f5d58]">Carregando o laudo…</p>
  if (estado.tipo === 'erro')
    return <p className="px-5 py-16 text-center text-[15px] text-[#5f5d58]">Não carregou o laudo agora. Confira a internet e tente de novo.</p>
  if (estado.tipo === 'sumiu')
    return (
      <div className="mx-auto max-w-md px-5 py-16 text-center" data-laudo-indisponivel>
        <h1 className="text-[22px] font-semibold">Laudo indisponível</h1>
        <p className="mt-2 text-[15px] text-[#5f5d58]">Este aparelho não está mais na vitrine.</p>
        <Link to="/loja" className="mt-5 inline-flex min-h-11 items-center rounded-full bg-[#2c2d2b] px-5 text-[15px] font-medium text-white">
          Ver a vitrine
        </Link>
      </div>
    )

  const a = estado.aparelho
  const nome = nomeAparelho(a, a.modelo)
  const foto = capa(a)
  const ficha = fichaDoCliente(a, config.garantia_padrao ?? null)
  const conferido = dataBr(a.conferido_em)
  const loja_ = loja?.nome_publico?.trim() || 'PhoneItz'

  return (
    <article className="mx-auto max-w-2xl px-5 pb-16 pt-6 print:max-w-none print:px-0 print:pt-0" data-laudo>
      <style>{'@media print { header, footer, nav, [data-laudo-acoes] { display: none !important } body { background: #fff !important } }'}</style>
      {previa && (
        <p className="mb-4 rounded-2xl border border-[#b7791f]/30 bg-[#b7791f]/5 px-4 py-2.5 text-[13.5px] text-[#8a5a12] print:hidden" data-laudo-previa>
          Prévia: o cliente só abre este laudo quando a loja estiver no ar.
        </p>
      )}
      <div className="flex items-start justify-between gap-4 border-b-2 border-[#2c2d2b] pb-4" data-laudo-topo>
        <div>
          <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-[#ad5c30]">Laudo do aparelho</p>
          <h1 className="mt-1 text-[24px] font-semibold leading-tight tracking-[-0.01em]" data-laudo-nome>
            {nome}
          </h1>
          <p className="mt-1 text-[13.5px] text-[#5f5d58]">
            {loja_} · {a.codigo}
            {a.status === 'vendido' ? ' · Vendido' : ''}
          </p>
        </div>
        <img src={estado.qr} alt="QR deste laudo" className="h-20 w-20 shrink-0" data-laudo-qr />
      </div>

      {foto && (
        <div className="relative mt-5 w-full max-w-sm overflow-hidden rounded-3xl print:max-w-[45%]">
          <img src={urlFoto(foto.caminho_media)} alt={nome} className="aspect-[4/5] w-full object-cover" />
          {a.status === 'vendido' && <FaixaVendido />}
        </div>
      )}

      <dl className="mt-5 divide-y divide-[#e3dfd6] rounded-3xl border border-[#e3dfd6] bg-[#fffefb] px-4" data-laudo-ficha>
        {ficha.map((l) => (
          <div key={l.rotulo} className="flex items-baseline justify-between gap-4 py-3">
            <dt className="shrink-0 text-[14px] text-[#5f5d58]">{l.rotulo}</dt>
            <dd className="text-right text-[15px] font-medium">{l.valor}</dd>
          </div>
        ))}
      </dl>

      <p className="mt-4 text-[13px] leading-relaxed text-[#5f5d58]" data-laudo-rodape>
        {conferido ? `Aparelho conferido pela ${loja_} em ${conferido}. ` : ''}
        Este laudo descreve o estado do aparelho informado pela loja. Ele não substitui o comprovante de venda.
      </p>

      <div className="mt-6 flex flex-wrap gap-2" data-laudo-acoes>
        <button type="button" onClick={() => window.print()} className="inline-flex min-h-11 items-center rounded-full bg-[#2c2d2b] px-5 text-[15px] font-medium text-white" data-laudo-imprimir>
          Salvar em PDF ou imprimir
        </button>
        {a.status !== 'vendido' && (
          <Link to={`/loja/aparelho/${a.slug}`} className="inline-flex min-h-11 items-center rounded-full border border-[#e3dfd6] px-5 text-[15px] font-medium">
            Ver o aparelho na loja
          </Link>
        )}
      </div>
    </article>
  )
}
