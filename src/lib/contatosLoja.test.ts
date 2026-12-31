import { describe, expect, it } from 'vitest'
import { lerWhatsappDigitado, normalizarInstagram } from './contatosLoja'

describe('contatos da loja', () => {
  it('aceita @, link e nome puro no Instagram', () => {
    for (const t of ['@phoneitz_', 'phoneitz_', 'https://www.instagram.com/phoneitz_/', 'instagram.com/phoneitz_?igsh=abc'])
      expect(normalizarInstagram(t)).toBe('phoneitz_')
  })
  it('vazio limpa e inválido é recusado', () => {
    expect(normalizarInstagram('  ')).toBeNull()
    expect(normalizarInstagram('@')).toBeUndefined()
    expect(normalizarInstagram('minha loja')).toBeUndefined()
  })
  it('WhatsApp com máscara ganha o 55', () => {
    expect(lerWhatsappDigitado('(99) 99123-4567')).toBe('5599991234567')
    expect(lerWhatsappDigitado('')).toBeNull()
    expect(lerWhatsappDigitado('123')).toBeUndefined()
  })
})
