import { supabase } from './supabase'
import { lerLojaAtual } from './vitrineApi'
import { estoqueParaPrevisao, lerEntradaFinanceira } from './previsaoDados'
import { lerDadosDaBusca } from './buscaDados'
import { hojeNaLoja } from './avisosPlataforma'
import type { PrecoMercado } from './precoInteligente'
import type { DadosJarvis } from './jarvisRespostas'

// O JARVIS lê do banco só o que o próprio painel já lê, com a sessão do dono: nada novo é exposto
// e nada sai do aparelho. Guarda por 45 segundos para responder rápido várias perguntas seguidas.

type Resposta<T> = Promise<{ data: T | null; error: { message: string } | null }>
type TabelaPrecos = { select: (c: string) => { eq: (k: string, v: string) => Resposta<PrecoMercado[]> } }

let cache: { em: number; dados: Omit<DadosJarvis, 'avisos'> } | null = null
const CACHE_MS = 45_000

export function esquecerDadosJarvis() {
  cache = null
}

export async function lerDadosJarvis(avisos: DadosJarvis['avisos'], agora = Date.now()): Promise<DadosJarvis> {
  if (cache && agora - cache.em < CACHE_MS) return { ...cache.dados, avisos }
  const [{ entrada, extras }, loja, busca] = await Promise.all([lerEntradaFinanceira(), lerLojaAtual(), lerDadosDaBusca()])
  let precos: PrecoMercado[] = []
  if (loja.lojaId) {
    const r = await (supabase as unknown as { from: (t: string) => TabelaPrecos }).from('precos_mercado_modelos').select('*').eq('loja_id', loja.lojaId)
    precos = r.error ? [] : (r.data ?? [])
  }
  const dados = {
    hoje: hojeNaLoja(agora),
    entrada,
    estoquePrevisto: estoqueParaPrevisao(entrada.aparelhos, extras.precoLoja),
    repasses: extras.repasses,
    precos,
    itensBusca: busca.itens,
  }
  cache = { em: agora, dados }
  return { ...dados, avisos }
}
