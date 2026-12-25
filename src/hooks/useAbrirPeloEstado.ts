import { useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

/**
 * Abre um item que chegou pela busca universal (navigate com state { editar: id } ou { destacar: id }).
 * Depois de usar, limpa o state do histórico: recarregar a página ou voltar não reabre o item.
 */
export function useAbrirPeloEstado(chave: 'editar' | 'destacar', aoAbrir: (id: string) => void) {
  const location = useLocation()
  const navigate = useNavigate()
  const aoAbrirRef = useRef(aoAbrir)
  useEffect(() => {
    aoAbrirRef.current = aoAbrir
  })
  useEffect(() => {
    const id = (location.state as Record<string, unknown> | null)?.[chave]
    if (typeof id !== 'string' || !id) return
    aoAbrirRef.current(id)
    navigate(`${location.pathname}${location.search}`, { replace: true, state: null })
  }, [location.key, location.state, location.pathname, location.search, chave, navigate])
}
