import { useEffect, useState } from 'react'
import { lerEntradaFinanceira } from '../lib/previsaoDados'
import { caixaAtual } from '../lib/resumoFinanceiro'

// O caixa de hoje com a mesma conta do Resumo (retiradas e repasses de consignado incluídos). Os cartões
// do Início usam a mesma leitura: uma ida ao banco a cada 30 segundos, no máximo.
let cache: { em: number; chave: string; promessa: Promise<number | null> } | null = null

function lerCaixa(chave: string): Promise<number | null> {
  if (cache && cache.chave === chave && Date.now() - cache.em < 30_000) return cache.promessa
  const promessa = lerEntradaFinanceira()
    .then(({ entrada }) => {
      const c = caixaAtual(entrada)
      return c ? c.saldo.toNumber() : null
    })
    .catch(() => {
      cache = null
      return null
    })
  cache = { em: Date.now(), chave, promessa }
  return promessa
}

/** undefined enquanto carrega; null quando o caixa ainda não foi informado. */
/** `chave`: quando muda (uma conta foi paga, por exemplo), o caixa é lido de novo. */
export function useCaixaDaLoja(chave = ''): number | null | undefined {
  const [caixa, setCaixa] = useState<number | null | undefined>(undefined)
  useEffect(() => {
    let vivo = true
    void lerCaixa(chave).then((c) => vivo && setCaixa(c))
    return () => {
      vivo = false
    }
  }, [chave])
  return caixa
}
