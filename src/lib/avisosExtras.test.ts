import { beforeEach, describe, expect, it } from 'vitest'
import {
  adiar,
  assuntoDoAviso,
  avisosDeCalendario,
  avisosExtras,
  datasFortes,
  frasePorAssunto,
  lerSoneca,
  mostrarResumo,
  registrarResolvidos,
  separarSoneca,
  type EntradaExtras,
} from './avisosExtras'

const vazio: EntradaExtras = { hoje: '2026-12-31', vendas: [], aparelhos: [], clientes: [], despesas: [], anuncios: [], oportunidade: null }
const venda = (id: string, data: string, lucro: number, cliente: string | null = 'Ana') => ({ id, data_venda: data, status: 'concluida', cliente_id: null, cliente_nome: cliente, lucro })

beforeEach(() => {
  const m = new Map<string, string>()
  globalThis.localStorage = {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
    key: () => null,
    length: 0,
  }
})

describe('datas fortes e prazos', () => {
  it('calcula Dia das Mães e Black Friday', () => {
    const d = Object.fromEntries(datasFortes(2027).map((x) => [x.chave, x.dia]))
    expect(d.maes).toBe('2027-05-09')
    expect(d['black-friday']).toBe('2027-11-26')
  })
  it('avisa 30 dias antes e sobe de nível com 15', () => {
    expect(avisosDeCalendario('2027-01-03').find((a) => a.chave.startsWith('data-forte:volta'))?.nivel).toBe('info')
    expect(avisosDeCalendario('2027-01-20').find((a) => a.chave.startsWith('data-forte:volta'))?.nivel).toBe('atencao')
  })
  it('mostra o prazo da Vercel dentro de 30 dias', () => {
    expect(avisosDeCalendario('2026-12-31').find((a) => a.chave === 'prazo:vercel')?.titulo).toContain('20 dias')
    expect(avisosDeCalendario('2026-11-01').some((a) => a.chave === 'prazo:vercel')).toBe(false)
  })
})

describe('avisos extras', () => {
  it('sem dados, não inventa aviso', () => expect(avisosExtras(vazio)).toEqual([]))
  it('cadastro incompleto', () => {
    const r = avisosExtras({
      ...vazio,
      vendas: [venda('1', '2026-12-20', 100, null)],
      aparelhos: [{ id: 'a', modelo: 'iPhone 13', nome: null, imei: null }],
      clientes: [{ id: 'c', nome: 'Rui', contato: '' }],
    })
    expect(r.map((a) => a.chave)).toEqual(['incompleto-venda', 'sem-imei', 'incompleto-cliente'])
  })
  it('estoque concentrado só com 4 ou mais e acima de 40%', () => {
    const ap = (m: string, i: number) => ({ id: String(i), modelo: m, nome: null, imei: '1' })
    expect(avisosExtras({ ...vazio, aparelhos: [ap('iPhone 13', 1), ap('iphone 13', 2), ap('iPhone 14', 3), ap('iPhone 15', 4)] })[0]?.titulo).toContain('13')
    expect(avisosExtras({ ...vazio, aparelhos: [ap('iPhone 13', 1), ap('iPhone 13', 2), ap('iPhone 13', 3)] })).toEqual([])
  })
  it('anúncio parado exige 15 dias e nenhum toque', () => {
    const a = { id: 'x', codigo: 'A01', nome: 'iPhone 13', status: 'disponivel', preco_desde: '2026-12-01', toquesRecentes: 0 }
    expect(avisosExtras({ ...vazio, anuncios: [a] })[0]?.titulo).toBe('Anúncio parado há 30 dias')
    expect(avisosExtras({ ...vazio, anuncios: [{ ...a, toquesRecentes: 1 }] })).toEqual([])
    expect(avisosExtras({ ...vazio, anuncios: [{ ...a, preco_desde: '2026-12-25' }] })).toEqual([])
  })
  it('lucro muito abaixo da média e lançamento repetido', () => {
    const vendas = [1, 2, 3, 4, 5].map((i) => venda(String(i), '2026-11-10', 400)).concat(venda('9', '2026-12-30', -50))
    const d = { id: 'd', descricao: 'Internet', valor: 100, data_vencimento: '2026-12-10', status: 'pendente', repetida: false }
    const r = avisosExtras({ ...vazio, vendas, despesas: [d, { ...d, id: 'e' }, { ...d, id: 'f' }] })
    expect(r.map((a) => a.chave.split(':')[0])).toEqual(['lucro-baixo', 'repetido'])
    expect(r[0]?.nivel).toBe('urgente')
  })
})

describe('soneca, histórico e resumo', () => {
  it('adia até amanhã e volta sozinho', () => {
    adiar('parados', '2026-12-31')
    const l = [{ chave: 'parados' }, { chave: 'x' }]
    expect(separarSoneca(l, lerSoneca(), '2026-12-31').adiados).toEqual([{ chave: 'parados' }])
    expect(separarSoneca(l, lerSoneca(), '2027-01-01').adiados).toEqual([])
  })
  it('guarda como resolvido o que saiu da lista', () => {
    const a = { chave: 'pagar:1', titulo: 'Conta', texto: 't' }
    const data = { chave: 'data-forte:maes', titulo: 'd', texto: 't' }
    expect(registrarResolvidos([a, data], '2026-12-31T10:00:00Z')).toEqual([])
    expect(registrarResolvidos([], '2026-12-31T11:00:00Z').map((x) => x.chave)).toEqual(['pagar:1'])
  })
  it('resumo aparece uma vez por dia, a partir da hora', () => {
    expect(mostrarResumo({ hora: '08:00', visto: '' }, '2026-12-31', '07:59')).toBe(false)
    expect(mostrarResumo({ hora: '08:00', visto: '' }, '2026-12-31', '08:00')).toBe(true)
    expect(mostrarResumo({ hora: '08:00', visto: '2026-12-31' }, '2026-12-31', '09:00')).toBe(false)
  })
  it('separa por assunto', () => {
    expect(assuntoDoAviso({ chave: 'repasse:1', area: 'financeiro' })).toBe('consignados')
    expect(frasePorAssunto([{ chave: 'pagar:1', area: 'financeiro' }, { chave: 'parados', area: 'loja' }])).toBe('1 em Dinheiro · 1 em Estoque')
  })
})
