// Nota fiscal da Loja: o Comprovante de Venda da PhoneItz gerado direto na plataforma (pedido do Pedro,
// 25/12/2026: "quando eu preencher tudo aqui, você vai me dar a nota fiscal com base naquele modelo daquela
// conversa"; "quando eu escolher o modelo, preencha com o que a plataforma já tem"; "quero escolher outras
// formas de pagamento (Pix, cartão, troca)"; "quero editar o valor").
// Segue o modelo do "Gerador - Comprovante de Venda" (versão 2.1): mesmos campos, mesmas validações
// (CPF opcional, IMEI e CPF com dígito verificador, uma data só, seminovo com bateria) e o mesmo texto.
// Não é nota fiscal oficial: o documento diz "Documento sem valor fiscal. Este comprovante não é nota fiscal."

import { cpfValido, formatarCpf, imeiValido, modeloDoAparelho, soDigitos, type DadosVendaComprovante } from './integracoes'

/** Dados fixos do vendedor (decisão do Pedro em 07/12/2026: sem o CPF dele no comprovante). */
export const VENDEDOR = { nome: 'Pedro Augusto', whatsapp: '99981397278', instagram: '@phoneitz_' } as const

export type FormaPagamento = 'pix' | 'dinheiro' | 'cartao_credito' | 'cartao_debito' | 'link_pagamento' | 'transferencia' | 'boleto' | 'troca'

export const FORMAS_PAGAMENTO: { id: FormaPagamento; rotulo: string }[] = [
  { id: 'pix', rotulo: 'Pix' },
  { id: 'dinheiro', rotulo: 'Dinheiro' },
  { id: 'cartao_credito', rotulo: 'Cartão de crédito' },
  { id: 'cartao_debito', rotulo: 'Cartão de débito' },
  { id: 'link_pagamento', rotulo: 'Link de pagamento' },
  { id: 'transferencia', rotulo: 'Transferência' },
  { id: 'boleto', rotulo: 'Boleto' },
  { id: 'troca', rotulo: 'Troca' },
]

/** Formas que podem ser parceladas (cartão de crédito na maquininha ou pelo link). */
export const FORMAS_PARCELADAS: FormaPagamento[] = ['cartao_credito', 'link_pagamento']

export interface NotaForm {
  nome: string
  cpf: string
  telefone: string
  /** DD/MM/AAAA: a data da venda é a única data do documento. */
  data: string
  modelo: string
  capacidade: string
  cor: string
  lacrado: boolean
  marcas: string
  bateria: string
  imei1: string
  imei2: string
  acompanha: string
  valorCentavos: number
  formas: FormaPagamento[]
  parcelas: number
  trocaAparelho: string
  trocaValorCentavos: number
  observacoes: string
}

/** Os campos que vão para o banco e para o PDF (os nomes do gerador do projeto). */
export interface DadosNota {
  numero: string
  data_venda: string
  vendedor_nome: string
  vendedor_whatsapp: string
  instagram: string
  cliente_nome: string
  cliente_cpf: string
  cliente_telefone: string
  modelo: string
  capacidade: string
  cor: string
  estado: string
  bateria: string
  imei1: string
  imei2: string
  acompanha: string
  valor_centavos: number
  forma_pagamento: string
  parcelas: string
  observacoes: string
}

export interface AnuncioDaNota {
  detalhe_estado: string | null
  acompanha: string[] | null
  cor: string | null
  capacidade_gb: number | null
  bateria_saude: number | null
  modelo_nome?: string | null
}

const reais = (centavos: number) => (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\u00a0/g, ' ')
const capacidade = (gb: number | null | undefined) => (!gb ? '' : gb >= 1024 && gb % 1024 === 0 ? `${gb / 1024} TB` : `${gb} GB`)
const dataBr = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso
}
const primeiraMaiuscula = (t: string) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t)

/** "cabo, película e capa" a partir da lista do anúncio. */
export function textoAcompanha(itens: string[] | null | undefined): string {
  const lista = (itens ?? []).map((i) => i.trim()).filter(Boolean)
  if (!lista.length) return ''
  const minusculas = lista.map((i, n) => (n === 0 ? primeiraMaiuscula(i) : i.charAt(0).toLowerCase() + i.slice(1)))
  return minusculas.length === 1 ? minusculas[0]! : `${minusculas.slice(0, -1).join(', ')} e ${minusculas.at(-1)}`
}

const FORMA_DA_VENDA: Record<string, FormaPagamento | undefined> = { pix: 'pix', dinheiro: 'dinheiro', cartao_credito: 'cartao_credito', cartao_debito: 'cartao_debito', boleto: 'boleto' }

/**
 * Preenche a nota com tudo que a plataforma já tem: venda, cliente, cadastro do aparelho e anúncio da Loja.
 * `ultimoAcompanha` é o que foi usado na última nota (o que acompanha quase sempre é igual).
 */
