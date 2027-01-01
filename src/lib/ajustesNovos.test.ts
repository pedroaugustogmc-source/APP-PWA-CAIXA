import { describe, expect, it } from 'vitest'
import { FIXA, ordenarAbas, saudeDoSistema } from './ajustesNovos'

const abas = [{ to: '/' }, { to: '/estoque' }, { to: FIXA }, { to: '/vendas' }, { to: '/financeiro' }]
const tos = (o: string[]) => ordenarAbas(abas, o).map((a) => a.to)

describe('ordem do menu', () => {
  it('padrão quando nada foi mudado', () => expect(tos([])).toEqual(abas.map((a) => a.to)))
  it('muda as quatro e mantém a Loja no meio', () => {
    expect(tos(['/financeiro', '/vendas', '/', '/estoque'])).toEqual(['/financeiro', '/vendas', FIXA, '/', '/estoque'])
  })
  it('ordem velha com aba que não existe não perde nenhuma', () => {
    expect(tos(['/sumiu', '/vendas'])).toHaveLength(5)
    expect(tos(['/sumiu', '/vendas'])[2]).toBe(FIXA)
  })
})

describe('saúde do sistema', () => {
  const ok = { online: true, bancoOk: true, whatsapp: '55', instagram: 'loja', taxasPreenchidas: true, caixaInformado: true, ultimoBackup: '2026-12-30T10:00:00Z', notificacoes: 'ligadas' as const, agora: Date.parse('2026-12-31T10:00:00Z') }
  it('tudo certo', () => expect(saudeDoSistema(ok).every((i) => i.ok)).toBe(true))
  it('aponta o que falta', () => {
    const r = saudeDoSistema({ ...ok, whatsapp: null, ultimoBackup: null })
    expect(r.filter((i) => !i.ok).map((i) => i.nome)).toEqual(['WhatsApp da loja', 'Backup neste aparelho'])
  })
})
