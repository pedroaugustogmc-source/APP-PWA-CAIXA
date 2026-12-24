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
    return () => {
      window.clearInterval(relogio)
      document.removeEventListener('visibilitychange', aoVoltar)
      window.removeEventListener('focus', tentar)
      window.removeEventListener('online', tentar)
    }
  }, [intervaloMs, ligado])
}
