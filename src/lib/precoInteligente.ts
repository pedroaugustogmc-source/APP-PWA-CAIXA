// Preço inteligente (pedido do Pedro, 24/12/2026): o preço sugerido nasce do valor de MERCADO
// (mediana dos anúncios de Imperatriz, da Tabela Semanal) e do que ele PAGOU, para garantir o
// lucro mínimo (o mesmo de Loja › Ajustes, R$ 250 por padrão). Só o painel usa; o cliente nunca vê.
//
// Regra, em centavos e sempre em múltiplos de R$ 50:
// - mínimo saudável = custo total + lucro mínimo, arredondado para cima (a mesma regra dos avisos);
// - mercado = mediana de Imperatriz, arredondada para o múltiplo de R$ 50 mais perto;
// - se o mínimo cabe no mercado: sugere o preço de mercado (vende no ritmo da cidade com lucro saudável);
// - se não cabe: sugere o mínimo e avisa que está acima do mercado (tende a demorar);
// - lacrado: a mediana é de seminovo, então não serve de base: só o mínimo.
// - referência antiga (mais de 14 dias): avisa para conferir 2 ou 3 anúncios antes.

export interface PrecoMercado {
  modelo_slug: string
  capacidade_gb: number
  mediana_centavos: number
  amostras: number | null
  referencia_loja_centavos: number | null
  lido_em: string
  fonte?: string | null
}

export type SituacaoPreco = 'no_mercado' | 'acima_do_mercado' | 'sem_custo' | 'sem_mercado' | 'lacrado' | 'com_defeito' | 'sem_dados'

export interface PrecoInteligente {
  situacao: SituacaoPreco
  mercado: PrecoMercado | null
  /** Mediana arredondada para R$ 50. */
  precoMercado: number | null
  /** Custo + lucro mínimo, arredondado para cima. */
  minimo: number | null
  sugerido: number | null
  lucroNoSugerido: number | null
  /** Lucro se vender no preço de mercado (para comparar quando o sugerido fica acima). */
  lucroNoMercado: number | null
  /** Preço de loja nacional (recondicionado): o teto de cima. */
  tetoLojaNacional: number | null
  diasDaLeitura: number | null
  leituraAntiga: boolean
}

export const DIAS_LEITURA_ANTIGA = 14
const PASSO = 5_000
const paraCima = (c: number) => Math.ceil(c / PASSO) * PASSO
const maisPerto = (c: number) => Math.round(c / PASSO) * PASSO

function diasEntre(de: string, ate: string): number {
  const a = Date.UTC(+de.slice(0, 4), +de.slice(5, 7) - 1, +de.slice(8, 10))
  const b = Date.UTC(+ate.slice(0, 4), +ate.slice(5, 7) - 1, +ate.slice(8, 10))
  return Math.round((b - a) / 86_400_000)
}

export function acharMercado(precos: PrecoMercado[], modeloSlug: string | null, capacidadeGb: number | null): PrecoMercado | null {
  if (!modeloSlug || !capacidadeGb) return null
  return precos.find((p) => p.modelo_slug === modeloSlug && p.capacidade_gb === capacidadeGb) ?? null
}

export function precoInteligente(e: {
  modeloSlug: string | null
  capacidadeGb: number | null
  condicao: string | null
  custoCentavos: number | null
  lucroMinimoCentavos: number
  precos: PrecoMercado[]
  hoje: string
}): PrecoInteligente {
  const custo = e.custoCentavos !== null && e.custoCentavos > 0 ? Math.round(e.custoCentavos) : null
  const minimo = custo !== null ? paraCima(custo + Math.max(0, e.lucroMinimoCentavos)) : null
  // A mediana é de seminovo em bom estado: para lacrado ou com defeito ela não serve de base.
  const lacrado = e.condicao === 'lacrado'
  const comDefeito = e.condicao === 'defeito'
  const mercado = lacrado || comDefeito ? null : acharMercado(e.precos, e.modeloSlug, e.capacidadeGb)
  const precoMercado = mercado ? maisPerto(mercado.mediana_centavos) : null
  const diasDaLeitura = mercado ? Math.max(0, diasEntre(mercado.lido_em, e.hoje)) : null
  const base = {
    mercado,
    precoMercado,
    minimo,
    tetoLojaNacional: mercado?.referencia_loja_centavos ?? null,
    diasDaLeitura,
    leituraAntiga: diasDaLeitura !== null && diasDaLeitura > DIAS_LEITURA_ANTIGA,
  }
  const lucro = (v: number | null) => (v !== null && custo !== null ? v - custo : null)

  if (precoMercado === null) {
    const situacao: SituacaoPreco = minimo === null ? 'sem_dados' : lacrado ? 'lacrado' : comDefeito ? 'com_defeito' : 'sem_mercado'
    return { ...base, situacao, sugerido: minimo, lucroNoSugerido: lucro(minimo), lucroNoMercado: null }
  }
  if (minimo === null) {
    return { ...base, situacao: 'sem_custo', sugerido: precoMercado, lucroNoSugerido: null, lucroNoMercado: null }
  }
  if (minimo <= precoMercado) {
    return { ...base, situacao: 'no_mercado', sugerido: precoMercado, lucroNoSugerido: lucro(precoMercado), lucroNoMercado: lucro(precoMercado) }
  }
  return { ...base, situacao: 'acima_do_mercado', sugerido: minimo, lucroNoSugerido: lucro(minimo), lucroNoMercado: lucro(precoMercado) }
}