export function notaDaVenda(
  venda: DadosVendaComprovante,
  cliente?: { nome: string; cpf: string | null; contato: string | null } | null,
  anuncio?: AnuncioDaNota | null,
  ultimoAcompanha = '',
): NotaForm {
  const item = venda.itens.find((i) => i.aparelho)
  const a = item?.aparelho ?? null
  const lacrado = a?.condicao === 'novo'
  const formas = [...new Set(venda.pagamentos.map((p) => FORMA_DA_VENDA[p.forma]).filter((f): f is FormaPagamento => !!f))]
  if (venda.tradeIn && !formas.includes('troca')) formas.push('troca')
  const cartao = venda.pagamentos.find((p) => p.forma === 'cartao_credito')
  const modelo = a ? modeloDoAparelho(a) : ''
  const bateria = a?.bateria_saude ?? anuncio?.bateria_saude ?? null
  return {
    nome: (cliente?.nome ?? venda.cliente_nome ?? '').trim(),
    cpf: cliente?.cpf ? formatarCpf(cliente.cpf) : '',
    telefone: (cliente?.contato ?? venda.cliente_contato ?? '').trim(),
    data: dataBr(venda.data_venda),
    modelo: /i\s*phone/i.test(modelo) ? modelo : anuncio?.modelo_nome || modelo,
    capacidade: capacidade(a?.capacidade_gb ?? anuncio?.capacidade_gb),
    cor: primeiraMaiuscula(((a?.cor || anuncio?.cor) ?? '').trim()),
    lacrado,
    marcas: lacrado ? '' : (anuncio?.detalhe_estado ?? '').trim(),
    bateria: lacrado || bateria == null ? '' : String(bateria),
    imei1: soDigitos(a?.imei ?? ''),
    imei2: soDigitos(a?.imei2 ?? ''),
    acompanha: textoAcompanha(anuncio?.acompanha) || ultimoAcompanha,
    valorCentavos: item ? Math.round(Number(item.preco_unitario) * Number(item.quantidade) * 100) : 0,
    formas: formas.length ? formas : [],
    parcelas: cartao ? Math.max(1, cartao.parcelas) : 1,
    trocaAparelho: venda.tradeIn?.aparelho_recebido?.nome ?? '',
    trocaValorCentavos: venda.tradeIn ? Math.round(Number(venda.tradeIn.valor_avaliacao) * 100) : 0,
    observacoes: '',
  }
}

export function textoFormas(f: NotaForm): string {
  return FORMAS_PAGAMENTO.filter((x) => f.formas.includes(x.id))
    .map((x) => x.rotulo)
    .join(' + ')
}

export function textoParcelas(f: NotaForm): string {
  const onde = f.formas.includes('cartao_credito') ? 'no cartão de crédito' : f.formas.includes('link_pagamento') ? 'no link de pagamento' : ''
  if (!onde) return ''
  return f.parcelas > 1 ? `${f.parcelas}x ${onde}` : `À vista ${onde}`
}

export function textoEstado(f: NotaForm): string {
  if (f.lacrado) return 'Lacrado'
  const marcas = f.marcas.trim().replace(/\.$/, '')
  return marcas ? `Seminovo, ${marcas.charAt(0).toLowerCase()}${marcas.slice(1)}` : 'Seminovo'
}

export function textoObservacoes(f: NotaForm): string {
  const partes: string[] = []
  if (f.formas.includes('troca') && (f.trocaAparelho.trim() || f.trocaValorCentavos > 0)) {
    const nome = f.trocaAparelho.trim() || 'aparelho'
    partes.push(f.trocaValorCentavos > 0 ? `Aparelho recebido na troca: ${nome}, avaliado em ${reais(f.trocaValorCentavos)}.` : `Aparelho recebido na troca: ${nome}.`)
  }
  const livre = f.observacoes.trim()
  if (livre) partes.push(/[.!?]$/.test(livre) ? livre : `${livre}.`)
  return partes.join(' ')
}

