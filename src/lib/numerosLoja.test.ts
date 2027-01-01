import { describe, expect, it } from 'vitest'
import { diaLocal, resumirEventos, type EventoLoja, muitoVistoPoucoChamado } from './numerosLoja'

const agora = new Date('2026-12-24T15:00:00Z') // 12h em Imperatriz

describe('resumirEventos', () => {
  const ev = (tipo: EventoLoja['tipo'], origem: EventoLoja['origem'], criado_em: string, id: string | null = 'v1'): EventoLoja => ({
    vitrine_aparelho_id: id,
    tipo,
    origem,
    criado_em,
  })

  it('soma total, conversão, dia, origem e aparelho', () => {
    const r = resumirEventos(
      [
        ev('visita', 'bio', '2026-12-24T12:00:00Z'),
        ev('visita', 'bio', '2026-12-24T13:00:00Z'),
        ev('whatsapp', 'bio', '2026-12-24T13:05:00Z'),
        ev('visita', 'story', '2026-12-23T20:00:00Z', 'v2'),
        ev('visita', 'direto', '2026-12-22T10:00:00Z', null),
      ],
      7,
      agora,
    )
    expect(r.total).toEqual({ visitas: 4, whatsapp: 1 })
    expect(r.conversao).toBe(25)
    expect(r.porDia).toHaveLength(7)
    expect(r.porDia.at(-1)).toEqual({ dia: '2026-12-24', visitas: 2, whatsapp: 1 })
    expect(r.porDia.at(-2)).toEqual({ dia: '2026-12-23', visitas: 1, whatsapp: 0 })
    expect(r.porOrigem[0]).toEqual({ origem: 'bio', visitas: 2, whatsapp: 1 })
    expect(r.porAparelho.get('v1')).toEqual({ visitas: 2, whatsapp: 1 })
    expect(r.porAparelho.get('v2')).toEqual({ visitas: 1, whatsapp: 0 })
    expect(r.porAparelho.size).toBe(2)
  })

  it('sem visitas: conversão vazia e dias zerados', () => {
    const r = resumirEventos([], 30, agora)
    expect(r.conversao).toBeNull()
    expect(r.porDia).toHaveLength(30)
    expect(r.porDia.every((d) => d.visitas === 0 && d.whatsapp === 0)).toBe(true)
  })

  it('usa o dia de Imperatriz (23h de lá ainda é o mesmo dia)', () => {
    expect(diaLocal(new Date('2026-12-25T01:30:00Z'))).toBe('2026-12-24')
  })
})

describe('muito visto e pouco chamado', () => {
  it('só com 10 visitas ou mais e menos de 5% de contato', () => {
    const l = [
      { id: 'a', n: { visitas: 40, whatsapp: 1 } },
      { id: 'b', n: { visitas: 9, whatsapp: 0 } },
      { id: 'c', n: { visitas: 20, whatsapp: 4 } },
      { id: 'd', n: { visitas: 50, whatsapp: 0 } },
    ]
    expect(muitoVistoPoucoChamado(l).map((x) => x.id)).toEqual(['d', 'a'])
  })
})
