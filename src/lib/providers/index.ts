export * from './types'
export * from './fiscalProvider'
export * from './imeiRestricaoProvider'

import { stubFiscalProvider } from './fiscalProvider'
import { stubImeiRestricaoProvider } from './imeiRestricaoProvider'

/** Instâncias ativas hoje — todas stub. Trocar aqui por uma implementação real é o único ponto de mudança quando a loja contratar um desses serviços. */
export const providers = {
  fiscal: stubFiscalProvider,
  imeiRestricao: stubImeiRestricaoProvider,
}

export interface ProviderInfo {
  chave: keyof typeof providers
  nome: string
  descricao: string
}

/** Metadados pra exibir o status das integrações em Ajustes — não é config real, é só documentação do que existe como ponto de extensão. */
export const PROVIDERS_INFO: ProviderInfo[] = [
  { chave: 'fiscal', nome: 'Emissão de nota fiscal', descricao: 'Emite NFe/NFCe automaticamente ao concluir uma venda.' },
  { chave: 'imeiRestricao', nome: 'Restrição de IMEI', descricao: 'Checa se um aparelho de trade-in está bloqueado ou com restrição de roubo/furto.' },
]
