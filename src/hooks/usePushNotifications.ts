import { useCallback, useEffect, useState } from 'react'
import {
  ativarNotificacoes,
  desativarNotificacoes,
  detectarSuportePush,
  enviarNotificacaoTeste,
  notificacaoBloqueada,
  obterInscricaoAtual,
  type SuportePush,
} from '../lib/push'

export function usePushNotifications() {
  const [suporte, setSuporte] = useState<SuportePush>('nao_suportado')
  const [ativo, setAtivo] = useState(false)
  const [carregando, setCarregando] = useState(true)
  const [processando, setProcessando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [negada, setNegada] = useState(false)

  const refetch = useCallback(async () => {
    setCarregando(true)
    const suporteAtual = detectarSuportePush()
    setSuporte(suporteAtual)
    setNegada(suporteAtual === 'suportado' && notificacaoBloqueada())
    if (suporteAtual === 'suportado') {
      try {
        const inscricao = await obterInscricaoAtual()
        setAtivo(!!inscricao)
      } catch {
        setAtivo(false)
      }
    }
    setCarregando(false)
  }, [])

  useEffect(() => {
    refetch()
  }, [refetch])

  // Quem foi liberar nas configurações e voltou para o app: confere de novo sozinho.
  useEffect(() => {
    const aoVoltar = () => {
      if (document.visibilityState === 'visible') void refetch()
    }
    document.addEventListener('visibilitychange', aoVoltar)
    window.addEventListener('focus', aoVoltar)
    return () => {
      document.removeEventListener('visibilitychange', aoVoltar)
      window.removeEventListener('focus', aoVoltar)
    }
  }, [refetch])

  const ativar = useCallback(async () => {
    setProcessando(true)
    setErro(null)
    const { error, negada: bloqueou } = await ativarNotificacoes()
    if (bloqueou) {
      setNegada(true)
    } else if (error) {
      setErro(error)
    } else {
      setNegada(false)
      setAtivo(true)
    }
    setProcessando(false)
  }, [])

  /** Depois de liberar nas configurações: se o bloqueio saiu, já liga. */
  const tentarDeNovo = useCallback(async () => {
    setErro(null)
    if (notificacaoBloqueada()) {
      setNegada(true)
      setErro('Ainda está bloqueado neste aparelho. Siga os passos acima e tente de novo.')
      return
    }
    setNegada(false)
    await ativar()
  }, [ativar])

  const desativar = useCallback(async () => {
    setProcessando(true)
    setErro(null)
    const { error } = await desativarNotificacoes()
    if (error) {
      setErro(error)
    } else {
      setAtivo(false)
    }
    setProcessando(false)
  }, [])

  const enviarTeste = useCallback(async () => {
    setProcessando(true)
    setErro(null)
    const { error } = await enviarNotificacaoTeste()
    if (error) setErro(error)
    setProcessando(false)
    return { error }
  }, [])

  return { suporte, ativo, carregando, processando, erro, negada, ativar, desativar, enviarTeste, tentarDeNovo }
}
