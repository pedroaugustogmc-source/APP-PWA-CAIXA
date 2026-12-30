import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { mensagemErroAmigavel } from '../lib/erros'
import { INTERVALO_PAINEL, useAtualizacaoAutomatica } from '../lib/sincronia'
import type { Configuracoes } from '../types/domain'

type ConfigValues = Pick<
  Configuracoes,
  | 'meta_mensal_lucro'
  | 'meta_semanal_lucro'
  | 'dias_estoque_parado_alerta'
  | 'comissao_vendedor_pct_padrao'
  | 'cashback_pct_padrao'
  | 'link_avaliacao_google'
>

/** Campos do Financeiro (0049): ficam vazios até o Pedro preencher. */
export type ConfigFinanceiro = Pick<
  Configuracoes,
  | 'caixa_inicial'
  | 'caixa_inicial_data'
  | 'divisao_reinvestir_pct'
  | 'divisao_bezerros_pct'
  | 'divisao_pessoal_pct'
  | 'reserva_garantia_por_aparelho'
  | 'reserva_garantia_pct'
  | 'reserva_garantia_desde'
  | 'taxa_capital_anual'
  | 'mei_aberto_em'
>

const PADRAO: ConfigValues = {
  meta_mensal_lucro: 0,
  meta_semanal_lucro: 0,
  dias_estoque_parado_alerta: 30,
  comissao_vendedor_pct_padrao: 0,
  cashback_pct_padrao: 0,
  link_avaliacao_google: null,
}

/** `aoVivo`: atualiza sozinho (metas mudadas em outro aparelho aparecem no Início). Fica desligado no formulário de Ajustes para não mexer no que a pessoa está digitando. */
export function useConfiguracoes(aoVivo = false) {
  const [config, setConfig] = useState<Configuracoes | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refetch = useCallback(async () => {
    setLoading(true)
    setError(null)
    const { data, error } = await supabase.from('configuracoes').select('*').maybeSingle()
    if (error) {
      setError(mensagemErroAmigavel(error))
    } else {
      setConfig(data)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    refetch()
  }, [refetch])

  const atualizarEmSilencio = useCallback(async () => {
    const { data, error } = await supabase.from('configuracoes').select('*').maybeSingle()
    if (!error) setConfig((antes) => (JSON.stringify(antes) === JSON.stringify(data) ? antes : data))
  }, [])
  useAtualizacaoAutomatica(atualizarEmSilencio, INTERVALO_PAINEL, aoVivo)

  async function salvar(input: Partial<ConfigValues & ConfigFinanceiro>) {
    // Sessão deste aparelho (sem ida à internet): sem internet, o aviso certo é o de "sem internet", não "sessão expirada".
    const {
      data: { session },
    } = await supabase.auth.getSession()
    const user = session?.user
    if (!user) return { error: 'Sessão expirada.' }

    const { error } = await supabase
      .from('configuracoes')
      .upsert({ user_id: user.id, ...PADRAO, ...config, ...input }, { onConflict: 'user_id' })
    if (!error) await refetch()
    return { error: mensagemErroAmigavel(error) }
  }

  return { config: config ?? { ...PADRAO }, loading, error, salvar, refetch }
}
