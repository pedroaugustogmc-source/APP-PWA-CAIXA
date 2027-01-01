import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Bloco } from '../components/comum/Esqueleto'
import { CartaoAparelho } from '../components/loja/CartaoAparelho'
import { BotaoAviso } from '../components/loja/PedirAviso'
import Link from '../nav'
import { buscarCatalogo } from '../lib/dados'
import { tituloDoModelo } from '../lib/extras'
import type { AparelhoCompleto } from '../lib/tipos'
import { useLoja } from '../contexto'
import { definirTitulo } from './LojaLayout'

const nomeDoSlug = (slug: string) =>
  slug
    .split('-')
    .map((p) => (p === 'iphone' ? 'iPhone' : p === 'se' ? 'SE' : p.charAt(0).toUpperCase() + p.slice(1)))
    .join(' ')

/** Uma página por modelo, para quem procura no Google "iPhone 13 seminovo em Imperatriz". */
export function LojaModelo() {
  const { slug = '' } = useParams<{ slug: string }>()
  const { loja, config, previa } = useLoja()
  const [aparelhos, setAparelhos] = useState<AparelhoCompleto[] | null>(null)
  const nome = aparelhos?.[0]?.modelo.nome ?? nomeDoSlug(slug)

  useEffect(() => {
    if (!loja) return
    let vivo = true
    void buscarCatalogo(loja, previa)
      .catch(() => [])
      .then((lista) => vivo && setAparelhos(lista.filter((a) => a.modelo.slug === slug)))
    return () => {
      vivo = false
    }
  }, [loja, previa, slug])

  useEffect(() => {
    const t = tituloDoModelo(nome)
    definirTitulo(t.titulo)
    let meta = document.querySelector<HTMLMetaElement>('meta[name="description"]')
    if (!meta) {
      meta = document.createElement('meta')
      meta.name = 'description'
      document.head.appendChild(meta)
    }
    const antes = meta.content
    meta.content = t.descricao
    return () => {
      meta.content = antes
    }
  }, [nome])

  return (
    <div className="mx-auto max-w-6xl px-5 py-8" data-loja-modelo>
      <h1 className="text-[26px] font-medium tracking-[-0.02em] text-grafite">{nome} em Imperatriz</h1>
      {aparelhos === null ? (
        <Bloco className="mt-6 h-64" />
      ) : aparelhos.length === 0 ? (
        <div className="mt-4 max-w-md">
          <p className="text-[15px] text-suave">Nenhum {nome} disponível agora. Avisamos quando chegar.</p>
          <BotaoAviso className="mt-4">Me avise quando chegar</BotaoAviso>
        </div>
      ) : (
        <>
          <p className="mt-2 text-[15px] text-suave">
            {aparelhos.length} {aparelhos.length === 1 ? 'aparelho disponível' : 'aparelhos disponíveis'}.
          </p>
          <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4">
            {aparelhos.map((a, i) => (
              <li key={a.id}>
                <CartaoAparelho aparelho={a} taxasBp={config.taxas_bp} prioridade={i < 2} />
              </li>
            ))}
          </ul>
        </>
      )}
      <Link href="/" className="mt-10 inline-flex min-h-11 items-center text-[14.5px] text-grafite underline underline-offset-4">
        Ver todos os aparelhos
      </Link>
    </div>
  )
}
