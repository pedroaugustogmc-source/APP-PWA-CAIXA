// Integrações extras que funcionam sem contratar nenhum serviço pago.
// Regras puras (sem tela), testadas em integracoes.test.ts.

/** Consulta oficial de aparelho impedido (Anatel / ABR Telecom). */
export const LINK_CONSULTA_IMEI = 'https://www.consultaaparelhoimpedido.com.br/public-web/welcome'

/** Comprovante de situação cadastral do CPF na Receita Federal (pede também a data de nascimento). */
export const LINK_CONSULTA_CPF = 'https://servicos.receita.fazenda.gov.br/servicos/cpf/consultasituacao/consultapublica.asp'

export function soDigitos(valor: string): string {
  return valor.replace(/\D/g, '')
}

/** IMEI tem 15 dígitos e o último confere os outros (Luhn). Pega a maioria dos erros de digitação. */
export function imeiValido(valor: string): boolean {
  const d = soDigitos(valor)
  if (d.length !== 15) return false
  let soma = 0
  for (let i = 0; i < 15; i++) {
    let n = Number(d[i])
    if (i % 2 === 1) {
      n *= 2
      if (n > 9) n -= 9
    }
    soma += n
  }
  return soma % 10 === 0
}

/** CPF com os dois dígitos verificadores certos (e não aquele com todos os números iguais). */
export function cpfValido(valor: string): boolean {
  const d = soDigitos(valor)
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false
  const digito = (ate: number) => {
    let soma = 0
    for (let i = 0; i < ate; i++) soma += Number(d[i]) * (ate + 1 - i)
    const resto = (soma * 10) % 11
    return resto === 10 ? 0 : resto
  }
  return digito(9) === Number(d[9]) && digito(10) === Number(d[10])
}

export function formatarCpf(valor: string): string {
  const d = soDigitos(valor).slice(0, 11)
  return d
    .replace(/^(\d{3})(\d)/, '$1.$2')
    .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1-$2')
}

/* ---------- Comprovante de venda (feito na conversa "NOTA FISCAL" do projeto) ---------- */

/** Conversa do projeto que gera o Comprovante de Venda em PDF assinado. */
export const LINK_CONVERSA_COMPROVANTE = 'https://claude.ai/chat/68872216-6fea-4d53-ad78-8c7eadccb834'

const FORMAS: Record<string, string> = {
  dinheiro: 'Dinheiro',
  pix: 'Pix',
  cartao_debito: 'Cartão de débito',
  cartao_credito: 'Cartão de crédito',
  boleto: 'Boleto',
  financiamento: 'Financiamento',
  outro: 'Outro',
}

function reais(valor: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valor).replace(/\u00a0/g, ' ')
}

function dataBr(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso
}

function capacidade(gb: number | null | undefined): string {
  if (!gb) return ''
  return gb >= 1024 && gb % 1024 === 0 ? `${gb / 1024} TB` : `${gb} GB`
}

export interface DadosVendaComprovante {
  data_venda: string
  cliente_nome: string | null
  cliente_contato: string | null
  itens: {
    preco_unitario: number
    quantidade: number
    aparelho?: {
      modelo: string
      capacidade_gb: number | null
      cor: string | null
      condicao: string
      bateria_saude: number | null
      imei: string | null
      imei2: string | null
    } | null
  }[]
  pagamentos: { forma: string; valor: number; parcelas: number }[]
  tradeIn?: { valor_avaliacao: number; aparelho_recebido?: { nome: string } | null } | null
}

export interface ResultadoComprovante {
  texto: string
  /** O que ainda precisa ser completado à mão antes de mandar na conversa. */
  falta: string[]
}

/**
 * Lista de dados no formato exato do "Modelo - Dados do Comprovante" do projeto,
 * já preenchida com o que a venda tem. O que falta fica em branco e aparece na lista `falta`.
 */
export function dadosDoComprovante(
  venda: DadosVendaComprovante,
  cliente?: { nome: string; cpf: string | null; contato: string | null } | null,
): ResultadoComprovante {
  const item = venda.itens.find((i) => i.aparelho)
  const a = item?.aparelho ?? null
  const nome = (cliente?.nome ?? venda.cliente_nome ?? '').trim()
  const cpf = cliente?.cpf ? formatarCpf(cliente.cpf) : ''
  const telefone = (cliente?.contato ?? venda.cliente_contato ?? '').trim()
  const lacrado = a?.condicao === 'novo'
  const estado = !a ? '' : lacrado ? 'lacrado' : 'seminovo (detalhe das marcas: )'
  const bateria = a && !lacrado && a.bateria_saude != null ? `${a.bateria_saude}%` : ''
  const valor = item ? reais(Number(item.preco_unitario) * Number(item.quantidade)) : ''
  const formas = [...new Set(venda.pagamentos.map((p) => FORMAS[p.forma] ?? p.forma))]
  const cartao = venda.pagamentos.find((p) => p.forma === 'cartao_credito')
  const parcelas = cartao ? `${Math.max(1, cartao.parcelas)}x` : ''
  const troca = venda.tradeIn
    ? `Aparelho recebido na troca: ${venda.tradeIn.aparelho_recebido?.nome ?? 'aparelho'}, avaliado em ${reais(Number(venda.tradeIn.valor_avaliacao))}.`
    : ''

  const linhas = [
    'COMPROVANTE',
    `Cliente – nome completo: ${nome}`,
    `Cliente – CPF: ${cpf}`,
    `Cliente – telefone (opcional): ${telefone}`,
    `Data da venda: ${dataBr(venda.data_venda)}`,
    '',
    `Modelo: ${a?.modelo ?? ''}`,
    `Capacidade: ${capacidade(a?.capacidade_gb)}`,
    `Cor: ${a?.cor ?? ''}`,
    `Estado (seminovo ou lacrado + detalhe das marcas): ${estado}`,
    `Saúde da bateria (só seminovo): ${bateria}`,
    `IMEI 1: ${a?.imei ?? ''}`,
    `IMEI 2 (se tiver): ${a?.imei2 ?? ''}`,
    'Acompanha (cabo, película, capa...): ',
    '',
    `Valor: ${valor}`,
    `Forma de pagamento (Pix, cartão, dinheiro): ${formas.join(' + ')}`,
    `Parcelas (se for cartão): ${parcelas}`,
    `Observações (opcional): ${troca}`,
  ]

  const falta: string[] = []
  if (nome.split(/\s+/).filter(Boolean).length < 2) falta.push('nome completo do cliente')
  if (!cpf) falta.push('CPF do cliente')
  if (!a) falta.push('aparelho (essa venda não tem aparelho)')
  else {
    if (!a.cor) falta.push('cor')
    if (!a.imei) falta.push('IMEI 1')
    if (!lacrado) falta.push('detalhe das marcas')
    if (!lacrado && a.bateria_saude == null) falta.push('saúde da bateria')
  }
  falta.push('o que acompanha')
  return { texto: linhas.join('\n'), falta }
}
