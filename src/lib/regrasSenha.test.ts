import { describe, expect, it } from 'vitest'
import { faltaNaSenha } from './regrasSenha'

describe('regras de senha', () => {
  it('pede 8 caracteres, letra e número', () => {
    expect(faltaNaSenha('abc')).toEqual(['8 caracteres ou mais', 'um número'])
    expect(faltaNaSenha('12345678')).toEqual(['uma letra'])
    expect(faltaNaSenha('senhaboa1')).toEqual([])
    expect(faltaNaSenha('ÇãoÉ2026')).toEqual([])
  })
})
