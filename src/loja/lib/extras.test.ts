import { describe, expect, it } from 'vitest'
import { fraseDoPix, mensagemVender, perguntasFrequentes, vendidosNas48h } from './extras'
import { tabelaParcelas } from './dinheiro'
import type { AparelhoCompleto } from './tipos'

const ap = { acompanha: ['caixa'], condicao: 'seminovo', bateria_saude: 88, garantia_texto: null, capacidade_gb: 128, cor: 'Azul', modelo: { nome: 'iPhone 13' } } as unknown as AparelhoCompleto
const taxas = [0, 300, 400, 500, 600, 700, 800, 900, 1000, 1100, 1200, 1500]

describe('loja: melhorias', () => {
  it('faixa Vendido dura 48 horas', () => {
    const agora = Date.parse('2027-01-03T12:00:00Z')
    const l = [{ vendido_em: '2027-01-02T12:00:00Z' }, { vendido_em: '2026-12-31T11:00:00Z' }, { vendido_em: null }]
    expect(vendidosNas48h(l, agora)).toEqual([l[0]])
  })
  it('frase do Pix só quando o cartão sai mais caro', () => {
    const maior = tabelaParcelas(200000, taxas).at(-1)!
    expect(fraseDoPix(200000, maior)).toContain('a menos do que em 12x')
    expect(fraseDoPix(200000, tabelaParcelas(200000, Array(12).fill(0)).at(-1)!)).toBeNull()
    expect(fraseDoPix(200000, null)).toBeNull()
  })
  it('sem garantia preenchida, não pergunta nem responde sobre garantia', () => {
    const r = perguntasFrequentes(ap, { taxas_bp: taxas, garantia_padrao: null, texto_como_comprar: null }, null)
    expect(r.map((x) => x.pergunta)).not.toContain('Tem garantia?')
    expect(r.find((x) => x.pergunta === 'Como está a bateria?')?.resposta).toBe('Saúde da bateria em 88%.')
    const com = perguntasFrequentes(ap, { taxas_bp: taxas, garantia_padrao: '3 meses', texto_como_comprar: null }, null)
    expect(com[0]).toEqual({ pergunta: 'Tem garantia?', resposta: '3 meses' })
  })
  it('mensagem de venda só com o que a pessoa preencheu', () => {
    expect(mensagemVender({ modelo: 'iPhone 12', capacidade: '', bateria: '', estado: '', quer: 'consignar' })).toBe(
      'Oi! Quero que vocês vendam meu iPhone para mim.\nModelo: iPhone 12\nMando as fotos em seguida.',
    )
  })
})
