// Integrações extras que funcionam sem contratar nenhum serviço pago.
// Regras puras (sem tela), testadas em integracoes.test.ts.

/** Consulta oficial de aparelho impedido (Anatel / ABR Telecom). */
export const LINK_CONSULTA_IMEI = 'https://www.consultaaparelhoimpedido.com.br/public-web/welcome'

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
      /** Nome do cadastro, ex.: "iPhone 13 Preto". Opcional para vendas antigas. */
      nome?: string | null
      /** Versão (Normal, Pro, Pro Max…) ou, em cadastros antigos, o modelo inteiro. */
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
 * "iPhone 13" a partir do nome e da versão do cadastro. Antes saía só a versão
 * ("Normal"), porque o cadastro novo guarda a geração no nome e a versão no modelo.
 */
export function modeloDoAparelho(a: { nome?: string | null; modelo?: string | null }): string {
  const versao = (a.modelo ?? '').trim()
  const nome = (a.nome ?? '').trim()
  const normalizar = (t: string) => t.replace(/i\s*phone/i, 'iPhone').replace(/\s+/g, ' ').replace(/\b(se|xr|xs|x)\b/gi, (m) => m.toUpperCase())
  if (/i\s*phone/i.test(versao)) return normalizar(versao)
  const linha = /i\s*phone\s*(\d{1,2}|se|xr|xs|x)\b/i.exec(nome)
  if (!linha) return [nome, versao].filter(Boolean).join(' ')
  const base = normalizar(linha[0])
  if (!versao || /^(normal|padr[aã]o|comum|base)$/i.test(versao)) return base
  return `${base} ${versao}`
}

/**
 * Como cada campo pode ser mexido na tela:
 * - fixo: veio do registro da venda e não muda (IMEI, valor, data...);
 * - acrescentar: veio do registro, não dá para apagar, só completar depois;
 * - livre: veio em branco, é para preencher.
 * O título de cada linha nunca é editável.
 */
export type ModoCampo = 'fixo' | 'acrescentar' | 'livre'

export interface CampoComprovante {
  chave:
    | 'nome' | 'cpf' | 'telefone' | 'data'
    | 'modelo' | 'capacidade' | 'cor' | 'estado' | 'marcas' | 'bateria' | 'imei1' | 'imei2' | 'acompanha'
    | 'valor' | 'forma' | 'parcelas' | 'observacoes'
  /** Título como aparece no texto do modelo do projeto. */
  rotulo: string
  /** Título curto para a tela. */
  titulo: string
  /** O que veio do registro. */
  original: string
  modo: ModoCampo
  grupo: 'cliente' | 'aparelho' | 'pagamento'
  /** Fica escondido na tela (ex.: marcas e bateria em aparelho lacrado), mas a linha continua no texto. */
  oculto?: boolean
  dica?: string
}

export interface Comprovante {
  campos: CampoComprovante[]
  lacrado: boolean
  temAparelho: boolean
}

