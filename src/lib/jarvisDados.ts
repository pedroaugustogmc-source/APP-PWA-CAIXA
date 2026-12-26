import { supabase } from './supabase'
import { lerLojaAtual } from './vitrineApi'
import { estoqueParaPrevisao, lerEntradaFinanceira } from './previsaoDados'
import { lerDadosDaBusca } from './buscaDados'
import { hojeNaLoja } from './avisosPlataforma'
import type { PrecoMercado } from './precoInteligente'
import type { DadosJarvis } from './jarvisRespostas'
import type { PontoHistorico } from './mercadoHistorico'

// O JARVIS lê do banco só o que o próprio painel já lê, com a sessão do dono: nada novo é exposto
// e nada sai do aparelho. Guarda por 45 segundos para responder rápido várias perguntas seguidas.

type Resposta<T> = Promise<{ data: T | null; error: { message: string } | null }>
type TabelaPrecos = { select: (c: string) => { eq: (k: string, v: string) => Resposta<PrecoMercado[]> } }
type TabelaHistorico = {
  select: (c: string) => { eq: (k: string, v: string) => { gte: (k: string, v: string) => { order: (k: string, o: { ascending: boolean }) => { limit: (n: number) => Resposta<PontoHistorico[]> } } } }
}

let cache: { em: number; dados: Omit<DadosJarvis, 'avisos'> } | null = null
const CACHE_MS = 45_000

export function esquecerDadosJarvis() {
  cache = null
}

export async function lerDadosJarvis(avisos: DadosJarvis['avisos'], agora = Date.now()): Promise<DadosJarvis> {
  if (cache && agora - cache.em < CACHE_MS) return { ...cache.dados, avisos }
  const [{ entrada, extras }, loja, busca] = await Promise.all([lerEntradaFinanceira(), lerLojaAtual(), lerDadosDaBusca()])
  let precos: PrecoMercado[] = []
  let lucroMinimo = 250
  let anuncios: NonNullable<DadosJarvis['anuncios']> = []
  let historico: PontoHistorico[] = []
  if (loja.lojaId) {
    const [r, priv, an, hist] = await Promise.all([
      (supabase as unknown as { from: (t: string) => TabelaPrecos }).from('precos_mercado_modelos').select('*').eq('loja_id', loja.lojaId),
      supabase.from('vitrine_lojas_privado').select('lucro_minimo_centavos').eq('loja_id', loja.lojaId).maybeSingle(),
      supabase
        .from('vitrine_aparelhos')
        .select('id, aparelho_id, codigo, modelo_slug, capacidade_gb, cor, condicao, bateria_saude, estado, detalhe_estado, preco_centavos, status, garantia_texto')
        .eq('loja_id', loja.lojaId)
        .is('excluido_em', null),
      // Histórico da Tabela Semanal (tarefa agendada que atualiza os preços): o JARVIS orienta pelo mercado atual.
      (supabase as unknown as { from: (t: string) => TabelaHistorico })
        .from('precos_mercado_historico')
        .select('modelo_slug, capacidade_gb, mediana_centavos, lido_em')
        .eq('loja_id', loja.lojaId)
        .gte('lido_em', new Date(agora - 120 * 86_400_000).toISOString().slice(0, 10))
        .order('lido_em', { ascending: false })
        .limit(2000),
    ])
    precos = r.error ? [] : (r.data ?? [])
    if (!priv.error && priv.data?.lucro_minimo_centavos != null) lucroMinimo = priv.data.lucro_minimo_centavos / 100
    anuncios = an.error ? [] : ((an.data ?? []) as unknown as NonNullable<DadosJarvis['anuncios']>)
    historico = hist.error ? [] : ((hist.data ?? []) as PontoHistorico[])
  }
  const dados = {
    hoje: hojeNaLoja(agora),
    entrada,
    estoquePrevisto: estoqueParaPrevisao(entrada.aparelhos, extras.precoLoja),
    repasses: extras.repasses,
    precos,
    itensBusca: busca.itens,
    lucroMinimo,
    anuncios,
    historico,
  }
  cache = { em: agora, dados }
  return { ...dados, avisos }
}
