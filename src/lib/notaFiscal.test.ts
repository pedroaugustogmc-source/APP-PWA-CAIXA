import { describe, expect, it } from 'vitest'
import { dadosDaNota, fmtImei, fmtReal, linhaSeguranca, nomeDoArquivo, notaDaVenda, problemasDaNota, textoAcompanha, textoEstado, textoFormas, textoObservacoes, textoParcelas, type NotaForm } from './notaFiscal'
import type { DadosVendaComprovante } from './integracoes'

const venda = (extra: Partial<DadosVendaComprovante> = {}): DadosVendaComprovante => ({
  data_venda: '2026-11-25',
  cliente_nome: 'João Victor',
  cliente_contato: null,
  itens: [{ preco_unitario: 2000, quantidade: 1, aparelho: { nome: 'IPHONE 14', modelo: 'Normal', capacidade_gb: 128, cor: 'preto', condicao: 'seminovo', bateria_saude: 86, imei: null, imei2: null } }],
  pagamentos: [{ forma: 'dinheiro', valor: 2000, parcelas: 1 }],
  tradeIn: null,
  ...extra,
})

describe('nota fiscal: preenche com o que a plataforma tem', () => {
  it('venda, cliente e anúncio da Loja', () => {
    const f = notaDaVenda(venda(), { nome: 'João Victor Ávila', cpf: '52998224725', contato: '(99) 99123-4567' }, { detalhe_estado: 'Risquinho leve na lateral', acompanha: ['Cabo', 'Película'], cor: 'Preto', capacidade_gb: 128, bateria_saude: 86, modelo_nome: 'iPhone 14' })
    expect(f).toMatchObject({ nome: 'João Victor Ávila', cpf: '529.982.247-25', telefone: '(99) 99123-4567', data: '25/11/2026', modelo: 'iPhone 14', capacidade: '128 GB', cor: 'Preto', lacrado: false, marcas: 'Risquinho leve na lateral', bateria: '86', acompanha: 'Cabo e película', valorCentavos: 200000, formas: ['dinheiro'], parcelas: 1 })
  })
  it('sem anúncio usa o que acompanhou na última nota; troca e cartão vêm da venda', () => {
    const f = notaDaVenda(
      venda({ pagamentos: [{ forma: 'pix', valor: 1000, parcelas: 1 }, { forma: 'cartao_credito', valor: 500, parcelas: 6 }], tradeIn: { valor_avaliacao: 900, aparelho_recebido: { nome: 'iPhone 11 64 GB' } } }),
      null,
      null,
      'Cabo, película e capa',
    )
    expect(f.acompanha).toBe('Cabo, película e capa')
    expect(f.formas).toEqual(['pix', 'cartao_credito', 'troca'])
    expect(f.parcelas).toBe(6)
    expect(f.trocaAparelho).toBe('iPhone 11 64 GB')
    expect(f.trocaValorCentavos).toBe(90000)
    expect(textoFormas(f)).toBe('Pix + Cartão de crédito + Troca')
    expect(textoParcelas(f)).toBe('6x no cartão de crédito')
    expect(textoObservacoes(f)).toBe('Aparelho recebido na troca: iPhone 11 64 GB, avaliado em R$ 900,00.')
  })
  it('lacrado não pede bateria nem marcas', () => {
    const v = venda()
    v.itens[0]!.aparelho!.condicao = 'novo'
    const f = notaDaVenda(v, null, null)
    expect(f.lacrado).toBe(true)
    expect(textoEstado(f)).toBe('Lacrado')
    expect(problemasDaNota({ ...f, nome: 'Ana Lima', imei1: '356938035643809', acompanha: 'Caixa' })).toEqual([])
  })
  it('outras formas: link de pagamento parcelado, transferência e boleto', () => {
    const f = notaDaVenda(venda(), null, null)
    const link = { ...f, formas: ['link_pagamento' as const], parcelas: 10 }
    expect(textoFormas(link)).toBe('Link de pagamento')
    expect(textoParcelas(link)).toBe('10x no link de pagamento')
    expect(textoParcelas({ ...link, parcelas: 1 })).toBe('À vista no link de pagamento')
    const varias = { ...f, formas: ['transferencia' as const, 'boleto' as const] }
    expect(textoFormas(varias)).toBe('Transferência + Boleto')
    expect(textoParcelas(varias)).toBe('')
    // crédito e link juntos: a parcela é do cartão de crédito
    expect(textoParcelas({ ...f, formas: ['cartao_credito', 'link_pagamento'], parcelas: 3 })).toBe('3x no cartão de crédito')
  })
  it('lista do anúncio em texto', () => {
    expect(textoAcompanha(['cabo', 'Película', 'capa'])).toBe('Cabo, película e capa')
    expect(textoAcompanha([])).toBe('')
  })
})

