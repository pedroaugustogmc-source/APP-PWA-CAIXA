import { useEffect, useState } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { Bloco, Carregando } from '../components/comum/Esqueleto'
import { PaginaAparelho } from '../components/loja/PaginaAparelho'
import { Rastreio } from '../components/loja/Rastreio'
import { aparelhosParecidos, nomeAparelho } from '../lib/aparelho'
import { buscarAparelhoPorSlug, buscarCatalogo } from '../lib/dados'
import { formatarReaisCurto } from '../lib/dinheiro'
import type { AparelhoCompleto } from '../lib/tipos'
import { useLoja } from '../contexto'
import { definirTitulo } from './LojaLayout'
import { INTERVALO_LOJA, useAtualizacaoAutomatica } from '../../lib/sincronia'

type Estado = { tipo: 'carregando' } | { tipo: 'erro' } | { tipo: 'sumiu' } | { tipo: 'ok'; aparelho: AparelhoCompleto; outros: AparelhoCompleto[] }

export function LojaAparelho() {
  const { slug = '' } = useParams<{ slug: string }>()
  const { loja, config, previa } = useLoja()
  const [estado, setEstado] = useState<Estado>({ tipo: 'carregando' })
  const [tentativa, setTentativa] = useState(0)

  useEffect(() => {
    if (!loja) return
    let vivo = true
    setEstado({ tipo: 'carregando' })
    Promise.all([buscarAparelhoPorSlug(loja, slug, previa), buscarCatalogo(loja, previa).catch(() => [])])
      .then(([a, catalogo]) => {
        if (!vivo) return
        if (!a) return setEstado({ tipo: 'sumiu' })
        setEstado({ tipo: 'ok', aparelho: a, outros: aparelhosParecidos(a, catalogo) })
        const nome = nomeAparelho(a, a.modelo)
        definirTitulo(a.status === 'vendido' || !a.preco_centavos ? nome : `${nome} · ${formatarReaisCurto(a.preco_centavos)}`)
      })
      .catch(() => vivo && setEstado({ tipo: 'erro' }))
    return () => {
      vivo = false
    }
  }, [loja, slug, previa, tentativa])

  // Sincronia ao vivo: vendeu ou mudou o preço no painel, a página acompanha.
  useAtualizacaoAutomatica(async () => {
    if (!loja || estado.tipo !== 'ok') return
    try {
      const a = await buscarAparelhoPorSlug(loja, slug, previa)
      if (!a) setEstado({ tipo: 'sumiu' })
      else setEstado((e) => (e.tipo === 'ok' ? { ...e, aparelho: a } : e))
    } catch {
      // mantém o que está na tela
    }
  }, INTERVALO_LOJA)

  if (estado.tipo === 'sumiu') return <Navigate to="/loja?aviso=indisponivel" replace />

  if (estado.tipo === 'erro')
    return (
      <div className="mx-auto flex min-h-[50dvh] max-w-md flex-col items-center justify-center px-5 text-center">
        <h1 className="text-[22px] font-semibold">Não carregou o aparelho agora.</h1>
        <button
          type="button"
          onClick={() => setTentativa((t) => t + 1)}
          className="mt-6 inline-flex h-12 items-center rounded-full bg-grafite px-6 text-[15px] font-medium text-creme hover:bg-black"
        >
          Tentar de novo
        </button>
      </div>
    )

  if (estado.tipo === 'carregando')
    return (
      <div className="mx-auto max-w-6xl px-5 pt-2">
        <Carregando />
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          <Bloco className="aspect-[4/5] w-full rounded-[26px]" />
          <div className="min-w-0">
            <Bloco className="h-5 w-24 rounded-full" />
            <Bloco className="mt-4 h-10 w-4/5" />
            <Bloco className="mt-3 h-6 w-1/2" />
            <Bloco className="mt-8 h-12 w-40" />
            <Bloco className="mt-8 h-14 w-full rounded-full" />
          </div>
        </div>
      </div>
    )

  const a = estado.aparelho
  // Na prévia (rascunho ou loja fora do ar) a visita não é contada.
  const contar = !previa && a.status !== 'rascunho'
  return (
    <>
      <Rastreio aparelhoId={contar ? a.id : undefined} />
      <PaginaAparelho aparelho={a} config={config} outros={estado.outros} previa={!contar} />
    </>
  )
}
