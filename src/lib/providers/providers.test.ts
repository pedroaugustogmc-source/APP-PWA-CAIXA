import { describe, expect, it } from 'vitest'
import { PROVIDERS_INFO, providers } from './index'

describe('stubs de providers externos', () => {
  it('emitirNotaFiscal retorna não configurado', async () => {
    const resultado = await providers.fiscal.emitirNotaFiscal({
      vendaId: 'v1',
      clienteNome: 'Cliente',
      clienteCpfCnpj: null,
      itens: [],
      valorTotal: 100,
    })
    expect(resultado.ok).toBe(false)
    expect(resultado.dados).toBeNull()
    expect(resultado.erro).toMatch(/não está configurad/i)
  })

  it('cancelarNotaFiscal e consultarStatus também retornam não configurado', async () => {
    const cancelamento = await providers.fiscal.cancelarNotaFiscal('chave', 'motivo')
    const status = await providers.fiscal.consultarStatus('chave')
    expect(cancelamento.ok).toBe(false)
    expect(status.ok).toBe(false)
  })

  it('consultarCpf retorna não configurado', async () => {
    const resultado = await providers.bureauCpf.consultarCpf('12345678900')
    expect(resultado.ok).toBe(false)
    expect(resultado.erro).toMatch(/não está configurad/i)
  })

  it('verificarImei retorna não configurado', async () => {
    const resultado = await providers.imeiRestricao.verificarImei('352562041506190')
    expect(resultado.ok).toBe(false)
    expect(resultado.erro).toMatch(/não está configurad/i)
  })

  it('PROVIDERS_INFO documenta os 3 providers esperados', () => {
    expect(PROVIDERS_INFO).toHaveLength(3)
    expect(PROVIDERS_INFO.map((p) => p.chave).sort()).toEqual(
      ['bureauCpf', 'fiscal', 'imeiRestricao'].sort(),
    )
  })
})
