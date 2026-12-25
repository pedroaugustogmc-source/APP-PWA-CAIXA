import { describe, expect, it } from 'vitest'
import { kpiLucro, periodoMesAtual, semanasDoMes, ultimaVendaConcluida } from './dashboard'
import type { VendaCompleta } from '../types/domain'

function venda(id: string, data: string, preco: number, custo: number, status = 'concluida'): VendaCompleta {
  return {
    id, user_id: 'u', loja_id: 'l', vendedor_user_id: 'u', cliente_id: null, cliente_nome: null, cliente_contato: null,
    status, comissao_vendedor_pct: null, comissao_vendedor_valor: 0, observacoes: null, data_venda: data, created_at: '', updated_at: '',
    itens: [{ id: `i${id}`, venda_id: id, user_id: 'u', loja_id: 'l', aparelho_id: `a${id}`, acessorio_id: null, quantidade: 1, preco_unitario: preco, custo_unitario_snapshot: custo, created_at: '' }],
    pagamentos: [{ id: `p${id}`, venda_id: id, user_id: 'u', loja_id: 'l', forma: 'pix', valor: preco, parcelas: 1, taxa_pct: 0, taxa_valor: 0, created_at: '' }],
    tradeIn: null,
  } as unknown as VendaCompleta
}

// Vendas reais de dezembro de 2026 no formato do teste: 03/12 (+280), 04/12 (−8,50), 10/12 (+79,25).
const vendas = [venda('a', '2026-12-03', 2780, 2500), venda('b', '2026-12-04', 491.5, 500), venda('c', '2026-12-10', 2079.25, 2000), venda('x', '2026-12-12', 3000, 1000, 'cancelada'), venda('n', '2026-11-25', 2122, 2000)]

describe('lucro do mês semana a semana', () => {
  it('semanas de domingo a sábado, cortadas no mês, até a semana de hoje', () => {
    const s = semanasDoMes(vendas, '2026-12-25')
    expect(s.map((x) => `${x.inicio.slice(8)}-${x.fim.slice(8)}`)).toEqual(['01-05', '06-12', '13-19', '20-26'])
    expect(s.map((x) => x.vendas)).toEqual([2, 1, 0, 0])
    expect(s.map((x) => x.lucro)).toEqual([271.5, 79.25, 0, 0])
    expect(s.map((x) => x.atual)).toEqual([false, false, false, true])
  })
  it('a soma das semanas dá o lucro do mês', () => {
    const s = semanasDoMes(vendas, '2026-12-31')
    expect(s.at(-1)).toMatchObject({ inicio: '2026-12-27', fim: '2026-12-31', atual: true })
    const soma = s.reduce((t, x) => t + x.lucro, 0)
    expect(soma).toBeCloseTo(kpiLucro(vendas, periodoMesAtual('2026-12-31')).toNumber(), 2)
  })
  it('fevereiro de 2027, que começa numa segunda', () => {
    const s = semanasDoMes([], '2027-02-28')
    expect(s.map((x) => `${x.inicio.slice(8)}-${x.fim.slice(8)}`)).toEqual(['01-06', '07-13', '14-20', '21-27', '28-28'])
  })
  it('última venda concluída (cancelada não conta)', () => {
    expect(ultimaVendaConcluida(vendas)).toBe('2026-12-10')
    expect(ultimaVendaConcluida([])).toBeNull()
  })
})