describe('nota fiscal: as regras do gerador', () => {
  const base = (): NotaForm => ({ ...notaDaVenda(venda(), null, null), nome: 'João Victor Ávila', imei1: '356938035643809', marcas: 'tela sem marcas', acompanha: 'Cabo' })
  it('completa passa', () => {
    expect(problemasDaNota(base())).toEqual([])
  })
  it('recusa o que o gerador recusa', () => {
    expect(problemasDaNota({ ...base(), nome: 'João' })).toContain('o nome completo do cliente')
    expect(problemasDaNota({ ...base(), cpf: '111.111.111-11' })).toContain('o CPF (o dígito não confere)')
    expect(problemasDaNota({ ...base(), imei1: '356938035643808' })).toContain('o IMEI 1 (o dígito não confere)')
    expect(problemasDaNota({ ...base(), imei1: '' })).toContain('o IMEI 1')
    expect(problemasDaNota({ ...base(), bateria: '' })).toContain('a saúde da bateria')
    expect(problemasDaNota({ ...base(), bateria: '120' })).toContain('a saúde da bateria (de 1 a 100)')
    expect(problemasDaNota({ ...base(), data: '31/02/2026' })).toContain('a data da venda (DD/MM/AAAA)')
    expect(problemasDaNota({ ...base(), valorCentavos: 0 })).toContain('o valor')
    expect(problemasDaNota({ ...base(), formas: [] })).toContain('a forma de pagamento')
    expect(problemasDaNota({ ...base(), formas: ['troca'], trocaAparelho: '' })).toContain('o aparelho recebido na troca')
  })
  it('valor editado e forma escolhida vão para os dados do documento', () => {
    const d = dadosDaNota({ ...base(), valorCentavos: 195000, formas: ['pix', 'troca'], trocaAparelho: 'iPhone 11', trocaValorCentavos: 80000, observacoes: 'cliente pediu nota' }, 'PZ-0001')
    expect(d).toMatchObject({ numero: 'PZ-0001', valor_centavos: 195000, forma_pagamento: 'Pix + Troca', parcelas: '', estado: 'Seminovo, tela sem marcas', bateria: '86', cliente_cpf: '', vendedor_nome: 'Pedro Augusto' })
    expect(d.observacoes).toBe('Aparelho recebido na troca: iPhone 11, avaliado em R$ 800,00. cliente pediu nota.')
    expect(d).not.toHaveProperty('vendedor_cpf')
    expect(d).not.toHaveProperty('data_consulta_imei')
  })
  it('formatação do documento', () => {
    expect(fmtReal(239000)).toBe('R$ 2.390,00')
    expect(fmtImei('356938035643809')).toBe('35 693803 564380 9')
    const d = dadosDaNota(base(), 'PZ-0007')
    expect(linhaSeguranca(d, 'ABCD-EFGH-IJKL')).toBe('PHONEITZ · ORIGINAL PZ-0007 · 25/11/2026 · JOAO VICTOR AVILA · SEM CPF · IPHONE 14 128 GB · IMEI 356938035643809 · R$ 2.000,00 · ABCD-EFGH-IJKL · ')
    expect(nomeDoArquivo(d)).toBe('Comprovante PZ-0007 - Joao Victor Avila.pdf')
  })
})