/** Campos do comprovante no formato do "Modelo - Dados do Comprovante" do projeto. */
export function camposDoComprovante(
  venda: DadosVendaComprovante,
  cliente?: { nome: string; cpf: string | null; contato: string | null } | null,
): Comprovante {
  const item = venda.itens.find((i) => i.aparelho)
  const a = item?.aparelho ?? null
  const nome = (cliente?.nome ?? venda.cliente_nome ?? '').trim()
  const cpf = cliente?.cpf ? formatarCpf(cliente.cpf) : ''
  const telefone = (cliente?.contato ?? venda.cliente_contato ?? '').trim()
  const lacrado = a?.condicao === 'novo'
  const bateria = a && !lacrado && a.bateria_saude != null ? `${a.bateria_saude}%` : ''
  const valor = item ? reais(Number(item.preco_unitario) * Number(item.quantidade)) : ''
  const formas = [...new Set(venda.pagamentos.map((p) => FORMAS[p.forma] ?? p.forma))]
  const cartao = venda.pagamentos.find((p) => p.forma === 'cartao_credito')
  const parcelas = cartao ? `${Math.max(1, cartao.parcelas)}x` : ''
  const troca = venda.tradeIn
    ? `Aparelho recebido na troca: ${venda.tradeIn.aparelho_recebido?.nome ?? 'aparelho'}, avaliado em ${reais(Number(venda.tradeIn.valor_avaliacao))}.`
    : ''
  const modelo = a ? modeloDoAparelho(a) : ''
  const cor = (a?.cor ?? '').trim()

  // Veio preenchido: fixo (ou só acrescentar). Veio vazio: livre para preencher.
  const de = (valorOriginal: string, quandoTem: ModoCampo = 'fixo'): { original: string; modo: ModoCampo } => ({
    original: valorOriginal,
    modo: valorOriginal ? quandoTem : 'livre',
  })

  const campos: CampoComprovante[] = [
    { chave: 'nome', rotulo: 'Cliente – nome completo', titulo: 'Nome completo do cliente', grupo: 'cliente', ...de(nome, 'acrescentar'), dica: 'Nome e sobrenome' },
    { chave: 'cpf', rotulo: 'Cliente – CPF (opcional)', titulo: 'CPF (opcional)', grupo: 'cliente', ...de(cpf), dica: '000.000.000-00' },
    { chave: 'telefone', rotulo: 'Cliente – telefone (opcional)', titulo: 'Telefone (opcional)', grupo: 'cliente', ...de(telefone), dica: '(99) 99999-9999' },
    { chave: 'data', rotulo: 'Data da venda', titulo: 'Data da venda', grupo: 'cliente', ...de(dataBr(venda.data_venda)) },
    { chave: 'modelo', rotulo: 'Modelo', titulo: 'Modelo', grupo: 'aparelho', ...de(modelo), dica: 'Ex.: iPhone 13' },
    { chave: 'capacidade', rotulo: 'Capacidade', titulo: 'Capacidade', grupo: 'aparelho', ...de(capacidade(a?.capacidade_gb)), dica: 'Ex.: 128 GB' },
    { chave: 'cor', rotulo: 'Cor', titulo: 'Cor', grupo: 'aparelho', ...de(cor) },
    { chave: 'estado', rotulo: 'Estado (seminovo ou lacrado + detalhe das marcas)', titulo: 'Estado', grupo: 'aparelho', ...de(!a ? '' : lacrado ? 'lacrado' : 'seminovo'), dica: 'seminovo ou lacrado' },
    { chave: 'marcas', rotulo: 'detalhe das marcas', titulo: 'Detalhe das marcas', grupo: 'aparelho', original: '', modo: 'livre', oculto: lacrado, dica: 'Ex.: risquinho leve na lateral, tela sem marcas' },
    { chave: 'bateria', rotulo: 'Saúde da bateria (só seminovo)', titulo: 'Saúde da bateria', grupo: 'aparelho', ...de(bateria), oculto: lacrado, dica: 'Ex.: 88%' },
    { chave: 'imei1', rotulo: 'IMEI 1', titulo: 'IMEI 1', grupo: 'aparelho', ...de((a?.imei ?? '').trim()), dica: '15 números' },
    { chave: 'imei2', rotulo: 'IMEI 2 (se tiver)', titulo: 'IMEI 2 (se tiver)', grupo: 'aparelho', ...de((a?.imei2 ?? '').trim()), dica: '15 números' },
    { chave: 'acompanha', rotulo: 'Acompanha (carregador, película, capa...)', titulo: 'Acompanha', grupo: 'aparelho', original: '', modo: 'livre', dica: 'Ex.: cabo, película e capa' },
    { chave: 'valor', rotulo: 'Valor', titulo: 'Valor', grupo: 'pagamento', ...de(valor) },
    { chave: 'forma', rotulo: 'Forma de pagamento (Pix, cartão, dinheiro)', titulo: 'Forma de pagamento', grupo: 'pagamento', ...de(formas.join(' + ')) },
    { chave: 'parcelas', rotulo: 'Parcelas (se for cartão)', titulo: 'Parcelas (se for cartão)', grupo: 'pagamento', ...de(parcelas) },
    { chave: 'observacoes', rotulo: 'Observações (opcional)', titulo: 'Observações (opcional)', grupo: 'pagamento', ...de(troca, 'acrescentar') },
  ]
  return { campos, lacrado, temAparelho: !!a }
}

