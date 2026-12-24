import { describe, expect, it } from 'vitest'
import { avisosNaTela } from './avisosChegaram'

const linha = (s: string) => ({ 'iphone-14': 'iPhone 14', 'iphone-14-pro': 'iPhone 14', 'iphone-13': 'iPhone 13' })[s]
const base = { avisado_em: null, whatsapp: '5599981234567', criado_em: '2026-12-20T10:00:00Z', observacao: null }

describe('chegou o que o cliente pediu', () => {
  const aparelhos = [
    { id: 'v1', codigo: 'A01', slug: 'iphone-14-128gb-branco-abc', status: 'disponivel', modelo_slug: 'iphone-14', capacidade_gb: 128, cor: 'Branco' },
    { id: 'v2', codigo: 'A02', slug: 'iphone-13-128gb-preto-def', status: 'rascunho', modelo_slug: 'iphone-13', capacidade_gb: 128, cor: 'Preto' },
  ]
  it('acha o aparelho à venda e monta a mensagem com o link da loja', () => {
    const [ana] = avisosNaTela([{ ...base, id: 'a', nome: 'Ana Paula', modelo_slug: 'iphone-14', linha: null, capacidade_gb: 128 }], aparelhos, linha, 'https://x.app')
    expect(ana!.chegou?.id).toBe('v1')
    expect(ana!.mensagem).toBe('Oi, Ana! Aqui é da PhoneItz. Chegou o iPhone 14 de 128 GB que você pediu para avisar: https://x.app/loja/aparelho/iphone-14-128gb-branco-abc?ref=whatsapp')
    expect(ana!.link.startsWith('https://wa.me/5599981234567?text=Oi%2C%20Ana!')).toBe(true)
  })
  it('qualquer versão da geração também combina', () => {
    const [r] = avisosNaTela([{ ...base, id: 'b', nome: 'Bruno', modelo_slug: null, linha: 'iPhone 14', capacidade_gb: null }], aparelhos, linha, 'https://x.app')
    expect(r!.chegou?.id).toBe('v1')
  })
  it('rascunho, reservado ou capacidade diferente não contam', () => {
    const r = avisosNaTela(
      [
        { ...base, id: 'c', nome: 'Caio', modelo_slug: 'iphone-13', linha: null, capacidade_gb: 128 },
        { ...base, id: 'd', nome: 'Duda', modelo_slug: 'iphone-14', linha: null, capacidade_gb: 256 },
      ],
      aparelhos,
      linha,
      'https://x.app',
    )
    expect(r.every((x) => x.chegou === null)).toBe(true)
    expect(r[0]!.mensagem).not.toMatch(/Chegou/)
  })
  it('quem já foi avisado sai da lista e os que chegaram vêm primeiro', () => {
    const r = avisosNaTela(
      [
        { ...base, id: 'e', nome: 'Eva', modelo_slug: 'iphone-13', linha: null, capacidade_gb: null },
        { ...base, id: 'f', nome: 'Fábio', modelo_slug: 'iphone-14', linha: null, capacidade_gb: null },
        { ...base, id: 'g', nome: 'Gil', modelo_slug: 'iphone-14', linha: null, capacidade_gb: null, avisado_em: '2026-12-01' },
      ],
      aparelhos,
      linha,
      'https://x.app',
    )
    expect(r.map((x) => x.pedido.id)).toEqual(['f', 'e'])
  })
})

import { avisosDeDesfecho } from './avisosChegaram'

describe('reservado ou vendido: avisar quem esperava', () => {
  const nome = (s: string) => ({ 'iphone-14': 'iPhone 14' })[s] ?? s
  const cap = (gb: number) => `${gb} GB`
  const ap = { id: 'v1', codigo: 'A01', slug: 's', modelo_slug: 'iphone-14', capacidade_gb: 128, cor: 'Branco', publicado_em: '2026-12-20T10:00:00Z' }
  const ana = { ...base, id: 'a', nome: 'Ana Paula', modelo_slug: 'iphone-14', linha: null, capacidade_gb: 128, avisado_em: '2026-12-21T10:00:00Z' }
  it('reservado: mensagem de reservado para quem foi avisado', () => {
    const r = avisosDeDesfecho([ana], [{ ...ap, status: 'reservado', reservado_em: '2026-12-22T10:00:00Z' }], linha, nome, cap)
    expect(r).toHaveLength(1)
    expect(r[0]!.mensagem).toBe('Oi, Ana! Passando pra avisar que o iPhone 14 de 128 GB que te mandei foi reservado por outro cliente. Se a reserva cair, te chamo na hora. Quer que eu te avise quando chegar outro?')
    expect(r[0]!.chave).toBe('a:v1:reservado')
  })
  it('vendido: mensagem de vendido', () => {
    const r = avisosDeDesfecho([ana], [{ ...ap, status: 'vendido', vendido_em: '2026-12-22T10:00:00Z' }], linha, nome, cap)
    expect(r[0]!.mensagem).toBe('Oi, Ana! O iPhone 14 de 128 GB que te mandei já foi vendido. Quer que eu te avise quando chegar outro parecido?')
  })
  it('quem não foi avisado, foi avisado antes do aparelho entrar no site ou pediu outro modelo fica de fora', () => {
    const r = avisosDeDesfecho(
      [
        { ...ana, id: 'b', avisado_em: null },
        { ...ana, id: 'c', avisado_em: '2026-12-19T10:00:00Z' },
        { ...ana, id: 'd', capacidade_gb: 256 },
      ],
      [{ ...ap, status: 'vendido', vendido_em: '2026-12-22T10:00:00Z' }],
      linha,
      nome,
      cap,
    )
    expect(r).toHaveLength(0)
  })
  it('aparelho ainda à venda não gera aviso', () => {
    expect(avisosDeDesfecho([ana], [{ ...ap, status: 'disponivel' }], linha, nome, cap)).toHaveLength(0)
  })
})
