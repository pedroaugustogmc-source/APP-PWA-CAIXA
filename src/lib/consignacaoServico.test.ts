import { describe, expect, it } from 'vitest'
import { numerosDoServico, textosDivulgacao } from './consignacaoServico'
import { REGRAS_PADRAO } from './consignacao'

const c = (status: string, comissao: number | null, entrada: string, repasse: string | null) => ({ status, comissao, entrada_em: entrada, criado_em: `${entrada}T12:00:00Z`, repasse_ate: repasse })

describe('números do serviço de consignação', () => {
  it('soma a comissão só do que vendeu, conta devolvidos e a média de dias', () => {
    const n = numerosDoServico(
      [
        c('repassado', 200, '2026-11-01', '2026-11-11'), // 9 dias
        c('vendido', 250.5, '2026-12-01', '2026-12-06'), // 4 dias
        c('devolvido', null, '2026-10-01', null),
        c('na_loja', null, '2026-12-20', null),
      ],
      '2026-12-25',
    )
    expect(n.comissaoTotal).toBe(450.5)
    expect(n.devolvidos).toBe(1)
    expect(n.encerradas).toBe(3)
    expect(n.diasMedios).toBe(7) // (9 + 4) / 2 = 6,5 → 7
    expect(n.porMes.map((m) => [m.rotulo, m.comissao, m.vendas])).toEqual([
      ['dez/26', 250.5, 1],
      ['nov/26', 200, 1],
    ])
  })

  it('sem nada vendido não inventa média', () => {
    const n = numerosDoServico([c('na_loja', null, '2026-12-20', null)], '2026-12-25')
    expect(n).toEqual({ comissaoTotal: 0, diasMedios: null, devolvidos: 0, encerradas: 0, porMes: [] })
  })

  it('mostra no máximo 6 meses e nenhum mês futuro', () => {
    const lista = ['2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2027-01'].map((m) => c('repassado', 100, `${m}-01`, `${m}-10`))
    const n = numerosDoServico(lista, '2026-12-25')
    expect(n.porMes).toHaveLength(6)
    expect(n.porMes[0]!.mes).toBe('2026-11')
    expect(n.porMes.some((m) => m.mes === '2027-01')).toBe(false)
  })
})

describe('textos para divulgar o serviço', () => {
  it('três textos com as regras de hoje, sem clichê de vendedor e sem travessão', () => {
    const t = textosDivulgacao(REGRAS_PADRAO)
    expect(t.map((x) => x.id)).toEqual(['status', 'instagram', 'whatsapp'])
    for (const x of t) {
      expect(x.texto).toContain('10%')
      expect(x.texto).toContain('R$ 200')
      expect(x.texto).toContain('1 dia útil')
      expect(x.texto).not.toMatch(/garanta|imperdível|oportunidade única|venha conferir|—/i)
    }
  })

  it('acompanha a mudança das regras (comissão quebrada e prazo)', () => {
    const t = textosDivulgacao({ ...REGRAS_PADRAO, comissao_pct: 12.5, comissao_minima: 250, prazo_dias: 30 })
    expect(t[0]!.texto).toContain('12,5%')
    expect(t[0]!.texto).toContain('R$ 250')
    expect(t[2]!.texto).toContain('30 dias')
  })
})
