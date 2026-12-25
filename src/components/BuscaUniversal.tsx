import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import { buscar, type Destino, type ItemBusca, type Resultado } from '../lib/buscaUniversal'
import { lerDadosDaBusca } from '../lib/buscaDados'
import { BotaoLerImei } from './BotaoLerImei'

const reais = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

function IconeLupa({ className = 'h-[18px] w-[18px]' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </svg>
  )
}

/** Botão da lupa no topo do painel. Atalhos no computador: "/" ou Ctrl+K (Cmd+K no Mac). */
export function BotaoBusca() {
  const [aberta, setAberta] = useState(false)
  useEffect(() => {
    function atalho(e: globalThis.KeyboardEvent) {
      const alvo = e.target as HTMLElement | null
      const digitando = !!alvo && (alvo.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(alvo.tagName))
      if ((e.key === 'k' || e.key === 'K') && (e.ctrlKey || e.metaKey)) {
        e.preventDefault()
        setAberta(true)
      } else if (e.key === '/' && !digitando && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault()
        setAberta(true)
      }
    }
    window.addEventListener('keydown', atalho)
    return () => window.removeEventListener('keydown', atalho)
  }, [])
  return (
    <>
      <button
        type="button"
        onClick={() => setAberta(true)}
        aria-label="Buscar"
        title="Buscar (/)"
        data-botao-busca
        className="grid h-9 w-9 place-items-center rounded-full border border-slate-300 text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50"
      >
        <IconeLupa />
      </button>
      {/* Fora da barra do topo (que tem desfoque e camada própria): a busca cobre a tela inteira, menu de baixo incluído. */}
      {aberta && createPortal(<BuscaUniversal aoFechar={() => setAberta(false)} />, document.body)}
    </>
  )
}

