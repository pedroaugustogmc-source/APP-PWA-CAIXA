import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import { normalizar } from '../lib/buscaUniversal'
import { souDonoDaLoja } from '../lib/donoDaLoja'
import { useAvisos } from '../hooks/useAvisos'
import { ABAS_JARVIS, interpretarComando, lerAnuncioDoPrint, type Comando } from '../lib/jarvisFala'
import { responder, type AcaoJarvis, type RespostaJarvis } from '../lib/jarvisRespostas'
import { lerDadosJarvis } from '../lib/jarvisDados'
import { perguntarIA } from '../lib/jarvisIA'
import { ajustarResposta, guardarMemoria, lerMemoria, novidadesUrgentes, perguntaExtra } from '../lib/jarvisExtras'
import { executarAcao } from '../lib/jarvisAcoes'
import { hojeNaLoja } from '../lib/avisosPlataforma'
import { MASCARA_VALOR, useValoresOcultos } from '../hooks/useValoresOcultos'
import { copiarTexto } from '../lib/copiar'

// JARVIS (pedido do Pedro, 25/12/2026): assistente do painel, só do dono. Você fala ou digita e ele
// responde com os números da loja ou abre a tela certa. Sem custo: a voz é a do próprio navegador
// (Chrome ou Safari) e a conta é feita aqui no aparelho, com os mesmos cálculos das telas.
// Ele nunca grava nada sozinho: lançar conta, marcar paga, retirada e preço mostram um cartão com o que
// vai mudar e só gravam depois do "Confirmar"; cadastrar e vender abrem o formulário já preenchido.

type EstadoConfirmar = 'pendente' | 'gravando' | 'feito' | 'cancelado' | 'erro'

