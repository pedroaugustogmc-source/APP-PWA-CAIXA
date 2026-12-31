import type { DadosJarvis } from './jarvisRespostas'

/** Resumo dos dados da loja para a IA do JARVIS, sem dados pessoais (separado para poder testar sem banco). */
const CAMPOS_PRIVADOS = /imei|serial|documento|cpf|cnpj|rg\b|telefone|whatsapp|celular|email|e_mail|endereco|token|senha|chave|segredo/i
const LIMITE_CONTEXTO = 60_000

/** Copia os dados sem campos pessoais e sem listas gigantes. */
export function limparParaIA(valor: unknown, profundidade = 0): unknown {
  if (valor === null || valor === undefined) return valor
  if (profundidade > 6) return undefined
  if (Array.isArray(valor)) return valor.slice(0, 120).map((v) => limparParaIA(v, profundidade + 1))
  if (typeof valor === 'object') {
    const saida: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(valor as Record<string, unknown>)) {
      if (CAMPOS_PRIVADOS.test(k)) continue
      if (typeof v === 'function') continue
      const limpo = limparParaIA(v, profundidade + 1)
      if (limpo !== undefined) saida[k] = limpo
    }
    return saida
  }
  if (typeof valor === 'string') return valor.length > 400 ? `${valor.slice(0, 400)}…` : valor
  return valor
}

export function montarContextoIA(dados: DadosJarvis): string {
  const { historico, ...resto } = dados
  const base = limparParaIA({ ...resto, historico: (historico ?? []).slice(0, 200) })
  const texto = JSON.stringify(base)
  return texto.length > LIMITE_CONTEXTO ? texto.slice(0, LIMITE_CONTEXTO) : texto
}

