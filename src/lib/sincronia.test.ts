import { describe, expect, it } from 'vitest'
import { ehGravacao } from './sincronia'

const B = 'https://x.supabase.co/rest/v1/'
describe('ehGravacao', () => {
  it('gravações em tabelas avisam', () => {
    expect(ehGravacao(B + 'aparelhos?id=eq.1', 'PATCH')).toBe(true)
    expect(ehGravacao(B + 'contas_pagar', 'POST')).toBe(true)
    expect(ehGravacao(B + 'vendas?id=eq.1', 'DELETE')).toBe(true)
    expect(ehGravacao(B + 'configuracoes', 'post')).toBe(true)
  })
  it('leitura não avisa', () => {
    expect(ehGravacao(B + 'aparelhos?select=*', 'GET')).toBe(false)
    expect(ehGravacao(B + 'aparelhos', 'HEAD')).toBe(false)
  })
  it('gravação de fundo não avisa (evita ficar em círculo)', () => {
    expect(ehGravacao(B + 'vitrine_eventos', 'POST')).toBe(false)
    expect(ehGravacao(B + 'diagnostico_eventos', 'POST')).toBe(false)
    expect(ehGravacao(B + 'push_subscriptions', 'POST')).toBe(false)
  })
  it('só funções que gravam avisam', () => {
    expect(ehGravacao(B + 'rpc/phoneitz_concluir_venda', 'POST')).toBe(true)
    expect(ehGravacao(B + 'rpc/phoneitz_current_loja_id', 'POST')).toBe(false)
    expect(ehGravacao(B + 'rpc/phoneitz_garantir_loja', 'POST')).toBe(false)
    expect(ehGravacao(B + 'rpc/phoneitz_somar_custo_aparelho', 'POST')).toBe(false)
  })
  it('fora do banco não avisa', () => {
    expect(ehGravacao('https://x.supabase.co/storage/v1/object/a', 'POST')).toBe(false)
    expect(ehGravacao('https://x.supabase.co/auth/v1/token', 'POST')).toBe(false)
  })
})
