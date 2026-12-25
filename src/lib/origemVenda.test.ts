import { describe, expect, it } from 'vitest'
import { chaveTelefone, diaNaLoja, funilDoSite, origemDasVendas, resumoPorCanal, type EventoSite, type VendaParaOrigem } from './origemVenda'

const venda = (id: string, data_venda: string, aparelhos: string[], extra: Partial<VendaParaOrigem> = {}): VendaParaOrigem => ({
  id,
  data_venda,
  aparelhos,
  lucro: 300,
  total: 2500,
  cliente_nome: null,
  cliente_contato: null,
  cliente_id: null,
  ...extra,
})
const toque = (vitrine_aparelho_id: string | null, origem: EventoSite['origem'], criado_em: string, tipo: EventoSite['tipo'] = 'whatsapp'): EventoSite => ({
  tipo,
  origem,
  vitrine_aparelho_id,
  criado_em,
})

const anuncioDoAparelho = new Map([
  ['e1', 'a1'],
  ['e2', 'a2'],
  ['e3', 'a3'],
  ['e4', 'a4'],
  ['e5', 'a5'],
  ['e6', 'a6'],
])

const vendas = [
  venda('v7', '2026-12-21', ['e6']),
  venda('v6', '2026-12-20', ['e5'], { status: 'cancelada' }),
  venda('v5', '2026-12-20', ['e5']),
  venda('v4', '2026-12-16', ['e4'], { lucro: 500 }),
  venda('v3', '2026-12-15', ['e3'], { cliente_nome: 'Ana  Paula', cliente_contato: '(99) 98888-0000' }),
  venda('v2', '2026-12-12', ['e2'], { cliente_contato: '(99) 99123-4567', lucro: 450 }),
  venda('v1', '2026-12-10', ['e1'], { cliente_nome: 'Ána Paula', cliente_contato: '99 98111-2222' }),
]
const eventos = [
  toque('a1', 'story', '2026-12-08T15:00:00Z'),
  toque('a1', 'bio', '2026-12-01T15:00:00Z'), // mais antigo: vale o mais recente (story)
  toque('a2', 'bio', '2026-12-11T15:00:00Z'), // a lista de espera vem antes
  toque(null, 'bio', '2026-12-16T02:30:00Z'), // 15/12 às 23:30 em Imperatriz: véspera da v4
  toque('a5', 'story', '2026-11-30T15:00:00Z'), // 20 dias antes: velho demais
  toque('a6', 'story', '2026-12-22T15:00:00Z'), // depois da venda: não conta
  toque('a1', 'story', '2026-12-08T10:00:00Z', 'visita'),
  toque(null, 'direto', '2026-12-05T10:00:00Z', 'visita'),
]
const pedidosAviso = [{ whatsapp: '5599991234567', criado_em: '2026-11-20T12:00:00Z' }]

describe('de onde vem a venda', () => {
  const r = origemDasVendas({ vendas, anuncioDoAparelho, eventos, pedidosAviso })
  const de = (id: string) => r.find((x) => x.venda.id === id)!

  it('liga cada venda ao canal, sem nada manual', () => {
    expect(de('v1')).toMatchObject({ canal: 'site_story', motivo: 'Tocaram no WhatsApp na página deste aparelho em 08/12, vindo de um story.' })
    expect(de('v2')).toMatchObject({ canal: 'lista_espera', motivo: 'Pediu aviso na Loja em 20/11, com o mesmo telefone.' })
    expect(de('v3')).toMatchObject({ canal: 'cliente_voltou' })
    expect(de('v4')).toMatchObject({ canal: 'site_bio', motivo: 'Tocaram no WhatsApp do site em 15/12, vindo da bio.' })
    expect(de('v5').canal).toBe('sem_rastro')
    expect(de('v7').canal).toBe('sem_rastro')
  })

  it('venda cancelada fica de fora e a ordem da lista é a original', () => {
    expect(r.map((x) => x.venda.id)).toEqual(['v7', 'v5', 'v4', 'v3', 'v2', 'v1'])
  })

  it('resumo por canal, do que dá mais lucro ao que dá menos', () => {
    expect(resumoPorCanal(r).map((c) => [c.canal, c.vendas, c.lucro])).toEqual([
      ['sem_rastro', 2, 600],
      ['site_bio', 1, 500],
      ['lista_espera', 1, 450],
      ['site_story', 1, 300],
      ['cliente_voltou', 1, 300],
    ])
  })

  it('funil do site por origem', () => {
    expect(funilDoSite(eventos, r)).toEqual([
      { origem: 'bio', visitas: 0, toques: 3, vendas: 1 },
      { origem: 'story', visitas: 1, toques: 3, vendas: 1 },
      { origem: 'direto', visitas: 1, toques: 0, vendas: 0 },
    ])
  })

  it('um toque no botão geral do site vale para uma venda só', () => {
    const duas = [venda('x2', '2026-12-16', ['e9']), venda('x1', '2026-12-16', ['e8'])]
    const r2 = origemDasVendas({ vendas: duas, anuncioDoAparelho: new Map(), eventos: [toque(null, 'story', '2026-12-16T12:00:00Z')], pedidosAviso: [] })
    expect(r2.filter((x) => x.canal === 'site_story')).toHaveLength(1)
    expect(r2.filter((x) => x.canal === 'sem_rastro')).toHaveLength(1)
  })

  it('telefone e data no fuso da loja', () => {
    expect(chaveTelefone('+55 (99) 9 9123-4567')).toBe('91234567')
    expect(chaveTelefone('123')).toBeNull()
    expect(diaNaLoja('2026-12-10T01:00:00Z')).toBe('2026-12-09')
  })
})
