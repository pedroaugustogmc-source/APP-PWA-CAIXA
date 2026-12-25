import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { souDonoDaLoja } from '../lib/donoDaLoja'
import { useAvisos } from '../hooks/useAvisos'
import { EXEMPLOS_JARVIS, interpretarComando } from '../lib/jarvisFala'
import { responder, type AcaoJarvis, type RespostaJarvis } from '../lib/jarvisRespostas'
import { lerDadosJarvis } from '../lib/jarvisDados'

// JARVIS (pedido do Pedro, 25/12/2026): assistente do painel, só do dono. Você fala ou digita e ele
// responde com os números da loja ou abre a tela certa. Sem custo: a voz é a do próprio navegador
// (Chrome ou Safari) e a conta é feita aqui no aparelho, com os mesmos cálculos das telas.
// Ele nunca apaga nem grava nada sozinho: cadastrar e vender abrem o formulário já preenchido.

interface Mensagem {
  id: number
  de: 'voce' | 'jarvis'
  texto: string
  linhas?: string[]
  acoes?: AcaoJarvis[]
}

interface Reconhecedor {
  lang: string
  interimResults: boolean
  continuous: boolean
  maxAlternatives: number
  start: () => void
  stop: () => void
  abort: () => void
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
}

function criarReconhecedor(): Reconhecedor | null {
  const w = window as unknown as { SpeechRecognition?: new () => Reconhecedor; webkitSpeechRecognition?: new () => Reconhecedor }
  const Classe = w.SpeechRecognition ?? w.webkitSpeechRecognition
  if (!Classe) return null
  try {
    return new Classe()
  } catch {
    return null
  }
}

