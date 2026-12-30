import { Suspense, useEffect, useRef, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { Marca } from './Marca'
import { useAuth } from '../hooks/useAuth'
import { IconBell, IconCart, IconHome, IconSettings, IconStore, IconTag, IconWallet } from './icons'
import { AvisosProvider, useAvisos } from '../hooks/useAvisos'
import { SyncStatusBadge } from './SyncStatusBadge'
import { esconderDosBuscadores } from '../lib/acessoPainel'
import { sincronizarIdentidade } from '../lib/identidadeVisual'
import { lerLojaAtual } from '../lib/vitrineApi'
import { BotaoBusca } from './BuscaUniversal'
import { BotaoJarvis } from './Jarvis'
import { limparCacheDaBusca } from '../lib/buscaDados'
import { esquecerDonoDaLoja } from '../lib/donoDaLoja'
import { marcarPainelAberto } from '../lib/modoEscuro'
import { AvisoSemInternet } from './AvisoSemInternet'
import { ErroDeTela } from './ErroDeTela'
import { LoadingSpinner } from './LoadingSpinner'

// Menu de baixo enxuto (pedido do Pedro, 30/12/2026: "plataforma muito poluída"): 5 abas, a Loja no centro
// (pedido de 24/12). Avisos virou o sino do topo, e Ajustes, Ver loja e Sair ficam no botão "Mais" do topo.
const TABS = [
  { to: '/', label: 'Início', Icon: IconHome },
  { to: '/estoque', label: 'Estoque', Icon: IconTag },
  { to: '/estoque/vitrine', label: 'Loja', Icon: IconStore },
  { to: '/vendas', label: 'Vendas', Icon: IconCart },
  { to: '/financeiro', label: 'Financeiro', Icon: IconWallet },
]

/** A Vitrine mora em /estoque/vitrine, mas tem aba própria no menu: ali o "Estoque" não fica aceso. */
function abaAtiva(to: string, caminho: string): boolean {
  const naVitrine = caminho === '/estoque/vitrine' || caminho.startsWith('/estoque/vitrine/')
  if (to === '/') return caminho === '/'
  if (to === '/estoque') return (caminho === '/estoque' || caminho.startsWith('/estoque/')) && !naVitrine
  if (to === '/estoque/vitrine') return naVitrine
  if (to === '/financeiro') return caminho.startsWith('/financeiro')
  return caminho === to || caminho.startsWith(`${to}/`)
}

export function Layout() {
  // Modo escuro só vale dentro do painel: ao sair (loja do cliente, login), volta ao claro.
  useEffect(() => {
    marcarPainelAberto(true)
    return () => marcarPainelAberto(false)
  }, [])
  return (
    <AvisosProvider>
      <LayoutComAvisos />
    </AvisosProvider>
  )
}

function LayoutComAvisos() {
  const { signOut } = useAuth()
  const { importantes, recarregar } = useAvisos()
  const { pathname, hash } = useLocation()
  // Link com #parte (busca e JARVIS: "#entregas", "#mei", "#devolvidas"): rola até a parte quando ela aparecer
  // (a tela carrega os dados depois) e abre a seção recolhida.
  useEffect(() => {
    if (!hash || hash.length < 2) return
    let tentativas = 0
    const t = window.setInterval(() => {
      const alvo = document.getElementById(decodeURIComponent(hash.slice(1)))
      if (alvo) {
        if (alvo instanceof HTMLDetailsElement) alvo.open = true
        alvo.scrollIntoView({ behavior: 'smooth', block: 'start' })
        window.clearInterval(t)
      } else if (++tentativas > 40) window.clearInterval(t)
    }, 150)
    return () => window.clearInterval(t)
  }, [pathname, hash])
  // Toda vez que troca de tela, o sino relê os avisos (no máximo a cada 5 s): o que você
  // acabou de fazer em outra tela (pagar conta, vender, publicar) já some do número na hora.
  useEffect(() => esconderDosBuscadores(), [])
  // Cores e logo da loja: busca no banco ao abrir o painel (a cópia do aparelho já foi aplicada).
  useEffect(() => {
    void lerLojaAtual()
      .then(({ lojaId }) => {
        if (lojaId) void sincronizarIdentidade(lojaId)
      })
      .catch(() => {})
  }, [])
  const ultimaLeitura = useRef(Date.now())
  useEffect(() => {
    if (Date.now() - ultimaLeitura.current < 5_000) return
    ultimaLeitura.current = Date.now()
    void recarregar()
  }, [pathname, recarregar])

  return (
    <div className="flex min-h-[100dvh] flex-col bg-slate-50">
      {/* No app instalado no iPhone a tela vai até em cima (atrás do relógio e da bateria): a barra
          desce o tamanho dessa área para o logo, o "Ver loja" e o "Sair" nunca ficarem escondidos. */}
      <header
        data-barra-topo
        className="sticky top-0 z-40 flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-sm"
      >
        <div className="flex items-center gap-2">
          <h1 aria-label="PhoneItz">
            <Marca />
          </h1>
        </div>
        <div className="flex items-center gap-2.5">
          <SyncStatusBadge />
          <BotaoJarvis />
          <BotaoBusca />
          <Link
            to="/avisos"
            data-topo-avisos
            aria-current={pathname === '/avisos' ? 'page' : undefined}
            aria-label={importantes > 0 ? `Avisos, ${importantes} pedindo atenção` : 'Avisos'}
            className={`relative grid h-9 w-9 place-items-center rounded-full transition-colors ${pathname === '/avisos' ? 'bg-grafite text-creme' : 'text-grafite hover:bg-vitrine'}`}
          >
            <IconBell className="h-[22px] w-[22px]" />
            {importantes > 0 && (
              <span className="absolute -top-0.5 -right-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-terracota px-1 text-[11px] font-semibold leading-none text-white tabular-nums">
                {importantes > 9 ? '9+' : importantes}
              </span>
            )}
          </Link>
          <MenuMais
            ativo={pathname === '/config' || pathname.startsWith('/config/')}
            onSair={() => {
              limparCacheDaBusca()
              esquecerDonoDaLoja()
              void signOut()
            }}
          />
        </div>
      </header>

      <main className="flex-1 overflow-y-auto px-4 py-4 pb-32 [scroll-padding-bottom:8rem]">
        <AvisoSemInternet />
        {/* Cada tela tem a própria rede de segurança (volta ao trocar de tela). */}
        <ErroDeTela key={pathname}>
          <Suspense fallback={<LoadingSpinner />}>
            <Outlet />
          </Suspense>
        </ErroDeTela>
      </main>

      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-40 flex border-t border-linha bg-papel/95 backdrop-blur-sm">
        {TABS.map(({ to, label, Icon }) => {
          const isActive = abaAtiva(to, pathname)
          const centro = to === '/estoque/vitrine'
          return (
            <Link
              key={to}
              to={to}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex min-h-[4.25rem] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-0 pt-2 pb-2.5 text-[11px] transition-colors ${
                isActive ? 'font-semibold text-grafite' : 'text-slate-500 hover:text-grafite'
              }`}
            >
              {isActive && !centro && <span className="absolute top-0 h-0.5 w-9 rounded-full bg-grafite" />}
              <span
                className={`relative grid h-10 place-items-center ${
                  centro ? `w-10 rounded-full ${isActive ? 'bg-grafite text-creme' : 'border border-linha-forte bg-papel text-grafite'}` : 'w-full'
                }`}
              >
                <Icon className={`shrink-0 ${centro ? 'h-[22px] w-[22px]' : 'h-6 w-6'}`} />
              </span>
              <span className="w-full truncate text-center">{label}</span>
            </Link>
          )
        })}
      </nav>
    </div>
  )
}

/** Botão "Mais" do topo: Ajustes, a loja do cliente e Sair, longe do dedo (Sair não fica mais exposto). */
function MenuMais({ ativo, onSair }: { ativo: boolean; onSair: () => void }) {
  const [aberto, setAberto] = useState(false)
  const caixa = useRef<HTMLDivElement>(null)
  const { pathname } = useLocation()
  useEffect(() => setAberto(false), [pathname])
  useEffect(() => {
    if (!aberto) return
    const fora = (e: PointerEvent) => {
      if (caixa.current && !caixa.current.contains(e.target as Node)) setAberto(false)
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setAberto(false)
    document.addEventListener('pointerdown', fora)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', fora)
      document.removeEventListener('keydown', esc)
    }
  }, [aberto])
  const item = 'flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[14.5px] text-grafite hover:bg-vitrine'
  return (
    <div className="relative" ref={caixa}>
      <button
        type="button"
        aria-label="Mais"
        aria-haspopup="menu"
        aria-expanded={aberto}
        onClick={() => setAberto(!aberto)}
        data-topo-mais
        className={`grid h-9 w-9 place-items-center rounded-full transition-colors ${ativo || aberto ? 'bg-grafite text-creme' : 'text-grafite hover:bg-vitrine'}`}
      >
        <IconSettings className="h-[22px] w-[22px]" />
      </button>
      {aberto && (
        <div role="menu" className="absolute right-0 top-11 z-50 w-56 rounded-2xl border border-linha bg-papel p-1.5 shadow-[0_12px_32px_rgba(44,45,43,0.14)]" data-topo-menu>
          <Link to="/config" role="menuitem" className={item}>
            <IconSettings className="h-5 w-5 text-suave" />
            Ajustes
          </Link>
          <Link to="/loja" role="menuitem" className={item}>
            <IconStore className="h-5 w-5 text-suave" />
            Ver loja
          </Link>
          <div className="my-1 h-px bg-linha" />
          <button type="button" role="menuitem" onClick={onSair} className={`${item} text-suave`}>
            Sair
          </button>
        </div>
      )}
    </div>
  )
}
