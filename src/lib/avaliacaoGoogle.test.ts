import { describe, expect, it } from 'vitest'
import { linkAvaliacaoValido, linkPedirAvaliacao, mensagemPedirAvaliacao, nomeDoAparelhoParaCliente } from './avaliacaoGoogle'

describe('avaliação no Google', () => {
  it('aceita só link https do Google (mesma regra do banco)', () => {
    for (const bom of ['https://g.page/r/CQx1abc/review', 'https://search.google.com/local/writereview?placeid=ChIJ', 'https://maps.app.goo.gl/AbC', 'https://www.google.com.br/maps', '  https://g.page/r/x/review  '])
      expect(linkAvaliacaoValido(bom), bom).toBe(true)
    for (const ruim of ['http://g.page/r/x', 'https://g.page.golpe.com/r', 'https://evil.com/?u=https://g.page', 'javascript:alert(1)', 'https://g.page/r/a b', 'g.page/r/abc', '', `https://g.page/${'x'.repeat(600)}`])
      expect(linkAvaliacaoValido(ruim), ruim).toBe(false)
  })

  it('nome do aparelho do jeito que o cliente escreve', () => {
    expect(nomeDoAparelhoParaCliente('IPHONE 14 PRO MAX')).toBe('iPhone 14 Pro Max')
    expect(nomeDoAparelhoParaCliente('IPHONE 13 128GB')).toBe('iPhone 13 128GB')
    expect(nomeDoAparelhoParaCliente('iPhone 15 Pro')).toBe('iPhone 15 Pro')
  })

  it('mensagem curta, com o primeiro nome e o link', () => {
    expect(mensagemPedirAvaliacao({ cliente: 'Ana Paula Souza', aparelho: 'IPHONE 14', link: 'https://g.page/r/x/review' })).toBe(
      'Oi, Ana! Tá tudo certo com o iPhone 14? Se puder, deixa uma avaliação da loja no Google, me ajuda muito: https://g.page/r/x/review',
    )
    expect(mensagemPedirAvaliacao({ link: 'https://g.page/r/x/review' })).toBe(
      'Oi! Tá tudo certo com o aparelho? Se puder, deixa uma avaliação da loja no Google, me ajuda muito: https://g.page/r/x/review',
    )
  })

  it('WhatsApp com o número do cliente (com 55) ou sem número', () => {
    expect(linkPedirAvaliacao({ cliente: 'Ana', contato: '(99) 98123-4567', aparelho: 'IPHONE 14', link: 'https://g.page/r/x' }).startsWith('https://wa.me/5599981234567?text=Oi%2C%20Ana!')).toBe(true)
    expect(linkPedirAvaliacao({ cliente: 'Ana', contato: 'ana@email.com', link: 'https://g.page/r/x' }).startsWith('https://wa.me/?text=')).toBe(true)
  })
})
