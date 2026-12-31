import { describe, expect, it } from 'vitest'
import { limparParaIA, montarContextoIA } from './jarvisIAContexto'
import type { DadosJarvis } from './jarvisRespostas'

describe('limparParaIA', () => {
  it('tira dados pessoais e IMEI antes de mandar para a IA', () => {
    const r = JSON.stringify(limparParaIA({ nome: 'iPhone 13', imei: '356', cliente: { nome: 'Ana', telefone: '99', cpf: '1', whatsapp: '9' }, vendedor_documento: 'x', email: 'a@b' }))
    expect(r).toContain('iPhone 13')
    expect(r).toContain('Ana')
    expect(r).not.toMatch(/356|telefone|cpf|whatsapp|documento|email/)
  })
  it('corta listas e textos grandes', () => {
    const r = limparParaIA({ l: Array.from({ length: 500 }, (_, i) => i), t: 'a'.repeat(1000) }) as { l: number[]; t: string }
    expect(r.l.length).toBe(120)
    expect(r.t.length).toBeLessThan(410)
  })
  it('contexto cabe no limite', () => {
    const d = { hoje: '2026-12-30', entrada: {}, estoquePrevisto: [], repasses: [], precos: [], avisos: [], itensBusca: Array.from({ length: 5000 }, (_, i) => ({ titulo: 'x'.repeat(300), i })) } as unknown as DadosJarvis
    expect(montarContextoIA(d).length).toBeLessThanOrEqual(60_000)
  })
})
