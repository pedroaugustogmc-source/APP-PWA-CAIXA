import { useEffect, useRef } from 'react'

/**
 * Sincronia ao vivo (pedido do Pedro, 23/12/2026): o que muda no painel aparece
 * nas outras telas e na loja sem precisar recarregar.
 *
 * Atualiza em silêncio a cada `intervaloMs`, ao voltar para o app (aba ou app do
 * celular de volta à frente) e quando a internet volta. Para não atrapalhar,
 * nunca atualiza com uma janela aberta ou com alguém digitando num campo.
 */
export function podeAtualizarAgora(): boolean {
  if (typeof document === 'undefined') return false
  if (document.visibilityState !== 'visible') return false
  if (document.querySelector('[role="dialog"], [aria-modal="true"]')) return false
  const ativo = document.activeElement as HTMLElement | null
  if (ativo && (ativo.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(ativo.tagName))) return false
  return true
}

/**
 * Aviso instantâneo (pedido do Pedro, 30/12/2026): toda gravação que dá certo em
 * qualquer parte da plataforma avisa as outras partes, nesta aba e nas outras
 * abertas, para buscarem os dados de novo na hora, sem esperar o relógio.
 */
export const EVENTO_DADOS_MUDARAM = 'phoneitz:dados-mudaram'
let canal: BroadcastChannel | null = null
function canalDados(): BroadcastChannel | null {
  if (canal || typeof BroadcastChannel === 'undefined') return canal
  try {
    canal = new BroadcastChannel('phoneitz-dados')
    canal.onmessage = () => window.dispatchEvent(new Event(EVENTO_DADOS_MUDARAM))
  } catch {
    canal = null
  }
  return canal
}
let avisoMarcado: number | null = null
export function avisarDadosMudaram() {
  if (typeof window === 'undefined') return
  if (avisoMarcado !== null) return
  avisoMarcado = window.setTimeout(() => {
    avisoMarcado = null
    window.dispatchEvent(new Event(EVENTO_DADOS_MUDARAM))
    try {
      canalDados()?.postMessage(Date.now())
    } catch {
      /* outra aba fechada: sem problema */
    }
  }, 150)
}
if (typeof window !== 'undefined') canalDados()

/** Gravações de fundo (registro de visita, diagnóstico, aviso do celular) não avisam ninguém. */
const TABELAS_DE_FUNDO = new Set(['diagnostico_eventos', 'vitrine_eventos', 'notificacoes_log', 'push_subscriptions'])
/** Funções que mudam dados de verdade. As de leitura (e a que só confere a loja ao entrar) ficam de fora. */
const FUNCOES_QUE_GRAVAM = new Set([
  'excluir_categoria',
  'phoneitz_aceitar_convite_loja',
  'phoneitz_cancelar_comprovante',
  'phoneitz_cancelar_venda',
  'phoneitz_concluir_venda',
  'phoneitz_criar_consignacao',
  'phoneitz_criar_convite_loja',
  'phoneitz_devolver_consignacao',
  'phoneitz_devolver_venda',
  'phoneitz_emitir_comprovante',
  'phoneitz_registrar_arquivo_comprovante',
  'phoneitz_resgatar_cashback',
  'vitrine_ligar',
])

/** Gravação no banco que deve avisar as outras partes. */
export function ehGravacao(url: string, metodo: string): boolean {
  const m = metodo.toUpperCase()
  const achou = /\/rest\/v1\/(rpc\/)?([a-z0-9_]+)/.exec(url)
  if (!achou) return false
  const nome = achou[2] ?? ''
  if (achou[1]) return m === 'POST' && FUNCOES_QUE_GRAVAM.has(nome)
  if (TABELAS_DE_FUNDO.has(nome)) return false
  return m === 'POST' || m === 'PATCH' || m === 'PUT' || m === 'DELETE'
}

export const INTERVALO_PAINEL = 30_000
export const INTERVALO_LOJA = 20_000
const MINIMO_ENTRE_ATUALIZACOES = 4_000

export function useAtualizacaoAutomatica(atualizar: () => unknown, intervaloMs: number, ligado = true) {
  const ref = useRef(atualizar)
  useEffect(() => {
    ref.current = atualizar
  })

  useEffect(() => {
    if (!ligado) return
    let ultima = Date.now()
    const tentar = () => {
      if (!podeAtualizarAgora()) return
      if (Date.now() - ultima < MINIMO_ENTRE_ATUALIZACOES) return
      ultima = Date.now()
      void ref.current()
    }
    const relogio = window.setInterval(tentar, intervaloMs)
    const aoVoltar = () => {
      if (document.visibilityState === 'visible') tentar()
    }
    document.addEventListener('visibilitychange', aoVoltar)
    window.addEventListener('focus', tentar)
    window.addEventListener('online', tentar)
    // Algo mudou em outra parte: busca na hora (e de novo logo depois, caso uma janela ainda esteja fechando).
    let novaTentativa: number | undefined
    const aoMudar = () => {
      const agora = () => {
        if (!podeAtualizarAgora()) return false
        ultima = Date.now()
        void ref.current()
        return true
      }
      if (!agora()) {
        window.clearTimeout(novaTentativa)
        novaTentativa = window.setTimeout(() => {
          if (!agora()) novaTentativa = window.setTimeout(agora, 2_000)
        }, 700)
      }
    }
    window.addEventListener(EVENTO_DADOS_MUDARAM, aoMudar)
    return () => {
      window.removeEventListener(EVENTO_DADOS_MUDARAM, aoMudar)
      window.clearTimeout(novaTentativa)
      window.clearInterval(relogio)
      document.removeEventListener('visibilitychange', aoVoltar)
      window.removeEventListener('focus', tentar)
      window.removeEventListener('online', tentar)
    }
  }, [intervaloMs, ligado])
}

/** Busca de novo só quando outra parte da plataforma gravou algo (sem relógio). */
export function useAoMudarDados(atualizar: () => unknown) {
  const ref = useRef(atualizar)
  useEffect(() => {
    ref.current = atualizar
  })
  useEffect(() => {
    let espera: number | undefined
    const aoMudar = () => {
      const agora = () => {
        if (!podeAtualizarAgora()) return false
        void ref.current()
        return true
      }
      if (!agora()) {
        window.clearTimeout(espera)
        espera = window.setTimeout(() => {
          if (!agora()) espera = window.setTimeout(agora, 2_000)
        }, 700)
      }
    }
    window.addEventListener(EVENTO_DADOS_MUDARAM, aoMudar)
    return () => {
      window.removeEventListener(EVENTO_DADOS_MUDARAM, aoMudar)
      window.clearTimeout(espera)
    }
  }, [])
}
