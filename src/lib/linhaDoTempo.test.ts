import { describe, expect, it } from 'vitest'
import { dataCurta, diasAteVender, montarLinhaDoTempo } from './linhaDoTempo'

describe('linha do tempo do aparelho vendido', () => {
  it('conta a história em ordem, da compra à nota', () => {
    const f = {
      aparelho: { data_compra: '2026-11-02', custo_compra: 1850 },
      conferencia: { criado_em: '2026-11-02T15:00:00Z', concluida_em: '2026-11-02T16:10:00Z' },
      anuncio: { codigo: 'A14', criado_em: '2026-11-03T12:00:00Z', publicado_em: '2026-11-04T12:00:00Z', preco_mudou_em: '2026-11-10T12:00:00Z', preco_centavos: 240000, preco_anterior_centavos: 250000, reservado_em: null },
      venda: { data_venda: '2026-11-25', preco: 2400, cliente_nome: 'João' },
      notas: [{ numero: 'PZ-0001', criado_em: '2026-11-25T18:00:00Z', situacao: 'cancelado', cancelado_em: '2026-11-26T12:00:00Z' }, { numero: 'PZ-0002', criado_em: '2026-11-26T12:05:00Z', situacao: 'emitido', cancelado_em: null }],
    }
    const l = montarLinhaDoTempo(f)
    expect(l.map((e) => e.titulo)).toEqual([
      'Comprado',
      'Conferência da compra aberta',
      'Compra conferida ✓',
      'Anúncio criado na Loja (A14)',
      'Publicado na Loja',
      'Preço mudou',
      'Vendido por R$ 2.400',
      'Nota fiscal PZ-0001 emitida',
      'Nota fiscal PZ-0001 cancelada',
      'Nota fiscal PZ-0002 emitida',
    ])
    expect(l[0]!.detalhe).toBe('por R$ 1.850')
    expect(l[5]!.detalhe).toBe('de R$ 2.500 para R$ 2.400')
    expect(diasAteVender(f)).toBe(23)
  })
  it('evento às 22h de Imperatriz fica no dia certo (não no seguinte em UTC)', () => {
    const l = montarLinhaDoTempo({ aparelho: { data_compra: '2026-12-01', custo_compra: null }, anuncio: { codigo: 'A1', criado_em: '2026-12-02T01:30:00Z', publicado_em: null, preco_mudou_em: null, preco_centavos: null, preco_anterior_centavos: null, reservado_em: null } })
    expect(l.find((e) => e.tipo === 'anuncio')!.quando).toBe('2026-12-01')
    expect(dataCurta('2026-12-01')).toBe('01/12/2026')
  })
  it('consignado: entrada, venda e repasse ao dono', () => {
    const l = montarLinhaDoTempo({
      aparelho: { data_compra: null, custo_compra: null },
      consignacao: { numero: 3, dono_nome: 'José', entrada_em: '2026-12-01', repassado_em: '2026-12-11', repasse: 1700, devolvido_em: null },
      venda: { data_venda: '2026-12-10', preco: 1950, cliente_nome: null },
    })
    expect(l.map((e) => e.tipo)).toEqual(['consignacao', 'venda', 'repasse'])
    expect(l[0]!.titulo).toBe('Recebido em consignação (CS-0003)')
    expect(l[2]!.detalhe).toBe('R$ 1.700')
  })
  it('sem data de compra, não inventa', () => {
    expect(montarLinhaDoTempo({ aparelho: { data_compra: null, custo_compra: 100 } })).toEqual([])
  })
})