interface Mensagem extends Partial<Omit<RespostaJarvis, 'texto'>> {
  id: number
  de: 'voce' | 'jarvis'
  texto: string
  comando?: Comando
  estadoConfirmar?: EstadoConfirmar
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

const CHAVE_VOZ = 'phoneitz.jarvis.vozNome'
const CHAVE_VELOCIDADE = 'phoneitz.jarvis.velocidade'
const CHAVE_CONVERSA = 'phoneitz.jarvis.conversa'
const CHAVE_RESUMO = 'phoneitz.jarvis.resumoDia'
const CHAVE_NOVIDADE = 'phoneitz.jarvis.novidadeDia'

function ler(chave: string): string | null {
  try {
    return localStorage.getItem(chave)
  } catch {
    return null
  }
}
function guardar(chave: string, valor: string | null) {
  try {
    if (valor === null) localStorage.removeItem(chave)
    else localStorage.setItem(chave, valor)
  } catch {
    /* sem armazenamento: vale só nesta visita */
  }
}

const RE_DINHEIRO = /-?R\$\s?-?\d[\d.]*(?:,\d{1,2})?/g
/** Com o olho fechado, nenhum valor em reais aparece nem é falado (pedido do Pedro). */
export function esconderValores(texto: string): string {
  return texto.replace(RE_DINHEIRO, MASCARA_VALOR)
}

function vozesPt(): SpeechSynthesisVoice[] {
  try {
    return window.speechSynthesis?.getVoices().filter((v) => v.lang?.toLowerCase().startsWith('pt')) ?? []
  } catch {
    return []
  }
}

// Voz do JARVIS (pedido do Pedro, 25/12/2026: "quero que o jarvis tenha uma voz para eu poder conversar com ele").
// Usa a voz do próprio aparelho (sem custo). Prefere uma voz masculina natural em português do Brasil.
const RE_VOZ_MASCULINA = /antonio|felipe|fabio|f[aá]bio|donato|julio|j[uú]lio|humberto|valerio|val[eé]rio|nicolau|daniel|thiago|ricardo|reed|eddy|rocko|luciano|male\b|masculin/i
const RE_VOZ_NATURAL = /natural|neural|premium|enhanced|aprimorad|online|siri/i

export function melhorVoz(lista: SpeechSynthesisVoice[], nome: string | null): SpeechSynthesisVoice | null {
  if (nome) {
    const escolhida = lista.find((v) => v.name === nome)
    if (escolhida) return escolhida
  }
  const br = lista.filter((v) => v.lang?.toLowerCase().replace('_', '-').startsWith('pt-br'))
  const base = br.length ? br : lista
  return (
    base.find((v) => RE_VOZ_MASCULINA.test(v.name) && RE_VOZ_NATURAL.test(v.name)) ??
    base.find((v) => RE_VOZ_NATURAL.test(v.name)) ??
    base.find((v) => RE_VOZ_MASCULINA.test(v.name)) ??
    base[0] ??
    null
  )
}

let vozDestravada = false
/** No iPhone a voz só sai se começar num toque: o toque no botão do JARVIS libera a voz para depois. */
export function destravarVoz() {
  try {
    if (vozDestravada || typeof window === 'undefined' || !('speechSynthesis' in window)) return
    const u = new SpeechSynthesisUtterance(' ')
    u.volume = 0
    window.speechSynthesis.speak(u)
    vozDestravada = true
  } catch {
    /* sem voz */
  }
}

/** Divide em frases curtas: alguns navegadores cortam a fala longa no meio. */
export function partesDaFala(texto: string, max = 180): string[] {
  const frases = texto.split(/(?<=[.!?:;])\s+/).map((f) => f.trim()).filter(Boolean)
  const partes: string[] = []
  let atual = ''
  for (const f of frases) {
    if (atual && (atual + ' ' + f).length > max) {
      partes.push(atual)
      atual = f
    } else atual = atual ? `${atual} ${f}` : f
  }
  if (atual) partes.push(atual)
  return partes.length ? partes : [texto]
}

function falarEmVoz(texto: string, ocultos: boolean, aoTerminar?: () => void) {
  let terminou = false
  const fim = () => {
    if (terminou) return
    terminou = true
    aoTerminar?.()
  }
  try {
    if (!('speechSynthesis' in window)) {
      fim()
      return
    }
    window.speechSynthesis.cancel()
    const limpo = (ocultos ? texto.replace(RE_DINHEIRO, 'valor escondido') : texto).replace(/R\$\s?/g, '').replace(/·/g, ',').replace(/→/g, 'para')
    const voz = melhorVoz(vozesPt(), ler(CHAVE_VOZ))
    const rate = Number(ler(CHAVE_VELOCIDADE) ?? '1.05') || 1.05
    const partes = partesDaFala(limpo)
    partes.forEach((parte, i) => {
      const u = new SpeechSynthesisUtterance(parte)
      u.lang = 'pt-BR'
      if (voz) u.voice = voz
      u.rate = rate
      u.pitch = 0.95
      if (i === partes.length - 1) {
        u.onend = fim
        u.onerror = fim
      }
      window.speechSynthesis.speak(u)
    })
    // Rede de segurança: tem navegador que não avisa quando termina de falar.
    window.setTimeout(fim, 2500 + (limpo.length * 85) / rate)
  } catch {
    fim()
  }
}

/** A conversa de hoje fica guardada no aparelho (memória do JARVIS); no dia seguinte começa limpa. */
function lerConversa(hoje: string): Mensagem[] {
  try {
    const bruto = ler(CHAVE_CONVERSA)
    if (!bruto) return []
    const c = JSON.parse(bruto) as { dia: string; itens: Mensagem[] }
    return c.dia === hoje && Array.isArray(c.itens) ? c.itens.map((m) => (m.estadoConfirmar === 'gravando' ? { ...m, estadoConfirmar: 'pendente' } : m)) : []
  } catch {
    return []
  }
}

function IconeJarvis({ className = 'h-[18px] w-[18px]' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M12 3c.7 5.6 3.4 8.3 9 9-5.6.7-8.3 3.4-9 9-.7-5.6-3.4-8.3-9-9 5.6-.7 8.3-3.4 9-9Z" />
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

/**
 * A bolinha do JARVIS (só o dono vê), no topo, ao lado da lupa. Sem número e sem "coisas para hoje"
 * em volta (pedido do Pedro, 25/12/2026, noite): os avisos ficam no sino. Abre com um toque ou com Ctrl+J / Cmd+J.
 */
export function BotaoJarvis() {
  const [dono, setDono] = useState(false)
  const [aberto, setAberto] = useState<null | { pergunta?: string; conversar?: boolean }>(null)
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
        setAberto({})
      }
    }
    window.addEventListener('keydown', atalho)
    return () => window.removeEventListener('keydown', atalho)
  }, [dono])
  // Atalho do ícone do app ("JARVIS") chega com ?jarvis=1 (ou ?jarvis=pergunta): abre já.
  const location = useLocation()
  const navigate = useNavigate()
  useEffect(() => {
    if (!dono) return
    const busca = new URLSearchParams(location.search)
    const pedido = busca.get('jarvis')
    if (pedido === null) return
    busca.delete('jarvis')
    const resto = busca.toString()
    navigate(`${location.pathname}${resto ? `?${resto}` : ''}`, { replace: true })
    setAberto(pedido && pedido !== '1' ? { pergunta: pedido.slice(0, 200) } : {})
  }, [dono, location.pathname, location.search, navigate])
  if (!dono) return null
  // No topo, ao lado da lupa, onde estava antes (pedido do Pedro, 25/12/2026).
  return (
    <>
      <button
        type="button"
        onClick={() => {
          destravarVoz()
          setAberto({})
        }}
        aria-label="JARVIS, assistente da loja"
        title="JARVIS (Ctrl+J)"
        data-botao-jarvis
        className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full bg-grafite text-creme transition-opacity hover:opacity-90"
      >
        <IconeJarvis />
      </button>
      {aberto && createPortal(<Jarvis aoFechar={() => setAberto(null)} perguntaInicial={aberto.pergunta} />, document.body)}
    </>
  )
}

