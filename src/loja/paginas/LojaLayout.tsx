import { useEffect, useState } from 'react'
import { Link as RouterLink, Outlet, useLocation } from 'react-router-dom'
import { Cabecalho } from '../components/loja/Cabecalho'
import { Rodape } from '../components/loja/Rodape'
import { Carregando, Bloco } from '../components/comum/Esqueleto'
import { buscarLoja, type LojaCarregada } from '../lib/dados'
import { lojaDoAviso } from '../lib/acoes'
import { linkInstagram } from '../lib/contato'
import { CONFIG_VAZIA } from '../lib/tipos'
import { LojaContexto } from '../contexto'
import { Marca } from '../components/Marca'
import { sincronizarIdentidade } from '../../lib/identidadeVisual'
import { INTERVALO_LOJA, useAtualizacaoAutomatica } from '../../lib/sincronia'

export const TITULO_LOJA = 'PhoneItz · iPhones seminovos e lacrados em Imperatriz'

export function definirTitulo(titulo?: string) {
  document.title = titulo ? `${titulo} · PhoneItz` : TITULO_LOJA
}

function LojaFechada() {
  return (
    <main className="mx-auto flex min-h-[70dvh] max-w-md flex-col items-center justify-center px-5 text-center">
      <Marca />
      <h1 className="mt-6 text-[26px] font-medium tracking-[-0.02em]">A loja abre em breve.</h1>
      <p className="mt-2 text-[15px] text-suave">Enquanto isso, fale com a gente no Instagram.</p>
      <a
        href={linkInstagram(CONFIG_VAZIA)}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-6 inline-flex h-12 items-center rounded-full bg-grafite px-6 text-[15px] font-medium text-creme hover:bg-black"
      >
        Abrir o Instagram
      </a>
    </main>
  )
}

function ErroLoja({ tentar }: { tentar: () => void }) {
  return (
    <main className="mx-auto flex min-h-[60dvh] max-w-md flex-col items-center justify-center px-5 text-center">
      <p className="text-[13px] font-medium uppercase tracking-[0.06em] text-suave">PhoneItz</p>
      <h1 className="mt-3 text-[24px] font-semibold">Não carregou agora.</h1>
      <p className="mt-2 text-[15px] text-suave">Confira a internet e tente de novo.</p>
      <button
        type="button"
        onClick={tentar}
        className="mt-6 inline-flex h-12 items-center rounded-full bg-grafite px-6 text-[15px] font-medium text-creme hover:bg-black"
      >
        Tentar de novo
      </button>
    </main>
  )
}

/** Moldura da loja do cliente: topo, rodapé e os dados da loja para as páginas. */
export function LojaLayout() {
  const [dados, setDados] = useState<LojaCarregada | null>(null)
  const [erro, setErro] = useState(false)
  const [tentativa, setTentativa] = useState(0)
  const { pathname } = useLocation()

  useEffect(() => {
    let vivo = true
    setErro(false)
    buscarLoja()
      .then((d) => {
        if (!vivo) return
        lojaDoAviso.lojaId = d.loja?.loja_id ?? null
        lojaDoAviso.previa = d.previa
        lojaDoAviso.equipe = d.equipe
        setDados(d)
        // Cores e logo da loja (as que o lojista enviou em Ajustes › Identidade visual).
        if (d.loja?.loja_id) void sincronizarIdentidade(d.loja.loja_id)
      })
      .catch(() => vivo && setErro(true))
    return () => {
      vivo = false
    }
  }, [tentativa])

  // Sincronia ao vivo dos ajustes da loja (aviso no topo, WhatsApp, taxas, loja no ar).
  useAtualizacaoAutomatica(async () => {
    try {
      const d = await buscarLoja()
      lojaDoAviso.lojaId = d.loja?.loja_id ?? null
      lojaDoAviso.previa = d.previa
      lojaDoAviso.equipe = d.equipe
      setDados((antes) => (JSON.stringify(antes) === JSON.stringify(d) ? antes : d))
    } catch {
      // mantém o que está na tela
    }
  }, INTERVALO_LOJA)

  // Cada página da loja abre do topo, como num site.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  // A loja usa a cor de fundo dela no topo do navegador do celular.
  useEffect(() => {
    definirTitulo()
    const anterior = document.documentElement.style.background
    document.documentElement.style.background = 'var(--color-creme)'
    return () => {
      document.documentElement.style.background = anterior
    }
  }, [])

  return (
    <div className="flex min-h-dvh flex-col bg-creme font-sans text-grafite antialiased">
      {erro ? (
        <ErroLoja tentar={() => setTentativa((t) => t + 1)} />
      ) : !dados ? (
        <div className="mx-auto w-full max-w-6xl px-5 pt-6">
          <Carregando />
          <Bloco className="h-9 w-2/3 max-w-md" />
          <Bloco className="mt-3 h-5 w-1/2 max-w-sm" />
          <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <li key={i}>
                <Bloco className="aspect-[4/5] rounded-[22px]" />
                <Bloco className="mt-3 h-5 w-4/5" />
              </li>
            ))}
          </ul>
        </div>
      ) : !dados.loja ? (
        <LojaFechada />
      ) : (
        <LojaContexto.Provider value={dados}>
          {/* Só aparece para quem está logado no painel (o Pedro e a equipe). Cliente não faz login, então nunca vê. */}
          {dados.equipe && (
            <div className="flex items-center justify-between gap-3 bg-grafite px-5 py-2 text-[13px] text-creme">
              <span>Você está logado como lojista.</span>
              <RouterLink to="/" className="rounded-full bg-creme px-3 py-1 font-semibold text-grafite">
                Abrir painel
              </RouterLink>
            </div>
          )}
          {dados.previa && (
            <div className="bg-terracota px-5 py-2 text-center text-[13px] leading-snug text-creme" role="status">
              Prévia: a loja ainda está fora do ar. Só você está vendo. Rascunhos aparecem marcados.
            </div>
          )}
          <Cabecalho config={dados.config} />
          {/* Visitas e cliques só contam de cliente de verdade: quem está logado no painel não entra na conta. */}
          <main className="flex-1" data-loja={dados.equipe ? undefined : dados.loja.loja_id}>
            <Outlet />
          </main>
          <Rodape config={dados.config} />
        </LojaContexto.Provider>
      )}
    </div>
  )
}