export function BuscaUniversal({ aoFechar }: { aoFechar: () => void }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { pathname } = location
  const [texto, setTexto] = useState('')
  const consulta = useDeferredValue(texto)
  const [itens, setItens] = useState<ItemBusca[] | null>(null)
  const [falhas, setFalhas] = useState<string[]>([])
  const [erro, setErro] = useState(false)
  const [ativo, setAtivo] = useState(0)
  const campo = useRef<HTMLInputElement>(null)
  // O endereço de verdade na hora de abrir (não o da tela ainda na frente): a tela nova pode estar
  // carregando, e quando ela aparece a busca não pode fechar sozinha. Só fecha se o endereço mudar depois.
  const caminhoInicial = useRef(typeof window !== 'undefined' ? window.location.pathname : pathname)

  useEffect(() => {
    let vivo = true
    lerDadosDaBusca()
      .then((r) => {
        if (!vivo) return
        setItens(r.itens)
        setFalhas(r.falhas)
      })
      .catch(() => vivo && setErro(true))
    return () => {
      vivo = false
    }
  }, [])

  // Trava a rolagem da página atrás da busca e devolve o foco quando fecha.
  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    campo.current?.focus()
    return () => {
      document.body.style.overflow = overflow
      anterior?.focus?.()
    }
  }, [])

  // Trocou de endereço depois de abrir (voltar do celular, por exemplo): fecha. Confere o endereço de
  // verdade do navegador, não o da tela: a tela que já estava carregando quando a busca abriu não conta.
  useEffect(() => {
    if (window.location.pathname !== caminhoInicial.current) aoFechar()
  }, [location.key, aoFechar])
  // Voltar ou avançar do navegador sempre fecha, mesmo com a tela ainda carregando.
  useLayoutEffect(() => {
    const fechar = () => aoFechar()
    window.addEventListener('popstate', fechar)
    return () => window.removeEventListener('popstate', fechar)
  }, [aoFechar])

  const grupos = useMemo(() => (itens ? buscar(itens, consulta) : []), [itens, consulta])
  const planos = useMemo(() => grupos.flatMap((g) => g.resultados), [grupos])

  const abrir = useCallback(
    (d: Destino) => {
      aoFechar()
      navigate(d.para, { state: d.estado ?? null })
    },
    [aoFechar, navigate],
  )

  function teclas(e: KeyboardEvent<HTMLDivElement>) {
    // Com a câmera aberta, as teclas são dela.
    if (document.querySelector('[data-leitor-imei]')) return
    if (e.key === 'Escape') {
      e.preventDefault()
      aoFechar()
    } else if (e.key === 'ArrowDown' && planos.length) {
      e.preventDefault()
      setAtivo((a) => (a + 1) % planos.length)
    } else if (e.key === 'ArrowUp' && planos.length) {
      e.preventDefault()
      setAtivo((a) => (a - 1 + planos.length) % planos.length)
    } else if (e.key === 'Enter' && planos[ativo] && (e.target as HTMLElement).tagName === 'INPUT') {
      e.preventDefault()
      abrir(planos[ativo].item.destino)
    }
  }

  useEffect(() => {
    document.querySelector(`[data-resultado-indice="${ativo}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [ativo])

  const posicao = new Map(planos.map((r, i) => [r, i]))
  const vazio = consulta.trim().length === 0
  return (
    <div className="fixed inset-0 z-[60] flex justify-center bg-grafite/40 backdrop-blur-[2px] sm:items-start sm:p-6 sm:pt-[12vh]" onMouseDown={(e) => e.target === e.currentTarget && aoFechar()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Buscar no painel"
        data-busca-universal
        onKeyDown={teclas}
        className="flex h-[100dvh] w-full flex-col bg-creme sm:h-auto sm:max-h-[76vh] sm:max-w-xl sm:rounded-3xl sm:border sm:border-linha sm:shadow-2xl"
      >
        <div className="flex items-center gap-2 border-b border-linha px-3 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:pt-3">
          <span className="pl-1 text-suave">
            <IconeLupa className="h-5 w-5" />
          </span>
          <input
            ref={campo}
            type="search"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            value={texto}
            onChange={(e) => {
              setTexto(e.target.value)
              setAtivo(0)
            }}
            placeholder="IMEI, cliente, modelo, A05, valor ou tela"
            aria-label="O que você procura"
            className="min-h-11 min-w-0 flex-1 bg-transparent text-[16px] text-grafite outline-none placeholder:text-suave/80 focus-visible:outline-none [&::-webkit-search-cancel-button]:appearance-none"
          />
          {texto && (
            <button
              type="button"
              onClick={() => {
                setTexto('')
                setAtivo(0)
                campo.current?.focus()
              }}
              className="min-h-9 shrink-0 rounded-full px-2 text-[13px] font-medium text-suave hover:text-grafite"
            >
              Limpar
            </button>
          )}
          <BotaoLerImei rotulo="IMEI" titulo="Ler o IMEI para buscar" aoLer={(imei) => {
              setTexto(imei)
              setAtivo(0)
            }} />
          <button type="button" onClick={aoFechar} className="min-h-9 rounded-full px-3 text-[14px] font-medium text-suave hover:text-grafite">
            Fechar
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-2" data-busca-resultados>
          {erro && <p className="px-3 py-6 text-center text-[14px] text-loss">Não consegui ler os dados agora. Confira a internet e tente de novo.</p>}
          {!erro && itens === null && <p className="px-3 py-6 text-center text-[14px] text-suave" data-busca-carregando>Carregando…</p>}
          {!erro && itens !== null && vazio && (
            <div className="space-y-2 px-3 py-4 text-[14px] text-suave">
              <p className="font-medium text-grafite">Procure por:</p>
              <ul className="space-y-1.5">
                <li>IMEI inteiro ou só os 4 últimos números</li>
                <li>Modelo, cor ou capacidade (13 azul, 15 pro max 256)</li>
                <li>Código da Loja (A05)</li>
                <li>Nome ou telefone do cliente</li>
                <li>Valor (2.100) para achar aparelho, venda ou conta</li>
                <li>Uma tela ou ferramenta (pix, previsão de caixa, o que comprar, consignação)</li>
              </ul>
              <p className="hidden pt-2 text-[12.5px] sm:block">No computador: aperte / ou Ctrl+K para abrir, ↑ ↓ para escolher e Enter para abrir.</p>
            </div>
          )}
          {!erro && itens !== null && !vazio && grupos.length === 0 && (
            <p className="px-3 py-6 text-center text-[14px] text-suave" data-busca-nada>
              Nada encontrado para “{consulta.trim()}”.
            </p>
          )}
          {grupos.map((g) => (
            <section key={g.tipo} aria-label={g.titulo} className="mb-2" data-busca-grupo={g.tipo}>
              <h3 className="px-3 pb-1 pt-2 text-[12px] font-semibold uppercase tracking-[0.08em] text-suave">
                {g.titulo}
                {g.total > g.resultados.length && <span className="font-normal normal-case tracking-normal"> · mostrando {g.resultados.length} de {g.total}</span>}
              </h3>
              <ul>
                {g.resultados.map((r: Resultado) => {
                  const i = posicao.get(r) ?? -1
                  const esteAtivo = i === ativo
                  return (
                    <li key={r.item.id} className="flex items-stretch gap-1">
                      <button
                        type="button"
                        data-resultado-indice={i}
                        data-resultado={`${r.item.tipo}:${r.item.id}`}
                        aria-current={esteAtivo ? 'true' : undefined}
                        onMouseEnter={() => setAtivo(i)}
                        onClick={() => abrir(r.item.destino)}
                        className={`flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-2xl px-3 py-2 text-left transition-colors ${esteAtivo ? 'bg-papel shadow-[inset_0_0_0_1px_var(--color-linha)]' : 'hover:bg-papel/70'}`}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[15px] font-medium text-grafite">{r.item.titulo}</span>
                          <span className="block truncate text-[12.5px] text-suave">
                            {r.item.detalhe}
                            {r.motivo && <span className="text-terracota"> · {r.motivo}</span>}
                          </span>
                        </span>
                        {r.item.valor !== null && <span className="shrink-0 text-[14px] font-medium tabular-nums text-grafite">{reais(r.item.valor)}</span>}
                      </button>
                      {r.item.destinoLoja && (
                        <button
                          type="button"
                          onClick={() => abrir(r.item.destinoLoja!)}
                          className="shrink-0 self-center rounded-full border border-linha px-2.5 py-1.5 text-[12.5px] font-medium text-suave hover:border-grafite hover:text-grafite"
                          aria-label={`Abrir ${r.item.titulo} na Loja`}
                        >
                          Loja
                        </button>
                      )}
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
          {falhas.length > 0 && <p className="px-3 py-2 text-[12.5px] text-alerta">Não consegui ler agora: {falhas.join(', ')}. O resto da busca funciona.</p>}
        </div>
      </div>
    </div>
  )
}