export function Jarvis({ aoFechar, perguntaInicial }: { aoFechar: () => void; perguntaInicial?: string }) {
  const navigate = useNavigate()
  const { avisos, carregando: lendoAvisos } = useAvisos()
  const { ocultos } = useValoresOcultos()
  const hoje = hojeNaLoja()
  const [mensagens, setMensagens] = useState<Mensagem[]>(() => lerConversa(hoje))
  const [texto, setTexto] = useState('')
  const [pensando, setPensando] = useState<string | null>(null)
  const [ouvindo, setOuvindo] = useState(false)
  const [falar, setFalar] = useState(lerFalar)
  const [avisoVoz, setAvisoVoz] = useState<string | null>(null)
  const [aba, setAba] = useState(ABAS_JARVIS[0]!.id)
  const [ajustesVoz, setAjustesVoz] = useState(false)
  const [vozNome, setVozNome] = useState(() => ler(CHAVE_VOZ) ?? '')
  const [velocidade, setVelocidade] = useState(() => Number(ler(CHAVE_VELOCIDADE) ?? '1.05') || 1.05)
  const [vozes, setVozes] = useState<SpeechSynthesisVoice[]>(vozesPt)
  const [copiado, setCopiado] = useState<number | null>(null)
  // Modo conversa: ele ouve, responde em voz alta e volta a ouvir, até "tchau" ou um toque em Parar.
  const [conversa, setConversa] = useState<null | 'ouvindo' | 'pensando' | 'falando'>(null)
  const conversando = useRef(false)
  const silencios = useRef(0)
  const ouvirConversaRef = useRef<() => void>(() => {})
  const mensagensRef = useRef<Mensagem[]>([])
  const campo = useRef<HTMLInputElement>(null)
  const lista = useRef<HTMLDivElement>(null)
  const arquivo = useRef<HTMLInputElement>(null)
  const reconhecedor = useRef<Reconhecedor | null>(null)
  const proximoId = useRef(mensagens.reduce((n, m) => Math.max(n, m.id), 0) + 1)
  const vozDisponivel = temVoz()
  const sintese = typeof window !== 'undefined' && 'speechSynthesis' in window
  const ver = (t: string) => (ocultos ? esconderValores(t) : t)

  useEffect(() => {
    campo.current?.focus()
    const corpo = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const carregarVozes = () => setVozes(vozesPt())
    try {
      window.speechSynthesis?.addEventListener?.('voiceschanged', carregarVozes)
    } catch {
      /* nada */
    }
    return () => {
      document.body.style.overflow = corpo
      reconhecedor.current?.abort()
      try {
        window.speechSynthesis?.removeEventListener?.('voiceschanged', carregarVozes)
        window.speechSynthesis?.cancel()
      } catch {
        /* nada */
      }
    }
  }, [])

  useEffect(() => {
    mensagensRef.current = mensagens
    guardar(CHAVE_CONVERSA, JSON.stringify({ dia: hoje, itens: mensagens.slice(-40) }))
  }, [mensagens, hoje])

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

  const ultimoComando = useCallback(() => [...mensagens].reverse().find((m) => m.de === 'jarvis' && m.comando)?.comando ?? null, [mensagens])

  const responderComando = useCallback(
    async (pergunta: string, comandoPronto: Comando | null, porVoz: boolean) => {
      setTexto('')
      setAvisoVoz(null)
      setMensagens((m) => [...m, { id: proximoId.current++, de: 'voce', texto: pergunta }])
      setPensando('Pensando…')
      let resposta: RespostaJarvis
      let comando: Comando | undefined
      try {
        const dados = await lerDadosJarvis(avisos.map((a) => ({ titulo: a.titulo, nivel: a.nivel, link: a.link })))
        const mem = lerMemoria()
        const extra = comandoPronto ? null : perguntaExtra(pergunta, dados, mem)
        if (extra) {
          if (extra.memoria) guardarMemoria(extra.memoria)
          resposta = extra.resposta
        } else {
          comando = comandoPronto ?? interpretarComando(pergunta, true, ultimoComando())
          resposta = ajustarResposta(comando.tipo, responder(comando, dados), dados, mem, pergunta)
        }
        // Pergunta livre que os comandos não cobrem: pergunta à IA com os dados da loja (se a função estiver ligada).
        if (comando?.tipo === 'nao_entendi') {
          setPensando('Pensando na sua pergunta…')
          const conversa = mensagens.slice(-8).map((m) => ({ de: m.de, texto: m.texto }))
          const ia = await perguntarIA(pergunta, dados, conversa)
          if (ia) resposta = { texto: ia }
        }
      } catch {
        resposta = { texto: 'Não consegui ler os dados da loja agora. Confira a internet e tente de novo.' }
      }
      setPensando(null)
      setMensagens((m) => [...m, { id: proximoId.current++, de: 'jarvis', comando, estadoConfirmar: resposta.confirmar ? 'pendente' : undefined, ...resposta }])
      if (resposta.ir) {
        const destino = resposta.ir
        conversando.current = false
        setConversa(null)
        if (porVoz && falar) falarEmVoz(resposta.falar ?? resposta.texto, ocultos)
        window.setTimeout(() => irPara(destino), porVoz && falar ? 900 : 450)
        return
      }
      if (conversando.current) {
        // Na conversa ele sempre responde em voz alta e volta a ouvir quando termina de falar.
        setConversa('falando')
        const fala = resposta.confirmar ? `${resposta.falar ?? resposta.texto} Diga confirmar para gravar, ou cancelar.` : resposta.falar ?? resposta.texto
        falarEmVoz(fala, ocultos, () => ouvirConversaRef.current())
      } else if (porVoz && falar) falarEmVoz(resposta.falar ?? resposta.texto, ocultos)
    },
    [avisos, falar, irPara, mensagens, ocultos, ultimoComando],
  )

  const perguntar = useCallback(
    async (pergunta: string, porVoz: boolean) => {
      const limpa = pergunta.trim()
      if (!limpa || pensando) return
      await responderComando(limpa, null, porVoz)
    },
    [pensando, responderComando],
  )

  // Abre já respondendo o resumo do dia na primeira vez de cada dia.
  const jaPerguntou = useRef(false)
  useEffect(() => {
    if (jaPerguntou.current) return
    jaPerguntou.current = true
    if (perguntaInicial) {
      guardar(CHAVE_RESUMO, hoje)
      void perguntar(perguntaInicial, false)
    } else if (ler(CHAVE_RESUMO) !== hoje) {
      guardar(CHAVE_RESUMO, hoje)
      void perguntar('Resumo do dia', false)
    }
  }, [perguntaInicial, perguntar, hoje])

  // Ao abrir, só fala do que é novo e urgente desde a última vez (sem contar quantos).
  const jaViu = useRef(false)
  useEffect(() => {
    if (jaViu.current || lendoAvisos) return
    jaViu.current = true
    const urgentes = avisos.filter((a) => a.nivel === 'urgente').map((a) => a.titulo)
    const mem = lerMemoria()
    const novos = novidadesUrgentes(urgentes, mem)
    // No primeiro acesso do dia o resumo já traz tudo; aqui só nas próximas vezes.
    if (mem.vistos.length && novos.length && ler(CHAVE_NOVIDADE) === hoje && !perguntaInicial) {
      setMensagens((m) => [...m, { id: proximoId.current++, de: 'jarvis', texto: 'Desde a última vez apareceu:', linhas: novos.slice(0, 3) }])
    }
    guardar(CHAVE_NOVIDADE, hoje)
    guardarMemoria({ ...mem, vistos: urgentes })
  }, [avisos, lendoAvisos, hoje, perguntaInicial])

  function enviar(e: FormEvent) {
    e.preventDefault()
    void perguntar(texto, false)
  }

  async function confirmar(m: Mensagem) {
    if (!m.confirmar || m.estadoConfirmar !== 'pendente') return
    setMensagens((lista) => lista.map((x) => (x.id === m.id ? { ...x, estadoConfirmar: 'gravando' } : x)))
    const r = await executarAcao(m.confirmar.acao)
    setMensagens((lista) => [
      ...lista.map((x) => (x.id === m.id ? { ...x, estadoConfirmar: (r.ok ? 'feito' : 'erro') as EstadoConfirmar } : x)),
      { id: proximoId.current++, de: 'jarvis', texto: r.texto },
    ])
    if (conversando.current) {
      setConversa('falando')
      falarEmVoz(r.texto, ocultos, () => ouvirConversaRef.current())
    } else if (falar) falarEmVoz(r.texto, ocultos)
  }

  function cancelar(m: Mensagem) {
    setMensagens((lista) => [...lista.map((x) => (x.id === m.id ? { ...x, estadoConfirmar: 'cancelado' as EstadoConfirmar } : x)), { id: proximoId.current++, de: 'jarvis', texto: 'Cancelado. Nada foi gravado.' }])
    if (conversando.current) {
      setConversa('falando')
      falarEmVoz('Cancelado. Nada foi gravado.', ocultos, () => ouvirConversaRef.current())
    }
  }

  function pararConversa(despedida?: string) {
    conversando.current = false
    setConversa(null)
    try {
      reconhecedor.current?.abort()
    } catch {
      /* nada */
    }
    setOuvindo(false)
    if (despedida) falarEmVoz(despedida, ocultos)
    else
      try {
        window.speechSynthesis?.cancel()
      } catch {
        /* nada */
      }
  }

  function iniciarConversa() {
    if (conversando.current) {
      pararConversa()
      return
    }
    if (!vozDisponivel) {
      setAvisoVoz('Este navegador não ouve voz. Use o Safari ou o Chrome atualizados.')
      return
    }
    destravarVoz()
    try {
      reconhecedor.current?.abort()
    } catch {
      /* nada */
    }
    conversando.current = true
    silencios.current = 0
    setAvisoVoz(null)
    setConversa('falando')
    falarEmVoz('Pode falar, Pedro.', ocultos, () => ouvirConversaRef.current())
  }

  /** Uma rodada da conversa: ouve uma frase e responde (ou confirma, cancela, encerra). */
  function ouvirConversa() {
    if (!conversando.current) return
    const r = criarReconhecedor()
    if (!r) {
      pararConversa()
      setAvisoVoz('Este navegador não ouve voz. Use o Safari ou o Chrome atualizados.')
      return
    }
    reconhecedor.current = r
    r.lang = 'pt-BR'
    r.interimResults = true
    r.continuous = false
    r.maxAlternatives = 1
    let final = ''
    let bloqueado = false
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
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        bloqueado = true
        setAvisoVoz('O microfone está bloqueado para este site. Libere nas permissões do navegador e toque em Conversar de novo.')
      } else if (ev.error === 'network') {
        bloqueado = true
        setAvisoVoz('A conversa por voz precisa de internet. Confira a conexão.')
      }
    }
    r.onend = () => {
      setOuvindo(false)
      if (!conversando.current) return
      if (bloqueado) {
        pararConversa()
        return
      }
      const dito = final.trim()
      if (!dito) {
        silencios.current += 1
        if (silencios.current >= 2) {
          pararConversa()
          setAvisoVoz('Parei a conversa porque não ouvi nada. Toque em Conversar para continuar.')
          return
        }
        window.setTimeout(() => ouvirConversaRef.current(), 250)
        return
      }
      silencios.current = 0
      const t = normalizar(dito)
      if (/^(tchau|ate mais|ate logo|ate depois|obrigad\w*|valeu|pode parar|parar|para de ouvir|encerra\w*|fim|so isso|era isso|chega)\b/.test(t)) {
        setTexto('')
        pararConversa('Até mais, Pedro.')
        return
      }
      const pendente = [...mensagensRef.current].reverse().find((m) => m.estadoConfirmar === 'pendente')
      if (pendente && /^(confirm\w*|pode (gravar|lancar|salvar|confirmar|mudar|fazer)|sim\b|grava|salva|isso mesmo|pode sim)/.test(t)) {
        setTexto('')
        setConversa('pensando')
        void confirmar(pendente)
        return
      }
      if (pendente && /^(cancel\w*|nao grava|nao|deixa|esquece)\b/.test(t)) {
        setTexto('')
        cancelar(pendente)
        return
      }
      setConversa('pensando')
      void responderComando(dito, null, true)
    }
    setTexto('')
    setOuvindo(true)
    setConversa('ouvindo')
    try {
      r.start()
    } catch {
      setOuvindo(false)
      pararConversa()
      setAvisoVoz('Não consegui ligar o microfone. Toque em Conversar de novo.')
    }
  }
  ouvirConversaRef.current = ouvirConversa

  async function copiar(m: Mensagem, conteudo: string) {
    if (await copiarTexto(conteudo)) {
      setCopiado(m.id)
      window.setTimeout(() => setCopiado((c) => (c === m.id ? null : c)), 2000)
    } else setAvisoVoz('Não consegui copiar. Segure no texto para copiar.')
  }

  async function lerPrint(arquivos: FileList | null) {
    const f = arquivos?.[0]
    if (!f || pensando) return
    setPensando('Lendo o print…')
    try {
      const [{ prepararPrintParaLeitura }, { lerTextoLivre }] = await Promise.all([import('../lib/fotosVitrine'), import('../lib/leitorTexto')])
      const tela = await prepararPrintParaLeitura(f)
      const lido = await lerTextoLivre(tela)
      const cmd = lerAnuncioDoPrint(lido)
      setPensando(null)
      if (!cmd) {
        setMensagens((m) => [...m, { id: proximoId.current++, de: 'voce', texto: 'Print de anúncio' }, { id: proximoId.current++, de: 'jarvis', texto: 'Não achei o modelo do iPhone nesse print. Mande o print do anúncio inteiro, com o título e o preço.' }])
        return
      }
      const resumo = [cmd.modelo.nome, cmd.capacidadeGb ? `${cmd.capacidadeGb} GB` : null, cmd.preco ? `R$ ${cmd.preco.toLocaleString('pt-BR')}` : null, cmd.bateria ? `bateria ${cmd.bateria}%` : null].filter(Boolean).join(', ')
      await responderComando(`Print de anúncio: ${resumo}`, cmd, false)
    } catch (e) {
      setPensando(null)
      setAvisoVoz(e instanceof Error && e.message ? e.message : 'Não deu para ler o print. Tente de novo.')
    } finally {
      if (arquivo.current) arquivo.current.value = ''
    }
  }

  function ouvir() {
    if (conversando.current) {
      pararConversa()
      return
    }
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
      if (ajustesVoz) setAjustesVoz(false)
      else aoFechar()
    }
  }

  // Esc fecha mesmo quando o foco saiu da janela (ex.: o botão tocado sumiu ao fim da conversa por voz).
  const escRef = useRef<() => void>(() => {})
  escRef.current = () => (ajustesVoz ? setAjustesVoz(false) : aoFechar())
  useEffect(() => {
    const fora = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      e.preventDefault()
      escRef.current()
    }
    window.addEventListener('keydown', fora)
    return () => window.removeEventListener('keydown', fora)
  }, [])

  // Quando a conversa por voz termina, o foco volta para o campo (o botão que estava focado deixa de existir).
  const conversaAntes = useRef(conversa)
  useEffect(() => {
    const terminou = conversaAntes.current !== null && conversa === null
    conversaAntes.current = conversa
    if (!terminou) return
    const ativo = document.activeElement
    const janela = document.querySelector('[data-jarvis]')
    if (!ativo || ativo === document.body || !janela?.contains(ativo)) campo.current?.focus({ preventScroll: true })
  }, [conversa])

  function novaConversa() {
    setMensagens([])
    guardar(CHAVE_CONVERSA, null)
    campo.current?.focus()
  }

  const vozAuto = melhorVoz(vozes, null)
  const rotuloVozAutomatica = vozAuto ? `Automática (${vozAuto.name})` : 'Automática'
  const ultimaResposta = [...mensagens].reverse().find((m) => m.de === 'jarvis')?.id
  const textoParaCopiar = (m: Mensagem) => [m.urgentes?.map((u) => `Urgente: ${u}`).join('\n'), m.texto, m.cartoes?.map((c) => `${c.rotulo}: ${c.valor}${c.detalhe ? ` (${c.detalhe})` : ''}`).join('\n'), m.linhas?.join('\n'), m.passos?.map((p, i) => `${i + 1}. ${p.titulo} (${p.porque})`).join('\n'), m.contexto?.join('\n')].filter(Boolean).join('\n')

  const vazio = mensagens.length === 0
  const abaAtual = ABAS_JARVIS.find((a) => a.id === aba) ?? ABAS_JARVIS[0]!
  return (
    <div className="fixed inset-0 z-[60] flex justify-center bg-grafite/40 backdrop-blur-[2px] sm:items-start sm:p-6 sm:pt-[8vh]" onMouseDown={(e) => e.target === e.currentTarget && aoFechar()}>
      <div
        role="dialog"
        data-jarvis-janela
        aria-modal="true"
        aria-label="JARVIS, assistente da loja"
        data-jarvis
        onKeyDown={teclas}
        className="flex h-[100dvh] w-full flex-col bg-creme sm:h-[82vh] sm:max-w-xl sm:rounded-3xl sm:border sm:border-linha sm:shadow-2xl"
      >
        <div className="flex items-center gap-2.5 border-b border-linha px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:pt-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-creme" style={{ background: 'radial-gradient(circle at 32% 26%, #5a5b55 0%, #2c2d2b 58%, #1d1e1c 100%)', boxShadow: '0 0 0 2px #fffefb, 0 0 0 3.5px #ad5c30' }}>
            <IconeJarvis />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold leading-tight text-grafite">JARVIS</p>
            <p className="truncate text-[12.5px] text-suave">{ocultos ? 'Valores escondidos' : 'Fale ou digite'}</p>
          </div>
          {!vazio && (
            <button type="button" onClick={novaConversa} data-jarvis-nova className="min-h-9 shrink-0 rounded-full px-2 text-[12.5px] font-medium text-suave hover:text-grafite">
              Nova conversa
            </button>
          )}
          {sintese && (
            <button type="button" onClick={() => setAjustesVoz((v) => !v)} aria-expanded={ajustesVoz} data-jarvis-ajustes-voz className="min-h-9 shrink-0 rounded-full border border-linha px-3 text-[12.5px] font-medium text-grafite hover:border-linha-forte">
              Voz
            </button>
          )}
          <button type="button" onClick={aoFechar} className="min-h-9 shrink-0 rounded-full px-2 text-[14px] font-medium text-suave hover:text-grafite">
            Fechar
          </button>
        </div>

        {ajustesVoz && (
          <div className="space-y-3 border-b border-linha bg-papel px-4 py-3" data-jarvis-painel-voz>
            <label className="flex items-center justify-between gap-3 text-[13.5px] text-grafite">
              <span>Responder em voz alta quando eu falar</span>
              <input
                type="checkbox"
                checked={falar}
                onChange={(e) => {
                  setFalar(e.target.checked)
                  guardarFalar(e.target.checked)
                  if (!e.target.checked) window.speechSynthesis?.cancel()
                }}
                data-jarvis-falar={falar ? 'sim' : 'nao'}
                className="h-5 w-5 accent-grafite"
              />
            </label>
            <label className="block text-[13.5px] text-grafite">
              <span className="mb-1 block">Voz</span>
              <select
                value={vozNome}
                onChange={(e) => {
                  setVozNome(e.target.value)
                  guardar(CHAVE_VOZ, e.target.value || null)
                }}
                data-jarvis-voz
                className="min-h-11 w-full rounded-xl border border-linha-forte bg-papel px-3 text-[15px]"
              >
                <option value="">{rotuloVozAutomatica}</option>
                {vozes.map((v) => (
                  <option key={v.name} value={v.name}>
                    {v.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-[13.5px] text-grafite">
              <span className="mb-1 flex justify-between">
                <span>Velocidade</span>
                <span className="tabular-nums text-suave">{velocidade.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 2 })}×</span>
              </span>
              <input
                type="range"
                min={0.7}
                max={1.6}
                step={0.05}
                value={velocidade}
                onChange={(e) => {
                  setVelocidade(Number(e.target.value))
                  guardar(CHAVE_VELOCIDADE, e.target.value)
                }}
                data-jarvis-velocidade
                className="w-full accent-terracota"
              />
            </label>
            <button type="button" onClick={() => falarEmVoz('Oi, Pedro. É assim que eu falo.', ocultos)} className="min-h-10 rounded-full border border-linha-forte px-4 text-[13.5px] font-medium text-grafite">
              Ouvir como fica
            </button>
          </div>
        )}

        <div ref={lista} className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4" data-jarvis-conversa aria-live="polite">
          {vazio && !pensando && (
            <div className="space-y-3" data-jarvis-exemplos>
              <p className="text-[14px] text-grafite">Oi, Pedro. Pergunte do seu jeito. Eu respondo com os números do painel, faço as contas de compra e investimento, escrevo mensagens e lanço contas quando você confirmar.</p>
              <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Assuntos">
                {ABAS_JARVIS.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    role="tab"
                    aria-selected={aba === a.id}
                    onClick={() => setAba(a.id)}
                    data-jarvis-aba={a.id}
                    className={`min-h-9 shrink-0 rounded-full px-3.5 text-[13px] font-medium ${aba === a.id ? 'bg-grafite text-creme' : 'border border-linha bg-papel text-grafite'}`}
                  >
                    {a.titulo}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-2" role="tabpanel">
                {abaAtual.exemplos.map((ex) => (
                  <button key={ex} type="button" onClick={() => void perguntar(ex, false)} className="rounded-full border border-linha bg-papel px-3 py-1.5 text-left text-[13px] text-grafite hover:border-linha-forte">
                    {ex}
                  </button>
                ))}
              </div>
              <p className="text-[12.5px] leading-snug text-suave">
                Nada é gravado sem você tocar em Confirmar. A conversa de hoje fica guardada neste aparelho.{vozDisponivel ? ' A voz usa o reconhecimento do próprio navegador.' : ''}
              </p>
            </div>
          )}
          {mensagens.map((m) =>
            m.de === 'voce' ? (
              <div key={m.id} className="flex justify-end">
                <p className="max-w-[85%] rounded-2xl rounded-br-md bg-grafite px-3.5 py-2 text-[14px] text-creme" data-jarvis-pergunta>
                  {ver(m.texto)}
                </p>
              </div>
            ) : (
              <div key={m.id} className="max-w-[94%] rounded-2xl rounded-bl-md border border-linha bg-papel px-3.5 py-2.5" data-jarvis-resposta>
                {m.urgentes && m.urgentes.length > 0 && (
                  <ul className="mb-2 space-y-1 rounded-xl bg-loss/10 px-3 py-2" data-jarvis-urgentes>
                    {m.urgentes.map((u, i) => (
                      <li key={i} className="flex gap-2 text-[13.5px] font-medium text-loss">
                        <span aria-hidden="true">●</span>
                        <span>{ver(u)}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="text-[14.5px] font-medium leading-snug text-grafite" data-jarvis-texto>
                  {ver(m.texto)}
                </p>
                {m.cartoes && m.cartoes.length > 0 && (
                  <div className={`mt-2 grid gap-2 ${m.cartoes.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`} data-jarvis-cartoes>
                    {m.cartoes.map((c, i) => (
                      <div key={i} className="min-w-0 rounded-xl border border-linha bg-creme px-3 py-2" data-jarvis-cartao={c.rotulo}>
                        <p className="truncate text-[11.5px] text-suave">{c.rotulo}</p>
                        <p className={`truncate text-[18px] font-semibold leading-tight tabular-nums ${ocultos || !c.tom || c.tom === 'neutro' ? 'text-grafite' : c.tom === 'bom' ? 'text-profit' : c.tom === 'ruim' ? 'text-loss' : 'text-stale'}`}>{ver(c.valor)}</p>
                        {c.detalhe && <p className="truncate text-[11.5px] text-suave">{ver(c.detalhe)}</p>}
                      </div>
                    ))}
                  </div>
                )}
                {m.grafico && m.grafico.barras.length > 0 && <MiniGrafico grafico={m.grafico} ocultos={ocultos} />}
                {m.linhas && m.linhas.length > 0 && (
                  <ul className="mt-1.5 space-y-1 text-[13px] leading-snug text-suave" data-jarvis-linhas>
                    {m.linhas.map((l, i) => (
                      <li key={i}>{ver(l)}</li>
                    ))}
                  </ul>
                )}
                {m.passos && m.passos.length > 0 && (
                  <div className="mt-2.5" data-jarvis-passos>
                    <p className="mb-1.5 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-terracota">O que fazer agora</p>
                    <ol className="space-y-2">
                      {m.passos.map((pa, i) => (
                        <li key={pa.id} className="flex gap-2.5 rounded-xl border border-linha bg-creme px-3 py-2.5" data-jarvis-passo={pa.id}>
                          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-grafite text-[12px] font-semibold text-creme">{i + 1}</span>
                          <div className="min-w-0 flex-1">
                            <p className="text-[14px] font-semibold leading-snug text-grafite">{ver(pa.titulo)}</p>
                            <p className="mt-0.5 text-[12.5px] leading-snug text-suave">{ver(pa.porque)}</p>
                            {(pa.acao || pa.pergunta) && (
                              <button
                                type="button"
                                onClick={() => (pa.acao ? irPara(pa.acao) : void perguntar(pa.pergunta!, false))}
                                data-jarvis-passo-botao={pa.acao?.para ?? pa.pergunta}
                                className="mt-1.5 min-h-9 rounded-full bg-grafite px-3.5 text-[12.5px] font-medium text-creme hover:opacity-90"
                              >
                                {pa.acao ? pa.acao.rotulo : 'Fazer agora'}
                              </button>
                            )}
                          </div>
                        </li>
                      ))}
                    </ol>
                    {!!m.depois && <p className="mt-1.5 text-[12px] text-suave">Deixei {m.depois === 1 ? '1 coisa' : `${m.depois} coisas`} para depois, para não passar de 3 por dia.</p>}
                  </div>
                )}
                {m.contexto && m.contexto.length > 0 && (
                  <div className="mt-2.5 rounded-xl bg-vitrine px-3 py-2" data-jarvis-contexto>
                    <p className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-suave">Mercado e época</p>
                    <ul className="mt-1 space-y-1 text-[12.5px] leading-snug text-grafite">
                      {m.contexto.map((c, i) => (
                        <li key={i}>{ver(c)}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {m.mensagem && (
                  <div className="mt-2 rounded-xl border border-linha bg-creme px-3 py-2.5" data-jarvis-mensagem>
                    <p className="whitespace-pre-wrap text-[14px] leading-relaxed text-grafite">{m.mensagem.texto}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button type="button" onClick={() => void copiar(m, m.mensagem!.texto)} data-jarvis-copiar-mensagem className="min-h-9 rounded-full bg-grafite px-3.5 text-[13px] font-medium text-creme">
                        {copiado === m.id ? 'Copiada' : 'Copiar mensagem'}
                      </button>
                      {m.mensagem.whatsapp && (
                      <a href={m.mensagem.whatsapp} target="_blank" rel="noopener noreferrer" data-jarvis-whatsapp className="inline-flex min-h-9 items-center rounded-full border border-linha-forte px-3.5 text-[13px] font-medium text-grafite">
                        Abrir no WhatsApp
                      </a>
                      )}
                    </div>
                  </div>
                )}
                {m.confirmar && (
                  <div className="mt-2 rounded-xl border border-grafite/25 bg-creme px-3 py-2.5" data-jarvis-confirmar={m.estadoConfirmar}>
                    <p className="text-[13px] font-semibold text-grafite">{m.confirmar.titulo}</p>
                    <dl className="mt-1.5 space-y-1">
                      {m.confirmar.campos.map(([k, v]) => (
                        <div key={k} className="flex justify-between gap-3 text-[13.5px]">
                          <dt className="text-suave">{k}</dt>
                          <dd className="text-right font-medium tabular-nums text-grafite">{ver(v)}</dd>
                        </div>
                      ))}
                    </dl>
                    {m.estadoConfirmar === 'pendente' || m.estadoConfirmar === 'gravando' ? (
                      <div className="mt-2.5 flex gap-2">
                        <button type="button" disabled={m.estadoConfirmar === 'gravando'} onClick={() => void confirmar(m)} data-jarvis-botao-confirmar className="min-h-10 flex-1 rounded-full bg-grafite px-4 text-[13.5px] font-semibold text-creme disabled:opacity-50">
                          {m.estadoConfirmar === 'gravando' ? 'Gravando…' : m.confirmar.botao}
                        </button>
                        <button type="button" disabled={m.estadoConfirmar === 'gravando'} onClick={() => cancelar(m)} data-jarvis-botao-cancelar className="min-h-10 rounded-full border border-linha-forte px-4 text-[13.5px] font-medium text-grafite">
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <p className={`mt-2 text-[12.5px] font-medium ${m.estadoConfirmar === 'feito' ? 'text-profit' : m.estadoConfirmar === 'erro' ? 'text-loss' : 'text-suave'}`}>
                        {m.estadoConfirmar === 'feito' ? 'Gravado.' : m.estadoConfirmar === 'erro' ? 'Não foi gravado.' : 'Cancelado.'}
                      </p>
                    )}
                  </div>
                )}
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  {m.acoes?.map((a, i) => (
                    <button key={i} type="button" onClick={() => irPara(a)} data-jarvis-acao={a.para} className="max-w-full truncate rounded-full bg-grafite px-3 py-1.5 text-[13px] font-medium text-creme hover:opacity-90">
                      {a.rotulo}
                    </button>
                  ))}
                  {!m.mensagem && (
                    <button type="button" onClick={() => void copiar(m, ver(textoParaCopiar(m)))} data-jarvis-copiar className="rounded-full px-2 py-1.5 text-[12.5px] font-medium text-suave hover:text-grafite">
                      {copiado === m.id ? 'Copiado' : 'Copiar'}
                    </button>
                  )}
                </div>
                {m.proximos && m.proximos.length > 0 && m.id === ultimaResposta && !pensando && (
                  <div className="mt-2.5 border-t border-linha pt-2" data-jarvis-proximos>
                    <p className="mb-1.5 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-suave">Próximo passo</p>
                    <div className="flex flex-wrap gap-1.5">
                      {m.proximos.map((q) => (
                        <button key={q} type="button" onClick={() => void perguntar(q, false)} data-jarvis-proximo={q} className="min-h-9 rounded-full border border-linha-forte bg-papel px-3 text-[12.5px] font-medium text-grafite hover:border-grafite">
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ),
          )}
          {pensando && (
            <p className="text-[13px] text-suave" data-jarvis-pensando>
              {pensando}
            </p>
          )}
        </div>

        <form onSubmit={enviar} className="border-t border-linha px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
          {conversa && (
            <div className="mb-2 flex items-center justify-between gap-3 rounded-2xl bg-grafite px-3.5 py-2.5 text-creme" role="status" data-jarvis-modo-conversa={conversa}>
              <span className="flex min-w-0 items-center gap-2 text-[13.5px] font-medium">
                <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${conversa === 'ouvindo' ? 'animate-pulse bg-terracota' : conversa === 'falando' ? 'bg-profit' : 'bg-creme/60'}`} aria-hidden="true" />
                <span className="truncate">{conversa === 'ouvindo' ? (texto ? texto : 'Ouvindo… pode falar') : conversa === 'falando' ? 'JARVIS falando' : 'Pensando…'}</span>
              </span>
              <button type="button" onClick={() => pararConversa()} data-jarvis-parar-conversa className="min-h-9 shrink-0 rounded-full bg-creme px-3.5 text-[12.5px] font-semibold text-grafite">
                Parar
              </button>
            </div>
          )}
          {vozDisponivel && !conversa && (
            <button
              type="button"
              onClick={iniciarConversa}
              data-jarvis-conversar
              className="mb-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-linha-forte bg-papel text-[14px] font-semibold text-grafite hover:border-grafite"
            >
              <IconeMicrofone className="h-[18px] w-[18px]" />
              Conversar por voz
            </button>
          )}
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
            <button type="button" onClick={() => arquivo.current?.click()} aria-label="Mandar print de anúncio para eu dizer se compra" title="Print de anúncio: eu digo se compra" data-jarvis-print className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-linha-forte bg-papel text-grafite hover:bg-creme">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="3" y="5" width="18" height="14" rx="2.5" />
                <circle cx="9" cy="10" r="1.6" />
                <path d="m21 16-5-5-8 8" />
              </svg>
            </button>
            <input ref={arquivo} type="file" accept="image/*" className="hidden" onChange={(e) => void lerPrint(e.target.files)} data-jarvis-arquivo />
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
            <button type="submit" disabled={!texto.trim() || !!pensando} data-jarvis-enviar className="min-h-11 shrink-0 rounded-full bg-grafite px-4 text-[14px] font-semibold text-creme disabled:opacity-40">
              Enviar
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function MiniGrafico({ grafico, ocultos }: { grafico: NonNullable<RespostaJarvis['grafico']>; ocultos: boolean }) {
  const max = Math.max(1, ...grafico.barras.map((b) => Math.abs(b.valor)))
  const rotuloValor = (v: number) =>
    grafico.dinheiro ? (ocultos ? '' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })) : `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}${grafico.sufixo ?? ''}`
  return (
    <figure className="mt-2 rounded-xl border border-linha bg-creme px-3 py-2.5" data-jarvis-grafico>
      <figcaption className="mb-2 text-[11.5px] text-suave">{grafico.titulo}</figcaption>
      <div className="flex h-24 items-end gap-1.5">
        {grafico.barras.map((b, i) => (
          <div key={i} className="flex min-w-0 flex-1 flex-col items-center gap-1" data-jarvis-barra={b.rotulo}>
            <span className="max-w-full truncate text-[10px] tabular-nums text-suave">{rotuloValor(b.valor)}</span>
            <div className="flex h-16 w-full items-end">
              <div className={`w-full rounded-t-md ${b.valor < 0 ? 'bg-loss/70' : b.destaque ? 'bg-terracota' : 'bg-grafite/75'}`} style={{ height: `${Math.max(3, (Math.abs(b.valor) / max) * 100)}%` }} />
            </div>
            <span className="max-w-full truncate text-[10px] text-suave">{b.rotulo}</span>
          </div>
        ))}
      </div>
    </figure>
  )
}