/** Valor final de um campo: o que veio do registro + o que foi acrescentado (nunca apaga o original). */
export function valorDoCampo(campo: CampoComprovante, acrescimo: string | undefined): string {
  const extra = (acrescimo ?? '').trim()
  if (campo.modo === 'fixo') return campo.original
  if (campo.modo === 'livre') return extra
  return extra ? `${campo.original} ${extra}` : campo.original
}

/** Texto exato para colar na conversa do comprovante. */
export function textoDoComprovante(c: Comprovante, acrescimos: Partial<Record<CampoComprovante['chave'], string>> = {}): string {
  const v = (chave: CampoComprovante['chave']) => {
    const campo = c.campos.find((x) => x.chave === chave)
    return campo ? valorDoCampo(campo, acrescimos[chave]) : ''
  }
  const r = (chave: CampoComprovante['chave']) => c.campos.find((x) => x.chave === chave)?.rotulo ?? chave
  const estado = v('estado')
  const linhaEstado = !estado ? '' : /^seminovo$/i.test(estado) ? `seminovo (detalhe das marcas: ${v('marcas')})` : estado
  const linha = (chave: CampoComprovante['chave']) => `${r(chave)}: ${v(chave)}`
  return [
    'COMPROVANTE',
    linha('nome'),
    linha('cpf'),
    linha('telefone'),
    linha('data'),
    '',
    linha('modelo'),
    linha('capacidade'),
    linha('cor'),
    `${r('estado')}: ${linhaEstado}`,
    linha('bateria'),
    linha('imei1'),
    linha('imei2'),
    linha('acompanha'),
    '',
    linha('valor'),
    linha('forma'),
    linha('parcelas'),
    linha('observacoes'),
  ].join('\n')
}

/** O que ainda falta preencher, já levando em conta o que foi digitado na tela. */
export function faltaNoComprovante(c: Comprovante, acrescimos: Partial<Record<CampoComprovante['chave'], string>> = {}): string[] {
  const v = (chave: CampoComprovante['chave']) => {
    const campo = c.campos.find((x) => x.chave === chave)
    return campo ? valorDoCampo(campo, acrescimos[chave]) : ''
  }
  const falta: string[] = []
  if (v('nome').split(/\s+/).filter(Boolean).length < 2) falta.push('nome completo do cliente')
  if (!c.temAparelho) {
    falta.push('aparelho (essa venda não tem aparelho)')
    return falta
  }
  if (!v('modelo')) falta.push('modelo')
  if (!v('cor')) falta.push('cor')
  if (!v('imei1')) falta.push('IMEI 1')
  if (!c.lacrado && !v('marcas')) falta.push('detalhe das marcas')
  if (!c.lacrado && !v('bateria')) falta.push('saúde da bateria')
  if (!v('acompanha')) falta.push('o que acompanha')
  return falta
}

/**
 * Lista de dados no formato exato do "Modelo - Dados do Comprovante" do projeto,
 * já preenchida com o que a venda tem. O que falta fica em branco e aparece na lista `falta`.
 */
export function dadosDoComprovante(
  venda: DadosVendaComprovante,
  cliente?: { nome: string; cpf: string | null; contato: string | null } | null,
): ResultadoComprovante {
  const c = camposDoComprovante(venda, cliente)
  return { texto: textoDoComprovante(c), falta: faltaNoComprovante(c) }
}
