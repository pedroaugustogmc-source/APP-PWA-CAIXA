import { useCallback, useEffect, useState } from 'react'
import { INTERVALO_PAINEL, useAtualizacaoAutomatica } from '../lib/sincronia'
import { lerConfigVitrine, lerLojaAtual, lerPainelVitrine, type PainelVitrine, type VitrineLoja, type VitrineLojaPrivado } from '../lib/vitrineApi'

export interface EstadoVitrine {
  carregando: boolean
  erro: string | null
  lojaId: string | null
  dono: boolean
  nomeLoja: string | null
  config: VitrineLoja | null
  privado: VitrineLojaPrivado | null
  painel: PainelVitrine | null
  recarregar: () => Promise<void>
}

/**
 * Carrega tudo da vitrine da loja atual. `comPainel` = também aparelhos, fotos, avisos e números.
 * `aoVivo` = atualiza sozinho em silêncio (só na lista; telas com formulário não usam, para não mexer no que está sendo digitado).
 */
export function useVitrine(comPainel = true, aoVivo = false): EstadoVitrine {
  const [estado, setEstado] = useState<Omit<EstadoVitrine, 'recarregar'>>({
    carregando: true,
    erro: null,
    lojaId: null,
    dono: false,
    nomeLoja: null,
    config: null,
    privado: null,
    painel: null,
  })

  const recarregar = useCallback(async () => {
    setEstado((e) => ({ ...e, carregando: true, erro: null }))
    const loja = await lerLojaAtual()
    if (!loja.lojaId) {
      setEstado((e) => ({ ...e, carregando: false, erro: 'Não encontrei a sua loja. Saia e entre de novo.' }))
      return
    }
    const { config, privado, erro } = await lerConfigVitrine(loja.lojaId)
    const painel = config && comPainel ? await lerPainelVitrine(loja.lojaId) : null
    setEstado({
      carregando: false,
      erro: erro ?? painel?.erro ?? null,
      lojaId: loja.lojaId,
      dono: loja.dono,
      nomeLoja: loja.nomeLoja,
      config,
      privado,
      painel,
    })
  }, [comPainel])

  useEffect(() => {
    void recarregar()
  }, [recarregar])

  const atualizarEmSilencio = useCallback(async () => {
    const loja = await lerLojaAtual()
    if (!loja.lojaId) return
    const { config, privado, erro } = await lerConfigVitrine(loja.lojaId)
    if (erro) return
    const painel = config && comPainel ? await lerPainelVitrine(loja.lojaId) : null
    if (painel?.erro) return
    setEstado((e) => ({ ...e, lojaId: loja.lojaId, dono: loja.dono, nomeLoja: loja.nomeLoja, config, privado, painel }))
  }, [comPainel])
  useAtualizacaoAutomatica(atualizarEmSilencio, INTERVALO_PAINEL, aoVivo)

  return { ...estado, recarregar }
}
