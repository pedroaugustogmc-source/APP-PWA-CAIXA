import { describe, expect, it } from 'vitest'
import {
  cpfValido,
  dadosDoComprovante,
  camposDoComprovante,
  textoDoComprovante,
  faltaNoComprovante,
  modeloDoAparelho,
  formatarCpf,
  imeiValido,
} from './integracoes'

describe('IMEI', () => {
  it('aceita IMEI com dígito verificador certo, com ou sem espaços', () => {
    expect(imeiValido('490154203237518')).toBe(true)
    expect(imeiValido('49 015420 323751 8')).toBe(true)
  })
  it('recusa dígito errado, tamanho errado e vazio', () => {
    expect(imeiValido('490154203237519')).toBe(false)
    expect(imeiValido('49015420323751')).toBe(false)
    expect(imeiValido('')).toBe(false)
  })
})

describe('CPF', () => {
  it('confere os dígitos verificadores', () => {
    expect(cpfValido('529.982.247-25')).toBe(true)
    expect(cpfValido('52998224725')).toBe(true)
    expect(cpfValido('529.982.247-26')).toBe(false)
    expect(cpfValido('111.111.111-11')).toBe(false)
    expect(cpfValido('123')).toBe(false)
  })
  it('formata enquanto digita', () => {
    expect(formatarCpf('52998224725')).toBe('529.982.247-25')
    expect(formatarCpf('5299')).toBe('529.9')
    expect(formatarCpf('529982')).toBe('529.982')
    expect(formatarCpf('5299822')).toBe('529.982.2')
  })
})

describe('comprovante de venda', () => {
  const venda = {
    data_venda: '2026-12-10',
    cliente_nome: 'João Victor Silva',
    cliente_contato: '(99) 99123-4567',
    itens: [
      { preco_unitario: 2050, quantidade: 1, aparelho: { modelo: 'iPhone 14', capacidade_gb: 128, cor: 'Preto', condicao: 'seminovo', bateria_saude: 86, imei: '490154203237518', imei2: null } },
    ],
    pagamentos: [{ forma: 'cartao_credito', valor: 2050, parcelas: 10 }],
    tradeIn: null,
  }
  it('segue o formato do modelo do projeto, já preenchido', () => {
    const { texto, falta } = dadosDoComprovante(venda, { nome: 'João Victor Silva', cpf: '52998224725', contato: '(99) 99123-4567' })
    expect(texto.split('\n')[0]).toBe('COMPROVANTE')
    expect(texto).toContain('Cliente – nome completo: João Victor Silva')
    expect(texto).toContain('Cliente – CPF (opcional): 529.982.247-25')
    expect(texto).toContain('Data da venda: 10/12/2026')
    expect(texto).toContain('Capacidade: 128 GB')
    expect(texto).toContain('Saúde da bateria (só seminovo): 86%')
    expect(texto).toContain('IMEI 1: 490154203237518')
    expect(texto).toContain('Valor: R$ 2.050,00')
    expect(texto).toContain('Forma de pagamento (Pix, cartão, dinheiro): Cartão de crédito')
    expect(texto).toContain('Parcelas (se for cartão): 10x')
    expect(falta).toEqual(['detalhe das marcas', 'o que acompanha'])
    expect(texto.toLowerCase()).not.toContain('nota fiscal')
  })
  it('sem CPF e com troca: CPF não é cobrado e a troca vai nas observações', () => {
    const { texto, falta } = dadosDoComprovante({
      ...venda,
      cliente_nome: 'Santiego',
      itens: [{ ...venda.itens[0]!, aparelho: { ...venda.itens[0]!.aparelho, condicao: 'novo', bateria_saude: null, capacidade_gb: 1024 } }],
      pagamentos: [{ forma: 'pix', valor: 1000, parcelas: 1 }, { forma: 'dinheiro', valor: 50, parcelas: 1 }],
      tradeIn: { valor_avaliacao: 1000, aparelho_recebido: { nome: 'iPhone 11' } },
    })
    expect(falta).toContain('nome completo do cliente')
    expect(falta).not.toContain('CPF do cliente')
    expect(texto).toContain('Cliente – CPF (opcional): \n')
    expect(texto).toContain('Estado (seminovo ou lacrado + detalhe das marcas): lacrado')
    expect(texto).toContain('Capacidade: 1 TB')
    expect(texto).toContain('Saúde da bateria (só seminovo): \n')
    expect(texto).toContain('Pix + Dinheiro')
    expect(texto).toContain('Observações (opcional): Aparelho recebido na troca: iPhone 11, avaliado em R$ 1.000,00.')
  })
  it('título de cada linha é fixo; dado do registro não some; só dá para acrescentar', () => {
    const c = camposDoComprovante({ ...venda, cliente_nome: 'João' })
    const nome = c.campos.find((x) => x.chave === 'nome')!
    const imei = c.campos.find((x) => x.chave === 'imei1')!
    expect(nome.modo).toBe('acrescentar')
    expect(imei.modo).toBe('fixo')
    const texto = textoDoComprovante(c, { nome: 'Victor Silva', imei1: '000', marcas: 'risco leve na lateral', acompanha: 'cabo e capa' })
    expect(texto).toContain('Cliente – nome completo: João Victor Silva')
    expect(texto).toContain('IMEI 1: 490154203237518')
    expect(texto).toContain('Estado (seminovo ou lacrado + detalhe das marcas): seminovo (detalhe das marcas: risco leve na lateral)')
    expect(texto).toContain('Acompanha (carregador, película, capa...): cabo e capa')
    expect(faltaNoComprovante(c, { nome: 'Victor Silva', marcas: 'ok', acompanha: 'cabo' })).toEqual([])
    // mesmo sem acréscimo, o nome do registro continua lá
    expect(textoDoComprovante(c, { nome: '' })).toContain('Cliente – nome completo: João')
  })
  it('modelo sai com o nome do iPhone, não só a versão', () => {
    expect(modeloDoAparelho({ nome: 'iPhone 13 Preto', modelo: 'Normal' })).toBe('iPhone 13')
    expect(modeloDoAparelho({ nome: 'IPHONE 14', modelo: 'Pro Max' })).toBe('iPhone 14 Pro Max')
    expect(modeloDoAparelho({ nome: 'iPhone 15 Azul', modelo: '' })).toBe('iPhone 15')
    expect(modeloDoAparelho({ nome: 'qualquer', modelo: 'iPhone 12 Mini' })).toBe('iPhone 12 Mini')
    expect(modeloDoAparelho({ nome: 'iphone se 3ª', modelo: 'Normal' })).toBe('iPhone SE')
    const c = camposDoComprovante({ ...venda, itens: [{ ...venda.itens[0]!, aparelho: { ...venda.itens[0]!.aparelho, nome: 'iPhone 13 Preto', modelo: 'Normal' } }] })
    expect(textoDoComprovante(c)).toContain('Modelo: iPhone 13\n')
  })
})
