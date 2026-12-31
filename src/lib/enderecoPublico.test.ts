import { describe, expect, it } from 'vitest'
import { ENDERECO_OFICIAL, enderecoPublico } from './enderecoPublico'

describe('enderecoPublico', () => {
  it('prévia e teste usam o endereço oficial (não muda a cada atualização)', () => {
    expect(enderecoPublico('https://phoneitz-git-vitrine-loja-pedrocastro.vercel.app')).toBe(ENDERECO_OFICIAL)
    expect(enderecoPublico('https://phoneitz-abc123xyz-pedrocastro.vercel.app')).toBe(ENDERECO_OFICIAL)
    expect(enderecoPublico('http://localhost:4173')).toBe(ENDERECO_OFICIAL)
  })
  it('no endereço oficial ou no domínio próprio, usa o próprio', () => {
    expect(enderecoPublico(ENDERECO_OFICIAL)).toBe(ENDERECO_OFICIAL)
    expect(enderecoPublico('https://phoneitz.com.br')).toBe('https://phoneitz.com.br')
  })
})
