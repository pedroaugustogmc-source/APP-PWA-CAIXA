import { describe, expect, it } from 'vitest'
import { linhasParaCliente, nomeArquivoTabela, textoParaCliente } from './tabelaCliente'
import { tabelaParcelas } from '../loja/lib/dinheiro'

const taxas = [399, 599, 699, 799, 899, 999, 1099, 1199, 1299, 1399, 1499, 1549]

describe('tabela para o cliente', () => {
  const tabela = tabelaParcelas(239000, taxas)
  const linhas = linhasParaCliente(239000, tabela)

  it('Pix primeiro, depois 1x a 12x, com a parcela e o total que o cliente paga', () => {
    expect(linhas).toHaveLength(13)
    expect(linhas[0]).toEqual({ rotulo: 'Pix', parcela: 239000, total: 239000 })
    expect(linhas[1]).toEqual({ rotulo: '1x', parcela: 248933, total: 248933 })
    for (const [i, l] of linhas.slice(1).entries()) {
      expect(l.total).toBe(l.parcela * (i + 1))
      expect(l.total).toBe(tabela[i]!.total)
    }
  })

  it('o texto tem só o que o cliente paga, com as colunas alinhadas', () => {
    const t = textoParaCliente('iPhone 14 128 GB', linhas)
    const [titulo, ...resto] = t.split('\n')
    expect(titulo).toBe('iPhone 14 128 GB')
    expect(resto[0]).toBe('```Parcelas      Parcela        Total')
    expect(resto[1]).toBe('Pix       R$ 2.390,00  R$ 2.390,00')
    expect(resto[2]).toBe('1x        R$ 2.489,33  R$ 2.489,33')
    expect(resto.at(-1)!.endsWith('```')).toBe(true)
    expect(t).not.toMatch(/recebe/i)
    // Nenhum valor do "você recebe" que não seja também um valor pago pelo cliente.
    for (const p of tabela) {
      if (p.recebido !== 239000) expect(t).not.toContain((p.recebido / 100).toFixed(2).replace('.', ','))
    }
    const larguras = new Set(resto.map((l) => l.replace(/```/g, '').length))
    expect(larguras.size).toBe(1)
  })

  it('sem aparelho, sem título', () => {
    expect(textoParaCliente(null, linhas).startsWith('```Parcelas')).toBe(true)
  })

  it('nome do arquivo da imagem', () => {
    expect(nomeArquivoTabela('iPhone 14 128 GB')).toBe('parcelas-iphone-14-128-gb.png')
    expect(nomeArquivoTabela(null)).toBe('parcelas.png')
    expect(nomeArquivoTabela('Câmera ótima!')).toBe('parcelas-camera-otima.png')
  })
})
