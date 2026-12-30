import { describe, expect, it } from 'vitest'
import { agruparLeituras, conferirLinha, nomeDoAparelhoLote } from './loteCadastro'
import { LEITURA_VAZIA, type LeituraPrint } from './conferenciaCompra'
import { MODELOS_APPLE } from '../loja/lib/catalogo-apple'

const m13 = MODELOS_APPLE.find((m) => m.nome === 'iPhone 13')!
const sobre = (imei: string, extra: Partial<LeituraPrint> = {}): LeituraPrint => ({ ...LEITURA_VAZIA, modelo: m13, capacidadeGb: 128, imei, ...extra })
const bateria = (b: number): LeituraPrint => ({ ...LEITURA_VAZIA, bateria: b, ciclos: 300 })

describe('cadastro em lote', () => {
  it('cada Sobre vira um aparelho e a Bateria logo depois completa o mesmo', () => {
    const r = agruparLeituras([sobre('356938035643809'), bateria(91), sobre('356938035643817'), sobre('356938035643809', { serie: 'F2LX' }), LEITURA_VAZIA, bateria(88), bateria(80)])
    expect(r.linhas.map((l) => [l.imei, l.bateria, l.serie, l.prints])).toEqual([
      ['356938035643809', 91, 'F2LX', [1, 2, 4]],
      ['356938035643817', 88, null, [3, 6]],
    ])
    expect(r.ignorados).toEqual([5, 7])
  })

  it('confere cada linha antes de cadastrar', () => {
    const base = { modelo: m13, capacidadeGb: 128, imei: '356938035643809', custo: 2000, dataCompra: '2026-12-20' }
    const ctx = { imeisNoEstoque: new Set<string>(), imeisNoLote: ['356938035643809'], hoje: '2026-12-25' }
    expect(conferirLinha(base, ctx)).toEqual({ ok: true, problemas: [] })
    expect(conferirLinha({ ...base, imei: '356938035643808', custo: 0 }, ctx).problemas).toEqual(['IMEI inválido', 'Ponha quanto pagou'])
    expect(conferirLinha(base, { ...ctx, imeisNoEstoque: new Set(['356938035643809']) }).problemas).toEqual(['Esse IMEI já está cadastrado'])
    expect(conferirLinha(base, { ...ctx, imeisNoLote: ['356938035643809', '356938035643809'] }).problemas).toEqual(['IMEI repetido no lote'])
    expect(conferirLinha({ ...base, modelo: null, capacidadeGb: null, dataCompra: '2026-12-31' }, ctx).problemas).toEqual(['Escolha o modelo', 'Escolha a capacidade', 'Data da compra inválida'])
  })

  it('nome do aparelho no padrão do estoque', () => {
    expect(nomeDoAparelhoLote(m13, 128, 'azul')).toBe('IPHONE 13 128 GB AZUL')
    expect(nomeDoAparelhoLote(m13, 1024, null)).toBe('IPHONE 13 1 TB')
  })
})
