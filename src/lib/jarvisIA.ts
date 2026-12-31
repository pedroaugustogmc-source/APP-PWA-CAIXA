import { supabase } from './supabase'
import type { DadosJarvis } from './jarvisRespostas'
import { montarContextoIA } from './jarvisIAContexto'

/**
 * JARVIS com inteligência (pedido do Pedro, 30/12/2026: "quero fazer qualquer tipo de pergunta").
 * Quando o JARVIS não reconhece o comando, a pergunta vai para a função `jarvis-ia` do Supabase,
 * que consulta o Claude com um resumo dos dados da loja. A chave fica guardada no Supabase
 * (segredo ANTHROPIC_API_KEY), nunca no app. Sem a função ligada, o JARVIS responde como antes.
 */

export interface TrocaIA {
  de: 'voce' | 'jarvis'
  texto: string
}

/** Responde com a IA. Devolve null se a função não estiver ligada ou falhar (o JARVIS segue como antes). */
export async function perguntarIA(pergunta: string, dados: DadosJarvis, conversa: TrocaIA[] = []): Promise<string | null> {
  const p = pergunta.trim().slice(0, 1500)
  if (!p) return null
  try {
    const { data, error } = await supabase.functions.invoke('jarvis-ia', {
      body: { pergunta: p, contexto: montarContextoIA(dados), conversa: conversa.slice(-8).map((t) => ({ de: t.de, texto: t.texto.slice(0, 1200) })) },
    })
    if (error || !data || typeof (data as { texto?: unknown }).texto !== 'string') return null
    const texto = (data as { texto: string }).texto.trim()
    return texto || null
  } catch {
    return null
  }
}