/** O que falta ou está errado, na mesma régua do gerador (ele recusa o que não bate). */
export function problemasDaNota(f: NotaForm): string[] {
  const p: string[] = []
  if (f.nome.trim().split(/\s+/).filter(Boolean).length < 2) p.push('o nome completo do cliente')
  if (f.cpf.trim() && !cpfValido(f.cpf)) p.push('o CPF (o dígito não confere)')
  if (!/^\d{2}\/\d{2}\/\d{4}$/.test(f.data.trim()) || !dataValida(f.data.trim())) p.push('a data da venda (DD/MM/AAAA)')
  if (!f.modelo.trim()) p.push('o modelo')
  if (!f.capacidade.trim()) p.push('a capacidade')
  if (!f.cor.trim()) p.push('a cor')
  if (!soDigitos(f.imei1)) p.push('o IMEI 1')
  else if (!imeiValido(f.imei1)) p.push('o IMEI 1 (o dígito não confere)')
  if (soDigitos(f.imei2) && !imeiValido(f.imei2)) p.push('o IMEI 2 (o dígito não confere)')
  if (!f.lacrado) {
    const b = Number(f.bateria)
    if (!f.bateria.trim()) p.push('a saúde da bateria')
    else if (!Number.isInteger(b) || b < 1 || b > 100) p.push('a saúde da bateria (de 1 a 100)')
    if (!f.marcas.trim()) p.push('o detalhe das marcas')
  }
  if (!f.acompanha.trim()) p.push('o que acompanha')
  if (!(f.valorCentavos > 0)) p.push('o valor')
  if (!f.formas.length) p.push('a forma de pagamento')
  if (f.formas.includes('troca') && !f.trocaAparelho.trim()) p.push('o aparelho recebido na troca')
  return p
}

function dataValida(br: string): boolean {
  const [d, m, a] = br.split('/').map(Number)
  if (!d || !m || !a) return false
  const x = new Date(Date.UTC(a, m - 1, d))
  return x.getUTCFullYear() === a && x.getUTCMonth() === m - 1 && x.getUTCDate() === d
}

/** Monta os dados no formato do gerador (o número vem do banco, na hora de emitir). */
export function dadosDaNota(f: NotaForm, numero = ''): DadosNota {
  return {
    numero,
    data_venda: f.data.trim(),
    vendedor_nome: VENDEDOR.nome,
    vendedor_whatsapp: VENDEDOR.whatsapp,
    instagram: VENDEDOR.instagram,
    cliente_nome: f.nome.trim().replace(/\s+/g, ' '),
    cliente_cpf: soDigitos(f.cpf),
    cliente_telefone: soDigitos(f.telefone),
    modelo: f.modelo.trim(),
    capacidade: f.capacidade.trim(),
    cor: f.cor.trim(),
    estado: textoEstado(f),
    bateria: f.lacrado ? '' : String(Number(f.bateria) || ''),
    imei1: soDigitos(f.imei1),
    imei2: soDigitos(f.imei2),
    acompanha: f.acompanha.trim(),
    valor_centavos: f.valorCentavos,
    forma_pagamento: textoFormas(f),
    parcelas: textoParcelas(f),
    observacoes: textoObservacoes(f),
  }
}

// ---------------------------------------------------------------- formatação do documento
export function fmtReal(centavos: number): string {
  const r = Math.floor(centavos / 100)
  const c = centavos % 100
  return `R$ ${r.toLocaleString('pt-BR')},${String(c).padStart(2, '0')}`
}
export function fmtCpf(c: string): string {
  const d = soDigitos(c)
  return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : d
}
export function cpfMascara(c: string): string {
  const d = soDigitos(c)
  return `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**`
}
export function fmtFone(f: string): string {
  let d = soDigitos(f)
  if (d.startsWith('55') && (d.length === 12 || d.length === 13)) d = d.slice(2)
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return d
}
export function fmtImei(i: string): string {
  const d = soDigitos(i)
  return d.length === 15 ? `${d.slice(0, 2)} ${d.slice(2, 8)} ${d.slice(8, 14)} ${d.slice(14)}` : d
}
/** Maiúsculas, sem acento e sem espaço repetido (igual à função normal() do gerador). */
export function normalTexto(s: string): string {
  return s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim()
}

/** Linha de segurança do topo e do rodapé (texto miúdo com os dados principais). */
export function linhaSeguranca(d: DadosNota, codigo: string): string {
  const cpf = soDigitos(d.cliente_cpf) ? `CPF ${cpfMascara(d.cliente_cpf)}` : 'SEM CPF'
  return `PHONEITZ · ORIGINAL ${d.numero} · ${d.data_venda} · ${normalTexto(d.cliente_nome)} · ${cpf} · ${normalTexto(d.modelo)} ${normalTexto(d.capacidade)} · IMEI ${soDigitos(d.imei1)} · ${fmtReal(d.valor_centavos)} · ${codigo} · `
}

export function nomeDoArquivo(d: DadosNota): string {
  const cliente = d.cliente_nome.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9 ]/g, '').trim()
  return `Comprovante ${d.numero} - ${cliente}.pdf`
}

export function linkConferencia(d: DadosNota, codigo: string): string {
  let wa = soDigitos(d.vendedor_whatsapp)
  if (!wa.startsWith('55')) wa = `55${wa}`
  return `https://wa.me/${wa}?text=${encodeURIComponent(`Quero conferir o comprovante ${d.numero}, código ${codigo}`)}`
}
