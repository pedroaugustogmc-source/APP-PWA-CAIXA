import { useEffect, useState } from 'react'
import { lerEntradaFinanceira } from '../lib/previsaoDados'
import { caixaAtual } from '../lib/resumoFinanceiro'

// O caixa de hoje com a mesma conta do Resumo (retiradas e repasses de consignado incluídos). Os cartões
// do Início usam a mesma leitura: uma ida ao banco a cada 30 segundos, no máximo.
let cache: { em: number; promessa: Promise<number | null> } | null = null

function lerCaixa(): Promise<number | null> {
  if (cache && Date.now() - cache.em < 30_000) return cache.promessa
  const promessa = lerEntradaFinanceira()
    .then(({ entrada }) => {
      const c = caixaAtual(entrada)
      return c ? c.saldo.toNumber() : null
    })
    .catch(() => {
      cache = null
      return null
    })
  cache = { em: Date.now(), promessa }
  return promessa
}

/** undefined enquanto carrega; null quando o caixa ainda não foi informado. */
export function useCaixaDaLoja(): number | null | undefined {
  const [caixa, setCaixa] = useState<number | null | undefined>(undefined)
  useEffect(() => {
    let vivo = true
    void lerCaixa().then((c) => vivo && setCaixa(c))
    return () => {
      vivo = false
    }
  }, [])
  return caixa
}