const temVoz = () => typeof window !== 'undefined' && !!((window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition || (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition)

const CHAVE_FALAR = 'phoneitz.jarvis.falar'
function lerFalar(): boolean {
  try {
    return localStorage.getItem(CHAVE_FALAR) !== '0'
  } catch {
    return true
  }
}
function guardarFalar(v: boolean) {
  try {
    localStorage.setItem(CHAVE_FALAR, v ? '1' : '0')
  } catch {
    /* sem armazenamento: vale só nesta visita */
  }
}

function falarEmVoz(texto: string) {
  try {
    if (!('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(texto.replace(/R\$\s?/g, '').replace(/·/g, ','))
    u.lang = 'pt-BR'
    const voz = window.speechSynthesis.getVoices().find((v) => v.lang?.toLowerCase().startsWith('pt-br')) ?? window.speechSynthesis.getVoices().find((v) => v.lang?.toLowerCase().startsWith('pt'))
    if (voz) u.voice = voz
    u.rate = 1.05
    window.speechSynthesis.speak(u)
  } catch {
    /* navegador sem voz: fica só o texto */
  }
}

function IconeJarvis({ className = 'h-[18px] w-[18px]' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="3.2" />
      <path d="M12 3.5v2.3M12 18.2v2.3M3.5 12h2.3M18.2 12h2.3" />
    </svg>
  )
}

function IconeMicrofone({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
    </svg>
  )
}

/** Botão do topo (só o dono vê). Abre com um toque ou com Ctrl+J / Cmd+J. */
export function BotaoJarvis() {
  const [dono, setDono] = useState(false)
  const [aberto, setAberto] = useState(false)
  useEffect(() => {
    let vivo = true
    void souDonoDaLoja().then((d) => vivo && setDono(d))
    return () => {
      vivo = false
    }
  }, [])
  useEffect(() => {
    if (!dono) return
    function atalho(e: globalThis.KeyboardEvent) {
      if ((e.key === 'j' || e.key === 'J') && (e.ctrlKey || e.metaKey)) {
        e.preventDefault()
        setAberto(true)
      }
    }
    window.addEventListener('keydown', atalho)
    return () => window.removeEventListener('keydown', atalho)
  }, [dono])
  if (!dono) return null
  return (
    <>
      <button
        type="button"
        onClick={() => setAberto(true)}
        aria-label="JARVIS, assistente da loja"
        title="JARVIS (Ctrl+J)"
        data-botao-jarvis
        className="grid h-9 w-9 place-items-center rounded-full bg-grafite text-creme transition-opacity hover:opacity-90"
      >
        <IconeJarvis />
      </button>
      {aberto && createPortal(<Jarvis aoFechar={() => setAberto(false)} />, document.body)}
    </>
  )
}

export function Jarvis({ aoFechar }: { aoFechar: () => void }) {
  const navigate = useNavigate()
  const { avisos } = useAvisos()
  const [mensagens, setMensagens] = useState<Mensagem[]>([])
  const [texto, setTexto] = useState('')
  const [pensando, setPensando] = useState(false)
  const [ouvindo, setOuvindo] = useState(false)
  const [falar, setFalar] = useState(lerFalar)
  const [avisoVoz, setAvisoVoz] = useState<string | null>(null)
  const campo = useRef<HTMLInputElement>(null)
  const lista = useRef<HTMLDivElement>(null)
  const reconhecedor = useRef<Reconhecedor | null>(null)
  const proximoId = useRef(1)
  const vozDisponivel = temVoz()

  useEffect(() => {
    campo.current?.focus()
    const corpo = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = corpo
      reconhecedor.current?.abort()
      try {
        window.speechSynthesis?.cancel()
      } catch {
        /* nada */
      }
    }
  }, [])

  useEffect(() => {
    lista.current?.scrollTo({ top: lista.current.scrollHeight, behavior: 'smooth' })
  }, [mensagens, pensando])

  const irPara = useCallback(
    (acao: AcaoJarvis) => {
      aoFechar()
      navigate(acao.para, acao.estado ? { state: acao.estado } : undefined)
    },
    [aoFechar, navigate],
  )

  const perguntar = useCallback(
    async (pergunta: string, porVoz: boolean) => {
      const limpa = pergunta.trim()
      if (!limpa || pensando) return
      setTexto('')
      setAvisoVoz(null)
      setMensagens((m) => [...m, { id: proximoId.current++, de: 'voce', texto: limpa }])
      setPensando(true)
      let resposta: RespostaJarvis
      try {
        const comando = interpretarComando(limpa, true)
        const dados = await lerDadosJarvis(avisos.map((a) => ({ titulo: a.titulo, nivel: a.nivel, link: a.link })))
        resposta = responder(comando, dados)
      } catch {
        resposta = { texto: 'Não consegui ler os dados da loja agora. Confira a internet e tente de novo.' }
      }
      setPensando(false)
      setMensagens((m) => [...m, { id: proximoId.current++, de: 'jarvis', texto: resposta.texto, linhas: resposta.linhas, acoes: resposta.acoes }])
      if (porVoz && falar) falarEmVoz(resposta.falar ?? resposta.texto)
      if (resposta.ir) {
        const destino = resposta.ir
        window.setTimeout(() => irPara(destino), porVoz && falar ? 900 : 450)
      }
    },
    [avisos, falar, irPara, pensando],
  )

  function enviar(e: FormEvent) {
    e.preventDefault()
    void perguntar(texto, false)
  }

  function ouvir() {
    if (ouvindo) {
      reconhecedor.current?.stop()
      return
    }
    const r = criarReconhecedor()
    if (!r) {
      setAvisoVoz('Este navegador não tem reconhecimento de voz. Digite, ou use o microfone do teclado do celular.')
      return
    }
    try {
      window.speechSynthesis?.cancel()
    } catch {
      /* nada */
    }
    reconhecedor.current = r
    r.lang = 'pt-BR'
    r.interimResults = true
    r.continuous = false
    r.maxAlternatives = 1
    let final = ''
    r.onresult = (ev) => {
      let parcial = ''
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i]
        if (!res) continue
        if (res.isFinal) final += res[0].transcript
        else parcial += res[0].transcript
      }
      setTexto((final + parcial).trim())
    }
    r.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') setAvisoVoz('O microfone está bloqueado para este site. Libere nas permissões do navegador e toque de novo.')
      else if (ev.error === 'no-speech') setAvisoVoz('Não ouvi nada. Toque no microfone e fale de novo.')
      else if (ev.error === 'network') setAvisoVoz('O reconhecimento de voz precisa de internet. Confira a conexão.')
      else if (ev.error !== 'aborted') setAvisoVoz('Não consegui ouvir agora. Tente de novo ou digite.')
    }
    r.onend = () => {
      setOuvindo(false)
      if (final.trim()) void perguntar(final, true)
    }
    setAvisoVoz(null)
    setTexto('')
    setOuvindo(true)
    try {
      r.start()
    } catch {
      setOuvindo(false)
      setAvisoVoz('Não consegui ligar o microfone. Tente de novo.')
    }
  }

  function teclas(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape') {
      e.preventDefault()
      aoFechar()
    }
  }

  const vazio = mensagens.length === 0
  return (
    <div className="fixed inset-0 z-[60] flex justify-center bg-grafite/40 backdrop-blur-[2px] sm:items-start sm:p-6 sm:pt-[10vh]" onMouseDown={(e) => e.target === e.currentTarget && aoFechar()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="JARVIS, assistente da loja"
        data-jarvis
        onKeyDown={teclas}
        className="flex h-[100dvh] w-full flex-col bg-creme sm:h-[76vh] sm:max-w-xl sm:rounded-3xl sm:border sm:border-linha sm:shadow-2xl"
      >
        <div className="flex items-center gap-3 border-b border-linha px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:pt-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-grafite text-creme">
            <IconeJarvis />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold leading-tight text-grafite">JARVIS</p>
            <p className="truncate text-[12.5px] text-suave">Fale ou digite. Responde com os números da loja.</p>
          </div>
          {vozDisponivel && (
            <button
              type="button"
              onClick={() => {
                const v = !falar
                setFalar(v)
                guardarFalar(v)
                if (!v) window.speechSynthesis?.cancel()
              }}
              aria-pressed={falar}
              data-jarvis-falar={falar ? 'sim' : 'nao'}
              className="min-h-9 shrink-0 rounded-full border border-linha px-3 text-[12.5px] font-medium text-grafite hover:border-linha-forte"
              title="Quando você pergunta por voz, ele responde em voz alta"
            >
              {falar ? 'Voz ligada' : 'Voz desligada'}
            </button>
          )}
          <button type="button" onClick={aoFechar} className="min-h-9 shrink-0 rounded-full px-2 text-[14px] font-medium text-suave hover:text-grafite">
            Fechar
          </button>
        </div>

        <div ref={lista} className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4" data-jarvis-conversa aria-live="polite">
          {vazio && (
            <div className="space-y-3" data-jarvis-exemplos>
              <p className="text-[14px] text-grafite">
                Oi, Pedro. Pergunte do seu jeito. Eu respondo com os números do painel ou abro a tela certa.
              </p>
              <div className="flex flex-wrap gap-2">
                {EXEMPLOS_JARVIS.slice(0, 8).map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    onClick={() => void perguntar(ex, false)}
                    className="rounded-full border border-linha bg-papel px-3 py-1.5 text-left text-[13px] text-grafite hover:border-linha-forte"
                  >
                    {ex}
                  </button>
                ))}
              </div>
              <p className="text-[12.5px] leading-snug text-suave">
                Ele nunca apaga nem grava nada sozinho: para cadastrar ou vender, abre o formulário já preenchido e você confere e salva.
                {vozDisponivel ? ' A voz usa o reconhecimento do próprio navegador.' : ''}
              </p>
            </div>
          )}
          {mensagens.map((m) =>
            m.de === 'voce' ? (
              <div key={m.id} className="flex justify-end">
                <p className="max-w-[85%] rounded-2xl rounded-br-md bg-grafite px-3.5 py-2 text-[14px] text-creme" data-jarvis-pergunta>
                  {m.texto}
                </p>
              </div>
            ) : (
              <div key={m.id} className="max-w-[92%] rounded-2xl rounded-bl-md border border-linha bg-papel px-3.5 py-2.5" data-jarvis-resposta>
                <p className="text-[14.5px] font-medium leading-snug text-grafite" data-jarvis-texto>
                  {m.texto}
                </p>
                {m.linhas && m.linhas.length > 0 && (
                  <ul className="mt-1.5 space-y-1 text-[13px] leading-snug text-suave" data-jarvis-linhas>
                    {m.linhas.map((l, i) => (
                      <li key={i}>{l}</li>
                    ))}
                  </ul>
                )}
                {m.acoes && m.acoes.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {m.acoes.map((a, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => irPara(a)}
                        data-jarvis-acao={a.para}
                        className="max-w-full truncate rounded-full bg-grafite px-3 py-1.5 text-[13px] font-medium text-creme hover:opacity-90"
                      >
                        {a.rotulo}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ),
          )}
          {pensando && (
            <p className="text-[13px] text-suave" data-jarvis-pensando>
              Pensando…
            </p>
          )}
        </div>

        <form onSubmit={enviar} className="border-t border-linha px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
          {avisoVoz && (
            <p className="mb-2 px-1 text-[12.5px] text-loss" role="status" data-jarvis-aviso-voz>
              {avisoVoz}
            </p>
          )}
          <div className="flex items-center gap-2">
            {vozDisponivel && (
              <button
                type="button"
                onClick={ouvir}
                aria-label={ouvindo ? 'Parar de ouvir' : 'Falar com o JARVIS'}
                aria-pressed={ouvindo}
                data-jarvis-microfone={ouvindo ? 'ouvindo' : 'parado'}
                className={`grid h-11 w-11 shrink-0 place-items-center rounded-full transition-colors ${ouvindo ? 'animate-pulse bg-terracota text-white' : 'border border-linha-forte bg-papel text-grafite hover:bg-creme'}`}
              >
                <IconeMicrofone />
              </button>
            )}
            <input
              ref={campo}
              type="text"
              enterKeyHint="send"
              autoComplete="off"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder={ouvindo ? 'Ouvindo…' : 'Pergunte ou peça algo'}
              aria-label="Pergunta para o JARVIS"
              data-jarvis-campo
              className="min-h-11 min-w-0 flex-1 rounded-full border border-linha bg-papel px-4 text-[16px] text-grafite outline-none placeholder:text-suave/80 focus:border-linha-forte"
            />
            <button
              type="submit"
              disabled={!texto.trim() || pensando}
              data-jarvis-enviar
              className="min-h-11 shrink-0 rounded-full bg-grafite px-4 text-[14px] font-semibold text-creme disabled:opacity-40"
            >
              Enviar
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
