import { MODELOS_APPLE, type ModeloApple } from '../loja/lib/catalogo-apple'
import { lerValor, normalizar, TELAS } from './buscaUniversal'
import { formaFalada, sugerirCategoria, type CategoriaGasto, type FormaPagamento } from './gastos'

// JARVIS (pedido do Pedro, 25/12/2026: "ELE VAI TER CONTROLE SOBRE TUDO", "SEM GASTAR").
// Entende o que o Pedro fala ou digita, em português do jeito que se fala aqui, e transforma num
// comando. Roda inteiro no aparelho: nenhuma inteligência artificial paga, nenhum dado sai do painel.
// Aqui só tem regra de texto (sem tela e sem banco), para dar para testar cada frase.

export type Periodo = 'hoje' | 'ontem' | 'semana' | 'semana_passada' | 'mes' | 'mes_passado' | 'ano'
export type QuandoConta = 'hoje' | 'semana' | 'mes' | 'atrasadas'

export interface TelaJarvis {
  id: string
  titulo: string
  para: string
}

export interface RascunhoCadastro {
  modelo: ModeloApple
  capacidadeGb: number | null
  cor: string | null
  bateria: number | null
  custo: number | null
  preco: number | null
  condicao: 'novo' | 'seminovo' | 'defeito'
}

export type Comando =
  | { tipo: 'ajuda' }
  | { tipo: 'saudacao' }
  | { tipo: 'lucro'; periodo: Periodo }
  | { tipo: 'vendas'; periodo: Periodo }
  | { tipo: 'caixa' }
  | { tipo: 'pode_gastar' }
  | { tipo: 'estoque' }
  | { tipo: 'parados' }
  | { tipo: 'tem_modelo'; modelo: ModeloApple; capacidadeGb: number | null }
  | { tipo: 'mercado'; modelo: ModeloApple; capacidadeGb: number | null }
  | { tipo: 'cadastrar'; rascunho: RascunhoCadastro }
  | { tipo: 'cadastrar_sem_modelo' }
  | { tipo: 'vender'; termo: string | null }
  | { tipo: 'pagar'; quando: QuandoConta }
  | { tipo: 'receber'; quando: QuandoConta }
  | { tipo: 'avisos' }
  | { tipo: 'o_que_comprar' }
  | { tipo: 'abrir'; tela: TelaJarvis }
  | { tipo: 'buscar'; termo: string }
  | { tipo: 'nao_entendi'; texto: string }
  // JARVIS completo (pedido do Pedro, 25/12/2026)
  | { tipo: 'resumo_dia' }
  | { tipo: 'orientar' }
  | { tipo: 'decidir_compra'; modelo: ModeloApple; capacidadeGb: number | null; preco: number | null; bateria: number | null }
  | { tipo: 'lancar_pagar'; descricao: string; valor: number | null; vencimento: DataFalada | null }
  | { tipo: 'lancar_receber'; quem: string; descricao: string | null; valor: number | null; vencimento: DataFalada | null }
  | { tipo: 'marcar_paga'; termo: string }
  | { tipo: 'marcar_recebida'; termo: string }
  | { tipo: 'retirada'; valor: number | null; motivo: string | null }
  | { tipo: 'mudar_preco'; codigo: string; preco: number | null }
  | { tipo: 'mensagem_anuncio'; termo: string; variacao?: number }
  | { tipo: 'mensagem_cobranca'; termo: string; variacao?: number }
  | { tipo: 'investir'; valor: number | null; modelo: ModeloApple | null; capacidadeGb: number | null }
  | { tipo: 'retorno_modelos' }
  | { tipo: 'dividir_lucro'; periodo: Periodo ; salario?: boolean }
  // Lote de estoque e de vendas (pedidos do Pedro, 25/12/2026, noite)
  | { tipo: 'custo_parado' }
  | { tipo: 'entregas' }
  | { tipo: 'mei' }
  | { tipo: 'descontos'; periodo: Periodo }
  // Gastos da loja (pedido do Pedro, 26/12/2026)
  | { tipo: 'gasto'; valor: number | null; descricao: string | null; categoria: CategoriaGasto | null; forma: FormaPagamento | null; quando: DataFalada | null; texto: string; parcelas?: number | null; fixo?: boolean }
  | { tipo: 'proximas_cobrancas' }
  | { tipo: 'onde_gasto'; texto: string }
  | { tipo: 'quanto_gastei'; categoria: CategoriaGasto | null; texto: string }
  | { tipo: 'mes_saudavel'; pessoal: boolean }

/** Data dita na frase, resolvida depois com o dia de hoje: "dia 10", "10/01", "amanhã". */
export type DataFalada = { tipo: 'dia'; dia: number; mes: number | null } | { tipo: 'daqui'; dias: number }

// ---------------------------------------------------------------------------------------------
// Números falados: "dois mil e cem" → 2100, "oitenta e nove" → 89, "2,5 mil" → 2500.
// ---------------------------------------------------------------------------------------------

const VALOR_PALAVRA: Record<string, number> = {
  zero: 0, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9,
  dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezasseis: 16,
  dezessete: 17, dezoito: 18, dezenove: 19, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60,
  setenta: 70, oitenta: 80, noventa: 90, cem: 100, cento: 100, duzentos: 200, duzentas: 200, trezentos: 300,
  trezentas: 300, quatrocentos: 400, quatrocentas: 400, quinhentos: 500, quinhentas: 500, seiscentos: 600,
  seiscentas: 600, setecentos: 700, setecentas: 700, oitocentos: 800, oitocentas: 800, novecentos: 900, novecentas: 900,
}

const ehDigito = (t: string) => /^\d+([.,]\d+)*$/.test(t)
const ehPalavraNumero = (t: string) => t in VALOR_PALAVRA
const valorDigito = (t: string): number => {
  if (/^\d{1,3}(\.\d{3})+$/.test(t)) return Number(t.replace(/\./g, ''))
  return Number(t.replace(',', '.'))
}

function avaliar(run: string[]): number {
  let total = 0
  let atual = 0
  for (const t of run) {
    if (t === 'e') continue
    if (t === 'mil') {
      total += (atual || 1) * 1000
      atual = 0
    } else if (ehDigito(t)) atual += valorDigito(t)
    else atual += VALOR_PALAVRA[t] ?? 0
  }
  return Math.round((total + atual) * 100) / 100
}

/** Troca número por extenso (e "2 mil", "2,5 mil") por algarismos. "um iPhone" continua "um". */
export function numerosFalados(texto: string): string {
  const tokens = texto.split(' ').filter(Boolean)
  const saida: string[] = []
  let i = 0
  while (i < tokens.length) {
    const t = (tokens[i] ?? '')
    const comecaPalavra = ehPalavraNumero(t)
    const comecaDigitoMil = ehDigito(t) && (tokens[i + 1] ?? '') === 'mil'
    if (!comecaPalavra && !comecaDigitoMil && t !== 'mil') {
      saida.push(t)
      i++
      continue
    }
    const run: string[] = []
    let j = i
    while (j < tokens.length) {
      const x = (tokens[j] ?? '')
      if (ehPalavraNumero(x) || x === 'mil' || (ehDigito(x) && (run.length === 0 || (tokens[j + 1] ?? '') === 'mil'))) {
        run.push(x)
        j++
      } else if (x === 'e' && run.length > 0 && j + 1 < tokens.length && (ehPalavraNumero((tokens[j + 1] ?? '')) || (tokens[j + 1] ?? '') === 'mil')) {
        run.push(x)
        j++
      } else break
    }
    // "um"/"uma" sozinho é artigo ("tem um 13?"), não número.
    if (run.length === 1 && ((run[0] ?? '') === 'um' || (run[0] ?? '') === 'uma')) {
      saida.push(t)
      i++
      continue
    }
    saida.push(String(avaliar(run)))
    i = j
  }
  return saida.join(' ')
}

/** Minúsculas, sem acento, "iphone13" → "iphone 13", números falados em algarismos, sem pontuação solta. */
export function prepararFala(bruto: string): string {
  let t = normalizar(bruto)
    .replace(/r\$\s*/g, ' r$ ')
    .replace(/(\d)\s*%/g, '$1 %')
    .replace(/i\s*phone/g, 'iphone')
    .replace(/iphone(\d)/g, 'iphone $1')
    .replace(/(\d)(gb|giga|gigas|tb|tera)\b/g, '$1 $2')
    .replace(/[?!;:"“”]/g, ' ')
    .replace(/,(?!\d)/g, ' ')
    .replace(/\.(?!\d)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  t = numerosFalados(t)
  return t
}

// ---------------------------------------------------------------------------------------------
// Modelo, capacidade, cor, bateria e valores.
// ---------------------------------------------------------------------------------------------

interface Apelido {
  modelo: ModeloApple
  apelido: string
  /** Só número ou uma letra ("13", "x"): precisa de "iphone" ou de um artigo antes para valer. */
  curto: boolean
}

const APELIDOS_EXTRAS: Record<string, string[]> = {
  'iphone-se-2': ['se 2', 'se segunda geracao', 'se 2a geracao', 'se 2020'],
  'iphone-se-3': ['se 3', 'se terceira geracao', 'se 3a geracao', 'se 2022'],
}

const APELIDOS: Apelido[] = MODELOS_APPLE.flatMap((m) => {
  const base = normalizar(m.nome).replace(/^iphone\s*/, '').replace(/\(.*?\)/g, '').trim()
  const lista = m.slug.startsWith('iphone-se') ? (APELIDOS_EXTRAS[m.slug] ?? []) : [base, ...(APELIDOS_EXTRAS[m.slug] ?? [])]
  return lista.map((apelido) => ({ modelo: m, apelido, curto: /^\d+$/.test(apelido) || /^[a-z]$/.test(apelido) }))
}).sort((a, b) => b.apelido.length - a.apelido.length)

const ANTES_DO_MODELO_CURTO = new Set(['o', 'um', 'uma', 'do', 'da', 'de', 'no', 'na', 'tem', 'cadastra', 'cadastrar', 'cadastre', 'comprei', 'vale', 'preco', 'vendo', 'vender', 'esse', 'este', 'algum', 'nenhum', 'os', 'dois', 'tres'])
const DEPOIS_NAO_MODELO = /^(%|por cento|gb|giga|gigas|tb|tera|dias?|reais|mil|vendas?|aparelhos?)\b/

export interface Achado<T> {
  valor: T
  inicio: number
  fim: number
}

const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** O modelo do catálogo dito na frase (o mais comprido primeiro: "13 pro max" antes de "13"). */
export function acharModelo(t: string): Achado<ModeloApple> | null {
  for (const a of APELIDOS) {
    const re = new RegExp(`(^|\\s)(iphone\\s+)?${escapar(a.apelido)}(?=\\s|$)`, 'g')
    for (const m of t.matchAll(re)) {
      const comIphone = !!(m[2] ?? '')
      const inicio = (m.index ?? 0) + (m[1] ?? '').length
      const fim = (m.index ?? 0) + (m[0] ?? '').length
      const depois = t.slice(fim).trim()
      if (a.curto && !comIphone) {
        const anterior = t.slice(0, inicio).trim().split(' ').pop() ?? ''
        if (!ANTES_DO_MODELO_CURTO.has(anterior) || DEPOIS_NAO_MODELO.test(depois)) continue
      }
      if (/^\d+$/.test(a.apelido) && DEPOIS_NAO_MODELO.test(depois) && !comIphone) continue
      return { valor: a.modelo, inicio, fim }
    }
  }
  return null
}

const CAPACIDADES_SOLTAS = new Set([64, 128, 256, 512])

/** Capacidade em GB: "128", "128 gb", "256 giga", "1 tera", "1 tb". */
export function acharCapacidade(t: string): Achado<number> | null {
  const tera = /(^|\s)([12])\s*(tb|tera|teras|terabyte)\b/.exec(t)
  if (tera) return { valor: Number((tera[2] ?? '')) * 1024, inicio: tera.index + (tera[1] ?? '').length, fim: tera.index + (tera[0] ?? '').length }
  const comUnidade = /(^|\s)(\d{2,4})\s*(gb|giga|gigas|g)\b/.exec(t)
  if (comUnidade) return { valor: Number((comUnidade[2] ?? '')), inicio: comUnidade.index + (comUnidade[1] ?? '').length, fim: comUnidade.index + (comUnidade[0] ?? '').length }
  for (const m of t.matchAll(/(^|\s)(\d{2,3})(?=\s|$)/g)) {
    const n = Number((m[2] ?? ''))
    if (!CAPACIDADES_SOLTAS.has(n)) continue
    const antes = t.slice(0, (m.index ?? 0) + (m[1] ?? '').length).trim().split(' ').slice(-2).join(' ')
    if (/(bateria|saude|por|paguei|custou|custo|vendo|vender|r\$|%)$/.test(antes)) continue
    const depois = t.slice((m.index ?? 0) + (m[0] ?? '').length).trim()
    if (/^(%|por cento|reais|mil)\b/.test(depois)) continue
    return { valor: n, inicio: (m.index ?? 0) + (m[1] ?? '').length, fim: (m.index ?? 0) + (m[0] ?? '').length }
  }
  return null
}

/** Saúde da bateria: "bateria 89", "bateria em 89", "89%", "89 por cento". Só de 50 a 100. */
export function acharBateria(t: string): Achado<number> | null {
  const re = [
    /(^|\s)(?:bateria|saude)(?:\s+(?:da|de|bateria|em|com|a|ta|esta|ficou|e|na|no))*\s+(\d{2,3})(?:\s*(?:%|por cento))?(?=\s|$)/,
    /(^|\s)(\d{2,3})\s*(?:%|por cento)(?:\s+(?:de\s+)?(?:bateria|saude))?(?=\s|$)/,
  ]
  for (const r of re) {
    const m = r.exec(t)
    if (!m) continue
    const n = Number((m[2] ?? ''))
    if (n >= 50 && n <= 100) return { valor: n, inicio: m.index + (m[1] ?? '').length, fim: m.index + (m[0] ?? '').length }
  }
  return null
}

const VALOR_RE = '(?:r\\$\\s*)?(\\d{1,3}(?:\\.\\d{3})+(?:,\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?)'

/** Preço de venda: "vendo por 2500", "vender a 2.500", "preço de venda 2500", "anunciar por 2500". */
export function acharPrecoVenda(t: string): Achado<number> | null {
  const m = new RegExp(`(^|\\s)(?:vend[eoa]r?|vendo|anunciar|anuncia|anuncio|preco de venda|preco de loja|na loja)\\s+(?:(?:ele|por|a|em|de|o|no)\\s+)*${VALOR_RE}(?:\\s+reais)?(?=\\s|$)`).exec(t)
  if (!m) return null
  const v = lerValor((m[2] ?? ''))
  return v !== null && v >= 100 ? { valor: v, inicio: m.index + (m[1] ?? '').length, fim: m.index + (m[0] ?? '').length } : null
}

/** Custo da compra: "por 2100", "paguei 2.100", "custou 2100", "comprei por 2100", "de 2100". */
export function acharCusto(t: string): Achado<number> | null {
  const m = new RegExp(`(^|\\s)(?:comprei|paguei|custou|custo|pago|valor|por|de|a)(?:\\s+(?:por|de|a|da|compra|em))*\\s+${VALOR_RE}(?:\\s+reais)?(?=\\s|$)`, 'g')
  for (const x of t.matchAll(m)) {
    const v = lerValor((x[2] ?? ''))
    if (v !== null && v >= 150) return { valor: v, inicio: (x.index ?? 0) + (x[1] ?? '').length, fim: (x.index ?? 0) + (x[0] ?? '').length }
  }
  return null
}

const CORES_COMPOSTAS = [
  'meia noite', 'cinza espacial', 'preto espacial', 'azul sierra', 'verde alpino', 'azul pacifico', 'roxo profundo',
  'titanio natural', 'titanio preto', 'titanio branco', 'titanio azul', 'titanio deserto', 'verde meia noite',
  'verde acinzentado', 'azul nevoa', 'azul ceu', 'azul intenso', 'laranja cosmico', 'branco estrela', 'branco nuvem',
  'dourado claro', 'rosa palido', 'ceu noturno', 'product red',
]
const CORES_SIMPLES = [
  'preto', 'preta', 'branco', 'branca', 'azul', 'verde', 'rosa', 'roxo', 'roxa', 'lilas', 'amarelo', 'amarela', 'vermelho',
  'vermelha', 'red', 'dourado', 'dourada', 'prateado', 'prateada', 'prata', 'grafite', 'estelar', 'cinza', 'laranja', 'coral',
  'ultramarino', 'lavanda', 'salvia', 'natural', 'deserto', 'glacial', 'bordo',
]
const SINONIMOS_COR: Record<string, string[]> = {
  preto: ['preto', 'meia-noite', 'preto-espacial', 'titanio preto', 'grafite', 'ceu noturno'],
  branco: ['branco', 'estelar', 'titanio branco', 'branco-estrela', 'branco-nuvem', 'prateado'],
  vermelho: ['(product)red'],
  red: ['(product)red'],
  prata: ['prateado'],
  roxo: ['roxo', 'roxo-profundo', 'lavanda'],
  lilas: ['roxo', 'lavanda'],
  natural: ['titanio natural'],
  deserto: ['titanio deserto'],
}
const FEMININO: Record<string, string> = { preta: 'preto', branca: 'branco', roxa: 'roxo', amarela: 'amarelo', vermelha: 'vermelho', dourada: 'dourado', prateada: 'prateado' }
const normCor = (s: string) => normalizar(s).replace(/-/g, ' ')

/** A cor dita, com o nome do catálogo quando o modelo é conhecido ("preto" no 13 vira "Meia-noite"). */
export function acharCor(t: string, modelo: ModeloApple | null): Achado<string> | null {
  const achar = (lista: string[]) => {
    for (const c of lista) {
      const m = new RegExp(`(^|\\s)${escapar(c)}(?=\\s|$)`).exec(t)
      if (m) return { palavra: c, inicio: m.index + (m[1] ?? '').length, fim: m.index + (m[0] ?? '').length }
    }
    return null
  }
  const a = achar(CORES_COMPOSTAS) ?? achar(CORES_SIMPLES)
  if (!a) return null
  const palavra = FEMININO[a.palavra] ?? a.palavra
  if (modelo) {
    const cores = modelo.cores
    const exata = cores.find((c) => normCor(c) === normCor(palavra))
    if (exata) return { valor: exata, inicio: a.inicio, fim: a.fim }
    for (const s of SINONIMOS_COR[palavra] ?? []) {
      const c = cores.find((x) => normCor(x) === normCor(s))
      if (c) return { valor: c, inicio: a.inicio, fim: a.fim }
    }
    const contem = cores.find((c) => normCor(c).split(' ').includes(normCor(palavra)))
    if (contem) return { valor: contem, inicio: a.inicio, fim: a.fim }
  }
  const nome = palavra === 'red' ? '(PRODUCT)RED' : palavra.charAt(0).toUpperCase() + palavra.slice(1)
  return { valor: nome, inicio: a.inicio, fim: a.fim }
}

/** Tira um trecho já entendido, para o resto da frase não ler o mesmo número duas vezes. */
function tirar(t: string, a: { inicio: number; fim: number } | null): string {
  if (!a) return t
  return `${t.slice(0, a.inicio)} ${t.slice(a.fim)}`.replace(/\s+/g, ' ').trim()
}

export function acharPeriodo(t: string, padrao: Periodo = 'mes'): Periodo {
  if (/\bhoje\b/.test(t)) return 'hoje'
  if (/\bontem\b/.test(t)) return 'ontem'
  if (/semana passada|ultima semana|semana anterior/.test(t)) return 'semana_passada'
  if (/\bsemana\b/.test(t)) return 'semana'
  if (/mes passado|ultimo mes|mes anterior/.test(t)) return 'mes_passado'
  if (/\bmes\b/.test(t)) return 'mes'
  if (/\bano\b/.test(t)) return 'ano'
  return padrao
}

function acharQuando(t: string): QuandoConta {
  if (/atrasad|vencid|em atraso|venceu|venceram/.test(t)) return 'atrasadas'
  if (/\bhoje\b/.test(t)) return 'hoje'
  if (/\bmes\b/.test(t)) return 'mes'
  return 'semana'
}

/** Tudo que dá para tirar de um "cadastra iPhone 13 128 azul bateria 89 por 2100". */
export function lerCadastro(t: string): RascunhoCadastro | null {
  const modelo = acharModelo(t)
  if (!modelo) return null
  let resto = tirar(t, modelo)
  const bateria = acharBateria(resto)
  resto = tirar(resto, bateria)
  const capacidade = acharCapacidade(resto)
  resto = tirar(resto, capacidade)
  const preco = acharPrecoVenda(resto)
  resto = tirar(resto, preco)
  const custo = acharCusto(resto)
  resto = tirar(resto, custo)
  const cor = acharCor(resto, modelo.valor)
  const condicao: RascunhoCadastro['condicao'] = /lacrad/.test(t) ? 'novo' : /defeito|quebrad|trincad/.test(t) ? 'defeito' : 'seminovo'
  const cap = capacidade?.valor ?? null
  return {
    modelo: modelo.valor,
    capacidadeGb: cap,
    cor: cor?.valor ?? null,
    bateria: condicao === 'novo' ? null : (bateria?.valor ?? null),
    custo: custo?.valor ?? null,
    preco: preco?.valor ?? null,
    condicao,
  }
}

// ---------------------------------------------------------------------------------------------
// Valores, datas e nomes para lançar contas, retirada e preço (JARVIS completo).
// ---------------------------------------------------------------------------------------------

/** O primeiro valor em reais da frase: "150", "R$ 1.200", "2 mil", "1.500,50". */
export function acharValor(t: string, minimo = 1): Achado<number> | null {
  const mil = /(^|\s)(\d+(?:[.,]\d+)?)\s*mil\b(?:\s+reais)?/.exec(t)
  if (mil) {
    const v = Number((mil[2] ?? '').replace(',', '.')) * 1000
    if (v >= minimo) return { valor: v, inicio: mil.index + (mil[1] ?? '').length, fim: mil.index + (mil[0] ?? '').length }
  }
  const re = new RegExp(`(^|\\s)${VALOR_RE}(?:\\s+reais)?(?=\\s|$)`, 'g')
  for (const m of t.matchAll(re)) {
    const antes = t.slice(0, (m.index ?? 0) + (m[1] ?? '').length).trim().split(' ').pop() ?? ''
    if (/^(dia|bateria|saude|em|ate)$/.test(antes) && !/r\$/.test(m[0] ?? '')) continue
    const depois = t.slice((m.index ?? 0) + (m[0] ?? '').length).trim()
    if (/^(%|por cento|gb|giga|dias\b|dia\b(?!\s+\d)|parcelas?\b|vezes\b|x\b)/.test(depois)) continue
    if (/^\d{1,2}\/\d{1,2}/.test(t.slice((m.index ?? 0) + (m[1] ?? '').length))) continue
    const v = lerValor((m[2] ?? ''))
    if (v !== null && v >= minimo) return { valor: v, inicio: (m.index ?? 0) + (m[1] ?? '').length, fim: (m.index ?? 0) + (m[0] ?? '').length }
  }
  return null
}

/** "dia 10", "no dia 5 de janeiro", "10/01", "amanhã", "hoje", "daqui a 3 dias", "semana que vem". */
export function acharDataFalada(t: string): Achado<DataFalada> | null {
  const MESES_NOME = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
  const barra = /(^|\s)(?:dia\s+)?(\d{1,2})\/(\d{1,2})(?:\/\d{2,4})?(?=\s|$)/.exec(t)
  if (barra) {
    const dia = Number(barra[2]), mes = Number(barra[3])
    if (dia >= 1 && dia <= 31 && mes >= 1 && mes <= 12) return { valor: { tipo: 'dia', dia, mes }, inicio: barra.index + (barra[1] ?? '').length, fim: barra.index + (barra[0] ?? '').length }
  }
  const diaMes = new RegExp(`(^|\\s)(?:pr[ao]\\s+|para\\s+|no\\s+|todo\\s+)?dia\\s+(\\d{1,2})(?:\\s+de\\s+(${MESES_NOME.join('|')}))?(?=\\s|$)`).exec(t)
  if (diaMes) {
    const dia = Number(diaMes[2])
    const mes = diaMes[3] ? MESES_NOME.indexOf(diaMes[3]) + 1 : null
    if (dia >= 1 && dia <= 31) return { valor: { tipo: 'dia', dia, mes }, inicio: diaMes.index + (diaMes[1] ?? '').length, fim: diaMes.index + (diaMes[0] ?? '').length }
  }
  const rel: [RegExp, number][] = [
    [/(^|\s)(?:pra |para )?depois de amanha(?=\s|$)/, 2],
    [/(^|\s)(?:pra |para )?amanha(?=\s|$)/, 1],
    [/(^|\s)(?:pra |para )?hoje(?=\s|$)/, 0],
    [/(^|\s)(?:pra |para |na )?semana que vem(?=\s|$)/, 7],
  ]
  for (const [re, dias] of rel) {
    const m = re.exec(t)
    if (m) return { valor: { tipo: 'daqui', dias }, inicio: m.index + (m[1] ?? '').length, fim: m.index + (m[0] ?? '').length }
  }
  const daqui = /(^|\s)daqui (?:a )?(\d{1,3}) dias?(?=\s|$)/.exec(t)
  if (daqui) return { valor: { tipo: 'daqui', dias: Number(daqui[2]) }, inicio: daqui.index + (daqui[1] ?? '').length, fim: daqui.index + (daqui[0] ?? '').length }
  return null
}

const pad2 = (n: number) => String(n).padStart(2, '0')

/** A data de verdade: "dia 10" é o próximo dia 10 (hoje conta); dia 31 em mês curto vira o último dia. */
export function resolverData(d: DataFalada, hoje: string): string {
  const [a, m, dd] = hoje.split('-').map(Number) as [number, number, number]
  if (d.tipo === 'daqui') {
    const x = new Date(Date.UTC(a, m - 1, dd + d.dias))
    return x.toISOString().slice(0, 10)
  }
  const ultimo = (ano: number, mes: number) => new Date(Date.UTC(ano, mes, 0)).getUTCDate()
  if (d.mes) {
    let ano = a
    if (d.mes < m || (d.mes === m && d.dia < dd)) ano += 1
    return `${ano}-${pad2(d.mes)}-${pad2(Math.min(d.dia, ultimo(ano, d.mes)))}`
  }
  let ano = a, mes = m
  if (d.dia < dd) {
    mes += 1
    if (mes > 12) { mes = 1; ano += 1 }
  }
  return `${ano}-${pad2(mes)}-${pad2(Math.min(d.dia, ultimo(ano, mes)))}`
}

/** Data de um gasto (sempre no passado ou hoje): "dia 28" é deste mês se já passou, senão do mês passado. */
export function resolverDataPassada(d: DataFalada, hoje: string): string {
  const [a, m, dd] = hoje.split('-').map(Number) as [number, number, number]
  if (d.tipo === 'daqui') return new Date(Date.UTC(a, m - 1, dd + d.dias)).toISOString().slice(0, 10)
  const ultimo = (ano: number, mes: number) => new Date(Date.UTC(ano, mes, 0)).getUTCDate()
  let ano = a
  let mes = d.mes ?? m
  if (d.mes ? d.mes > m || (d.mes === m && d.dia > dd) : d.dia > dd) {
    if (d.mes) ano -= 1
    else {
      mes -= 1
      if (mes < 1) {
        mes = 12
        ano -= 1
      }
    }
  }
  return `${ano}-${pad2(mes)}-${pad2(Math.min(d.dia, ultimo(ano, mes)))}`
}

const LIGACOES = /^(de|do|da|dos|das|o|a|os|as|um|uma|pra|pro|para|com|no|na|em|que|e|reais)$/

/** Tira palavras de ligação das pontas: "de luz de" vira "luz". */
function limparPontas(t: string): string {
  const ps = t.split(' ').filter(Boolean)
  while (ps.length && LIGACOES.test(ps[0]!)) ps.shift()
  while (ps.length && LIGACOES.test(ps[ps.length - 1]!)) ps.pop()
  return ps.join(' ')
}

const capitalizar = (t: string) => t.replace(/(^|\s)(\S)/g, (_, a: string, b: string) => `${a}${b.toUpperCase()}`)

/** Código de anúncio da loja: "a10", "A05", "b123". */
export function acharCodigo(t: string): Achado<string> | null {
  const m = /(^|\s)([a-z]\d{2,3})(?=\s|$)/.exec(t)
  return m ? { valor: (m[2] ?? '').toUpperCase(), inicio: m.index + (m[1] ?? '').length, fim: m.index + (m[0] ?? '').length } : null
}

const RE_MES_SAUDAVEL = /\bquanto (?:eu )?(?:preciso|tenho que|tenho de|devo|falta) (?:vender|lucrar|tirar|faturar|fazer|ganhar)\b|\bquantos aparelhos (?:eu )?(?:preciso|tenho que|faltam|falta)\b|\bponto de (?:empate|equilibrio)\b|\bmes saudavel\b|\bfechar (?:o mes )?(?:saudavel|no azul)\b|\bquanto (?:eu )?(?:posso|da pra|da para|consigo) (?:tirar|retirar)\b|\bmeta (?:do mes )?saudavel\b/
const RE_PERGUNTA_GASTO = /\b(quanto|quantos|qual|quais|mostra|mostrar|me mostra|ver|veja|lista|listar|resumo|total)\b.*\b(gastei|gastamos|gastos|gasto|despesas?)\b|\bgastei quanto\b|^(?:meus |os |e os )?(gastos|despesas)\b|\bcusto por venda\b|\bonde (?:eu )?(?:mais )?gast/
const RE_GASTO = /\b(gastei|gastamos|gastou|gasto de|gasto com|despesa de|despesa com)\b|^(?:ja\s+)?(?:paguei|pagamos)\s+(?:r\$\s*)?\d|^(?:lanca|lancar|lance|anota|anotar|anote|registra|registrar|registre|bota|botar|poe|coloca|colocar)\s+(?:um |uma |o |a |esse |este )?(?:gasto|despesa)\b/
const RE_LANCAR = /^(?:lanca|lancar|lance|anota|anotar|anote|registra|registrar|registre|coloca|colocar|cadastra|cadastrar|adiciona|adicionar|cria|criar|bota|botar|poe)\s+/
const RE_MENSAGEM = /\b(?:escreve|escrever|escreva|cria|criar|faz|fazer|faca|gera|gerar|manda|mandar|monta|montar|me da|me de|prepara|preparar)\b.*\b(?:mensagem|texto|msg|recado|legenda|zap|whatsapp)\b/

// ---------------------------------------------------------------------------------------------
// Telas: "abre a previsão de caixa", "vai para contas a pagar".
// ---------------------------------------------------------------------------------------------

const PALAVRAS_VAZIAS = new Set(['o', 'a', 'os', 'as', 'de', 'do', 'da', 'dos', 'das', 'para', 'pra', 'pro', 'no', 'na', 'nos', 'nas', 'em', 'minha', 'meu', 'minhas', 'meus', 'tela', 'pagina', 'aba', 'me', 'e', 'parte', 'area', 'la', 'ai', 'ali', 'aqui', 'por', 'favor', 'jarvis', 'agora', 'um', 'uma'])

export function telasDoDono(dono: boolean): { tela: TelaJarvis; texto: string[]; titulo: string }[] {
  return TELAS.filter((t) => dono || !t.soDono).map((t) => ({
    tela: { id: t.id, titulo: t.titulo, para: t.para },
    texto: normalizar(`${t.titulo} ${t.detalhe} ${t.palavras}`).split(' '),
    titulo: normalizar(t.titulo),
  }))
}

/** A tela que mais combina com o que foi dito; null quando nada combina direito. */
export function acharTela(t: string, dono: boolean): TelaJarvis | null {
  const palavras = t.split(' ').filter((p) => p.length >= 2 && !PALAVRAS_VAZIAS.has(p))
  if (!palavras.length) return null
  const frase = palavras.join(' ')
  let melhor: { tela: TelaJarvis; pontos: number } | null = null
  for (const item of telasDoDono(dono)) {
    let pontos = 0
    for (const p of palavras) {
      if (item.texto.includes(p)) pontos += 2
      else if (p.length >= 3 && item.texto.some((w) => w.startsWith(p))) pontos += 1
    }
    const tituloSemVazias = item.titulo.split(' ').filter((p) => !PALAVRAS_VAZIAS.has(p)).join(' ')
    if (tituloSemVazias === frase) pontos += 6
    else if (tituloSemVazias.startsWith(frase) || frase.startsWith(tituloSemVazias)) pontos += 3
    const precisa = Math.max(2, Math.ceil(palavras.length * 1.2))
    if (pontos >= precisa && (!melhor || pontos > melhor.pontos)) melhor = { tela: item.tela, pontos }
  }
  return melhor?.tela ?? null
}

// ---------------------------------------------------------------------------------------------
// O comando.
// ---------------------------------------------------------------------------------------------

const RE_ABRIR = /^(?:jarvis\s+)?(?:abre|abrir|abra|abri|vai (?:para|pra|pro|no|na|em|nos|nas)|va (?:para|pra|pro|no|na)|ir (?:para|pra|pro)|leva(?: me)? (?:para|pra|pro|no|na)|me leva (?:para|pra|pro|no|na|em)|entra (?:no|na|em)|entrar (?:no|na|em)|mostra a tela|quero ver a tela)\s+(.+)$/
const RE_CADASTRAR = /\b(cadastr\w*|adicion\w*|coloca(?:r)? no estoque|bota(?:r)? no estoque|lanca(?:r)? (?:no estoque|um|o|aparelho)|registra(?:r)? (?:um|o)? ?(?:aparelho|iphone|compra)|comprei (?:um|uma|o|iphone)|entrou (?:um|o))\b/
const RE_VENDER = /^(?:jarvis\s+)?(?:vender|vende|registrar venda|registra venda|registra a venda|nova venda|fazer venda|faz venda|lancar venda|lanca venda|vendi o|vendi a|vendi um)\b\s*(.*)$/
const RE_BUSCAR = /^(?:jarvis\s+)?(?:procura|procurar|procure|busca|buscar|busque|acha|achar|ache|pesquisa|pesquisar|encontra|encontrar|cade|quem e)\s+(.+)$/

/** Os comandos do JARVIS completo: resumo do dia, decisão de compra, lançar e marcar contas, retirada,
 * preço do anúncio, mensagens e investimento. null quando a frase não é nenhum deles. */
function comandosNovos(t: string): Comando | null {
  // Orientação de consultor: "o que eu faço agora?", "me orienta", "por onde começo?" (pedido do Pedro, 25/12/2026).
  if (/^(o que (eu )?(faco|faço|devo fazer|fazer|faria|voce faria)( agora| hoje| primeiro)?|me orient\w*|me direcion\w*|me (da|de) (uma )?(orientacao|direcao|direcionamento|dica|estrategia)|orienta(cao)?( me)?|por onde (eu )?comec\w*|qual (o|e o) (proximo|primeiro) passo|proximo passo|o que (voce )?(recomenda|sugere|aconselha)|como (eu )?(aumento|melhoro|subo) (o |meu )?(lucro|giro|vendas?)|qual a estrategia|estrategia( de hoje)?|o que fazer (agora|hoje|primeiro)?)\b/.test(t)) {
    return { tipo: 'orientar' }
  }
  if (/^(resumo( do dia| de hoje)?|me (da|de) (o|um) resumo|como (esta|ta) (a loja|o dia|tudo|as coisas|hoje)|me atualiza|o que (eu )?(tenho|preciso|falta) (que |pra |para )?fazer( hoje)?|bom dia jarvis|o que tem (pra|para) hoje)\b/.test(t)) {
    return { tipo: 'resumo_dia' }
  }

  // Mês saudável (pedido do Pedro, 30/12/2026): "quanto preciso vender esse mês?", "ponto de empate", "quanto posso tirar pra mim?".
  if (RE_MES_SAUDAVEL.test(t)) return { tipo: 'mes_saudavel', pessoal: /\b(pra mim|para mim|retirar|tirar pra|tirar para|meu salario|pro labore)\b/.test(t) }

  // Mensagens: "escreve uma mensagem do A10", "cobra o Carlos", "manda mensagem pro Carlos cobrando"
  const cobrar = /^(?:cobra|cobrar|cobre|lembra|lembrar|lembre)\s+(?:o|a|do|da)?\s*(.+?)(?:\s+(?:de|da|do)\s+(?:pagar|pagamento|parcela))?$/.exec(t)
  if (cobrar && !/\bme\b/.test(cobrar[1] ?? '')) return { tipo: 'mensagem_cobranca', termo: limparPontas(cobrar[1] ?? '') }
  if (RE_MENSAGEM.test(t)) {
    const resto = t.replace(RE_MENSAGEM, ' ').replace(/\s+/g, ' ').trim()
    if (/\b(cobr|lembr|devendo|deve|atrasad|pagar|pagamento)/.test(t)) {
      const nome = limparPontas(resto.replace(/\b(cobrando|cobranca|cobrar|lembrando|lembrete|devendo|deve|atrasad\w*|pagar|pagamento|parcela|pro|pra|para|o|a)\b/g, ' ').replace(/\s+/g, ' ').trim())
      return { tipo: 'mensagem_cobranca', termo: nome }
    }
    const codigo = acharCodigo(t)
    if (codigo) return { tipo: 'mensagem_anuncio', termo: codigo.valor }
    const modelo = acharModelo(t)
    if (modelo) return { tipo: 'mensagem_anuncio', termo: modelo.valor.slug + (acharCapacidade(tirar(t, modelo))?.valor ? `|${acharCapacidade(tirar(t, modelo))!.valor}` : '') }
    return { tipo: 'mensagem_anuncio', termo: '' }
  }

  // Preço do anúncio: "muda o preço do A10 para 5290", "baixa o A10 pra 5.190", "o A10 agora custa 5290"
  const codigo = acharCodigo(t)
  if (codigo && /\b(muda|mudar|altera|alterar|coloca|colocar|baixa|baixar|abaixa|abaixar|sobe|subir|aumenta|aumentar|reduz|reduzir|preco|custa|valor)\b/.test(t) && !RE_MENSAGEM.test(t)) {
    const resto = tirar(t, codigo)
    const valor = acharValor(resto, 50)
    return { tipo: 'mudar_preco', codigo: codigo.valor, preco: valor?.valor ?? null }
  }

  // Retirada: "tira 500 pra mim", "faz uma retirada de 300", "saquei 200 do caixa"
  if (/\b(retirada|retirar|retira|retire|tira|tirar|tirei|saque|sacar|saquei|pro labore|prolabore)\b/.test(t) && !acharModelo(t)) {
    const valor = acharValor(t)
    if (valor || /\bretirada\b/.test(t)) {
      const motivo = /\b(pro labore|prolabore)\b/.test(t) ? 'Pró-labore' : null
      return { tipo: 'retirada', valor: valor?.valor ?? null, motivo }
    }
  }

  // Gastos (pedido do Pedro, 26/12/2026): "quanto gastei com anúncio em dezembro?", "gastei 60 de gasolina".
  // Gastos, segunda leva (30/12/2026): "onde mais gasto?", "o que vai ser cobrado?", "quanto falta das parcelas?".
  if (/\b(onde|com quem|com o que|pra quem|para quem) (?:eu )?(?:mais )?(?:gast|pago mais|mais pago)\w*|\bonde vai (?:o|meu) dinheiro\b/.test(t)) return { tipo: 'onde_gasto', texto: t }
  if (/\b(proximas? cobrancas?|o que (?:vai|vao) ser cobrad\w*|parcelas? que falta\w*|quanto falta (?:das|de) parcelas?|quais parcelas|(?:minhas |as )?parcelas (?:abertas|em aberto|a pagar))\b/.test(t)) return { tipo: 'proximas_cobrancas' }
  if (RE_PERGUNTA_GASTO.test(t)) {
    const semPergunta = t.replace(/\b(gastei|gastamos|gastos?|despesas?|quanto|quantos|qual|quais|esse|este|nesse|neste|mes|passado|custo|por|venda)\b/g, ' ')
    return { tipo: 'quanto_gastei', categoria: /\boutros\b/.test(t) ? 'Outros' : sugerirCategoria(semPergunta), texto: t }
  }
  if (RE_GASTO.test(t)) {
    const passado = /\b(gastei|gastamos|gastou|paguei|pagamos)\b/.test(t)
    // Parcelado ("em 3x", "parcelado em 10 vezes") ou fixo ("todo mês", "mensal"): pode ter a 1ª cobrança no futuro.
    const parc = /\b(?:(?:parcelad[oa]|parcelei|dividid[oa]|dividi)\s+)?(?:em\s+)?(\d{1,2})\s*(?:x|vezes)\b/.exec(t)
    const parcelas = parc ? Number(parc[1]) : null
    const fixo = !parcelas && /\b(todo mes|todos os meses|mensal|mensalmente|fixo|todo dia \d{1,2})\b/.test(t)
    if ((parcelas && parcelas >= 2) || fixo) {
      const semPlano = t.replace(parc?.[0] ?? '\u0000', ' ').replace(/\b(parcelad[oa]|parcelei|dividid[oa]|todo mes|todos os meses|mensalmente|mensal|fixo|todo)\b/g, ' ').replace(/\s+/g, ' ').trim()
      const data = acharDataFalada(semPlano)
      const semData = tirar(semPlano, data)
      const valor = acharValor(semData)
      let sobra = tirar(semData, valor)
      const forma = formaFalada(sobra)
      sobra = sobra
        .replace(/\b(?:no|na|em|pelo|pela|com|de)?\s*(?:pix|dinheiro|especie|cartao de credito|cartao de debito|cartao|credito|debito|boleto|transferencia)\b/g, ' ')
        .replace(/\b(gastei|gastamos|gastou|gasto|gastos|despesa|despesas|paguei|pagamos|lanca|lancar|lance|anota|anotar|anote|registra|registrar|registre|bota|botar|poe|coloca|colocar|hoje|ontem|anteontem|reais|real|ja|dia|vezes|em)\b/g, ' ')
        .replace(/(^|\s)r\$(?=\s|$)/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
      const descricao = limparPontas(sobra) || null
      return { tipo: 'gasto', valor: valor?.valor ?? null, descricao, categoria: descricao ? sugerirCategoria(descricao) : null, forma, quando: data?.valor ?? null, texto: t, parcelas: parcelas && parcelas >= 2 ? Math.min(48, parcelas) : null, fixo }
    }
    let data = acharDataFalada(t)
    const ontem = /(^|\s)(anteontem|ontem)(?=\s|$)/.exec(t)
    if (!data && ontem) data = { valor: { tipo: 'daqui', dias: ontem[2] === 'anteontem' ? -2 : -1 }, inicio: ontem.index + (ontem[1] ?? '').length, fim: ontem.index + (ontem[0] ?? '').length }
    // "lança uma despesa de 300 pra dia 15": é conta para pagar depois (A pagar), não gasto.
    const futuro = data && (data.valor.tipo === 'dia' || data.valor.dias > 0)
    if (!(futuro && !passado)) {
      const semData = tirar(t, data)
      const valor = acharValor(semData)
      let sobra = tirar(semData, valor)
      const forma = formaFalada(sobra)
      sobra = sobra
        .replace(/\b(?:no|na|em|pelo|pela|com|de)?\s*(?:pix|dinheiro|especie|cartao de credito|cartao de debito|cartao|credito|debito|boleto|transferencia)\b/g, ' ')
        .replace(/\b(gastei|gastamos|gastou|gasto|gastos|despesa|despesas|paguei|pagamos|lanca|lancar|lance|anota|anotar|anote|registra|registrar|registre|bota|botar|poe|coloca|colocar|hoje|ontem|anteontem|reais|real|ja)\b/g, ' ')
        .replace(/(^|\s)r\$(?=\s|$)/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
      const descricao = limparPontas(sobra) || null
      return { tipo: 'gasto', valor: valor?.valor ?? null, descricao, categoria: descricao ? sugerirCategoria(descricao) : null, forma, quando: data?.valor ?? null, texto: t }
    }
  }

  // Marcar paga / recebida
  const paga = /^(?:marca|marcar|marque|da baixa (?:n[ao]|em)|dar baixa (?:n[ao]|em)|baixa)\s+(?:a|o|as|os)?\s*(.+?)\s+(?:como\s+)?(paga|pago|pagas|pagos|quitad[ao]s?)$/.exec(t) ?? /^(?:ja\s+)?paguei\s+(?:a|o|as|os)?\s*(.+)$/.exec(t)
  if (paga && !acharValor(paga[1] ?? '', 50)) return { tipo: 'marcar_paga', termo: limparPontas((paga[1] ?? '').replace(/\bconta( de)?\b/, ' ').replace(/\s+/g, ' ').trim()) }
  const recebida = /^(?:marca|marcar|marque)\s+(?:a|o|as|os)?\s*(.+?)\s+(?:como\s+)?(recebid[ao]s?)$/.exec(t) ?? /^(?:ja\s+)?recebi\s+(?:a\s+parcela\s+)?(?:do|da|de|o|a)\s+(.+)$/.exec(t) ?? /^(?:o|a)?\s*(.+?)\s+(?:ja\s+)?(?:me\s+)?pagou$/.exec(t)
  if (recebida) return { tipo: 'marcar_recebida', termo: limparPontas(recebida[1] ?? '') }

  // Lançar a receber: "o joão vai me pagar 300 dia 15", "lança que a maria me deve 500"
  const vaiPagar = /^(?:lanca|lancar|anota|anotar|registra|registrar)?\s*(?:que\s+)?(?:o|a)?\s*([a-z][a-z ]{1,40}?)\s+(?:vai me pagar|vai pagar|me deve|ta me devendo|esta me devendo|ficou de pagar|ficou de me pagar)\b(.*)$/.exec(t)
  if (vaiPagar && !/^(quem|que|o que|alguem|ninguem|quanto|quantos|quantas|tem alguem)$/.test(limparPontas(vaiPagar[1] ?? ''))) {
    const resto = vaiPagar[2] ?? ''
    const data = acharDataFalada(resto)
    const semData = tirar(resto, data)
    const valor = acharValor(semData)
    let sobra = tirar(semData, valor)
    sobra = limparPontas(sobra.replace(/\b(reais|referente|do|da|pelo|pela)\b/g, ' ').replace(/\s+/g, ' ').trim())
    return { tipo: 'lancar_receber', quem: capitalizar(limparPontas(vaiPagar[1] ?? '')), descricao: sobra ? sobra.charAt(0).toUpperCase() + sobra.slice(1) : null, valor: valor?.valor ?? null, vencimento: data?.valor ?? null }
  }
  if (RE_LANCAR.test(t) && /\b(receber|recebimento|entrada)\b/.test(t)) {
    const resto = t.replace(RE_LANCAR, '')
    const data = acharDataFalada(resto)
    const semData = tirar(resto, data)
    const valor = acharValor(semData)
    const sobra = limparPontas(tirar(semData, valor).replace(/\b(uma|um|conta|a receber|receber|recebimento|entrada|reais)\b/g, ' ').replace(/\s+/g, ' ').trim())
    return { tipo: 'lancar_receber', quem: capitalizar(sobra), descricao: null, valor: valor?.valor ?? null, vencimento: data?.valor ?? null }
  }

  // Lançar a pagar: "lança uma conta de luz de 150 pra dia 10", "anota boleto do fornecedor 800 amanhã"
  if (RE_LANCAR.test(t) && /\b(conta|boleto|despesa|gasto|pagamento|pagar|fatura)\b/.test(t)) {
    const resto = t.replace(RE_LANCAR, '')
    const data = acharDataFalada(resto)
    const semData = tirar(resto, data)
    const valor = acharValor(semData)
    const sobra = limparPontas(
      tirar(semData, valor)
        .replace(/\b(uma|um|nova|novo|conta|contas|boleto|despesa|gasto|pagamento|a pagar|pagar|fatura|vence|vencendo|vencimento|que|reais)\b/g, ' ')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    return { tipo: 'lancar_pagar', descricao: sobra ? sobra.charAt(0).toUpperCase() + sobra.slice(1) : 'Conta', valor: valor?.valor ?? null, vencimento: data?.valor ?? null }
  }

  // Decisão de compra: "vale a pena comprar um iphone 13 128 por 2000 bateria 88?"
  const modelo = acharModelo(t)
  if (modelo && /\b(vale a pena|compensa|devo comprar|posso comprar|compro|compraria|bom negocio|fecho|fecharia|pago|pagaria|negocio|ta bom|esta bom|e bom)\b/.test(t)) {
    let resto = tirar(t, modelo)
    const bateria = acharBateria(resto)
    resto = tirar(resto, bateria)
    const cap = acharCapacidade(resto)
    resto = tirar(resto, cap)
    const preco = acharValor(resto, 150)
    return { tipo: 'decidir_compra', modelo: modelo.valor, capacidadeGb: cap?.valor ?? null, preco: preco?.valor ?? null, bateria: bateria?.valor ?? null }
  }

  // Investimento
  if (/\b(divi(de|dir|sao|da) (do |o )?lucro|quanto (vai|fica|sobra) (pra|para) (mim|reinvestir|a loja)|(meu|o meu) salario|quanto (eu )?(posso|devo) (tirar|ganhar)|pro labore|prolabore|reinvest)/.test(t)) {
    return { tipo: 'dividir_lucro', periodo: acharPeriodo(t, 'mes'), salario: !/\bdivi(de|dir|sao|da)\b/.test(t) }
  }
  if (/(qual|que|quais) (modelo|modelos|iphone|iphones|aparelho|aparelhos).*(retorno|rende|rendem|lucro|da mais|dao mais|gira|giram)|melhor(es)? investimento|onde (investir|colocar|aplicar) (o )?(meu )?dinheiro|retorno (por|de cada) modelo|ranking/.test(t)) {
    return { tipo: 'retorno_modelos' }
  }
  if (/\b(investir|invisto|investisse|investimento|aplicar|aplico|aplicasse|colocar|coloco|colocasse|botar|boto|botasse)\b/.test(t)) {
    const valor = acharValor(t, 100)
    if (valor) {
      const m = acharModelo(tirar(t, valor))
      const capacidade = m ? (acharCapacidade(tirar(tirar(t, valor), m))?.valor ?? null) : null
      return { tipo: 'investir', valor: valor.valor, modelo: m?.valor ?? null, capacidadeGb: capacidade }
    }
  }
  return null
}

/** Pergunta curta que continua a anterior: "e no mês passado?", "e o 256?", "e por 1.800?". */
function continuacao(t: string, anterior: Comando | null | undefined): Comando | null {
  if (anterior && (anterior.tipo === 'mensagem_anuncio' || anterior.tipo === 'mensagem_cobranca') && /^(outra|outro|outro jeito|de outro jeito|outra (mensagem|versao|forma)|muda|mais uma|escreve outra|tenta de novo)$/.test(t)) {
    return { ...anterior, variacao: (anterior.variacao ?? 0) + 1 }
  }
  if (!anterior || !/^e\s/.test(t) || t.split(' ').length > 7) return null
  const resto = t.replace(/^e\s+/, '')
  if (anterior.tipo === 'lucro' || anterior.tipo === 'vendas' || anterior.tipo === 'dividir_lucro') {
    const p = acharPeriodo(resto, 'mes')
    if (/hoje|ontem|semana|mes|ano/.test(resto)) return { ...anterior, periodo: p }
  }
  if (anterior.tipo === 'quanto_gastei') {
    const mesNovo = /\b(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|mes passado|esse mes|este mes)\b/.test(resto)
    const categoria = /\boutros\b/.test(resto) ? 'Outros' : sugerirCategoria(resto)
    if (/\b(todos|tudo|geral|total)\b/.test(resto)) return { ...anterior, categoria: null, texto: mesNovo ? resto : anterior.texto }
    if (mesNovo || categoria) return { tipo: 'quanto_gastei', categoria: categoria ?? anterior.categoria, texto: mesNovo ? resto : anterior.texto }
  }
  if (anterior.tipo === 'pagar' || anterior.tipo === 'receber') {
    if (/hoje|semana|mes|atrasad|vencid/.test(resto)) return { ...anterior, quando: /atrasad|vencid/.test(resto) ? 'atrasadas' : /hoje/.test(resto) ? 'hoje' : /mes/.test(resto) ? 'mes' : 'semana' }
    if (/\b(receber|a receber)\b/.test(resto)) return { tipo: 'receber', quando: anterior.quando }
    if (/\b(pagar|a pagar)\b/.test(resto)) return { tipo: 'pagar', quando: anterior.quando }
  }
  if (anterior.tipo === 'tem_modelo' || anterior.tipo === 'mercado' || anterior.tipo === 'decidir_compra' || anterior.tipo === 'investir') {
    const modelo = acharModelo(resto)
    const cap = acharCapacidade(modelo ? tirar(resto, modelo) : resto)
    const valor = anterior.tipo === 'decidir_compra' || anterior.tipo === 'investir' ? acharValor(tirar(tirar(resto, modelo), cap), 100) : null
    if (!modelo && !cap && !valor) return null
    if (anterior.tipo === 'decidir_compra') {
      return { ...anterior, modelo: modelo?.valor ?? anterior.modelo, capacidadeGb: cap?.valor ?? (modelo ? null : anterior.capacidadeGb), preco: valor?.valor ?? anterior.preco }
    }
    if (anterior.tipo === 'investir') {
      return { ...anterior, modelo: modelo?.valor ?? anterior.modelo, capacidadeGb: cap?.valor ?? (modelo ? null : anterior.capacidadeGb), valor: valor?.valor ?? anterior.valor }
    }
    return { ...anterior, modelo: modelo?.valor ?? anterior.modelo, capacidadeGb: cap?.valor ?? (modelo ? null : anterior.capacidadeGb) }
  }
  return null
}

/** O mesmo trecho como foi escrito (com acento e maiúscula): "joao" volta a ser "João". */
export function trechoOriginal(bruto: string, trecho: string): string {
  const alvo = trecho.split(' ').filter(Boolean)
  if (!alvo.length) return trecho
  const palavras = bruto.split(/\s+/).map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')).filter(Boolean)
  const norm = palavras.map((w) => normalizar(w))
  for (let i = 0; i + alvo.length <= norm.length; i++) {
    if (alvo.every((a, j) => norm[i + j] === a)) return palavras.slice(i, i + alvo.length).join(' ')
  }
  return trecho
}

const maiuscula = (t: string) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t)

/** Devolve nomes e descrições com a grafia que o Pedro usou. */
function comGrafiaOriginal(c: Comando, bruto: string): Comando {
  if (c.tipo === 'lancar_receber') {
    const quem = trechoOriginal(bruto, normalizar(c.quem))
    return { ...c, quem: quem.split(' ').map(maiuscula).join(' '), descricao: c.descricao ? maiuscula(trechoOriginal(bruto, normalizar(c.descricao))) : null }
  }
  if (c.tipo === 'lancar_pagar') return { ...c, descricao: maiuscula(trechoOriginal(bruto, normalizar(c.descricao))) }
  if (c.tipo === 'gasto' && c.descricao) return { ...c, descricao: maiuscula(trechoOriginal(bruto, c.descricao)) }
  return c
}

/** Transforma a frase num comando. `dono` decide quais telas valem (as de dinheiro são só do dono).
 * `anterior` é o último comando da conversa, para entender continuações ("e no mês passado?"). */
export function interpretarComando(bruto: string, dono = true, anterior?: Comando | null): Comando {
  const t = prepararFala(bruto).replace(/^(jarvis|ei jarvis|oi jarvis|ok jarvis)\s+/, '').trim()
  if (!t) return { tipo: 'nao_entendi', texto: bruto }
  const seguida = continuacao(t, anterior)
  if (seguida) return seguida

  if (/^(ajuda|socorro|comandos|o que (voce|vc|tu)? ?(faz|sabe fazer|pode fazer|consegue)|como (funciona|usar|te uso)|me ajuda)\b/.test(t)) return { tipo: 'ajuda' }
  if (/\b(o que|oq|quais?)( (mais|tanto|todo|tudo))? ?(voce|vc|tu|o jarvis)? ?(faz|sabe fazer|pode fazer|consegue fazer|consegue|sabe)\b|\b(suas|tuas) (funcoes|funcionalidades|habilidades)\b|\bcomo (eu )?(te uso|uso voce|usar o jarvis)\b|\bme (fala|fale|diz|diga|mostra|mostre) (o que|oq|tudo que|quais)\b.*\b(faz|pode|consegue|sabe)\b/.test(t)) return { tipo: 'ajuda' }
  if (/^(oi|ola|opa|bom dia|boa tarde|boa noite|e ai|eae|salve|jarvis|fala|tudo bem|beleza)( jarvis)?$/.test(t)) return { tipo: 'saudacao' }

  const abrir = RE_ABRIR.exec(t)
  if (abrir) {
    const tela = acharTela((abrir[1] ?? ''), dono)
    if (tela) return { tipo: 'abrir', tela }
  }

  const novo = comandosNovos(t)
  if (novo) return comGrafiaOriginal(novo, bruto)

  if (RE_CADASTRAR.test(t)) {
    const rascunho = lerCadastro(t)
    if (rascunho) return { tipo: 'cadastrar', rascunho }
    if (/\b(aparelho|iphone|celular|estoque)\b/.test(t)) return { tipo: 'cadastrar_sem_modelo' }
  }

  const vender = RE_VENDER.exec(t)
  if (vender) {
    const termo = (vender[1] ?? '').replace(/^(o|a|um|uma|do|da|esse|este|aparelho)\s+/, '').trim()
    return { tipo: 'vender', termo: termo || null }
  }

  const buscar = RE_BUSCAR.exec(t)
  if (buscar) return { tipo: 'buscar', termo: (buscar[1] ?? '').replace(/^(o|a|os|as|pelo|pela|por)\s+/, '').trim() }

  if (/\bmei\b|limite (do|de) faturamento|microempreendedor/.test(t)) return { tipo: 'mei' }
  if (/\bentregas?\b/.test(t) && !/checklist|foto/.test(t)) return { tipo: 'entregas' }
  if (/\bdescontos?\b/.test(t) && /\b(dei|dado|dados|demos|dando|quanto|total|mes|semana|hoje|ontem|ano)\b/.test(t)) return { tipo: 'descontos', periodo: acharPeriodo(t) }
  if (
    /custo (de |do |pra |para )?(segurar|deixar parado|estoque parado|dinheiro parado|capital parado|ficar parado)|(quanto|o que) (me )?(custa|custou|ta custando|esta custando) (segurar|deixar|o estoque|ter o estoque|o parado)|idade do estoque|saude do estoque|\bliquidez\b|vende mais rapido|giro do estoque/.test(
      t,
    )
  )
    return { tipo: 'custo_parado' }

  if (/\blucr|\bganhei\b|\bganhamos\b|\bmargem\b/.test(t)) return { tipo: 'lucro', periodo: acharPeriodo(t) }
  if (/\b(quanto|quantos|quantas)\b.*\b(vend|fatur)|\bfaturamento\b|\bfaturei\b|\breceita\b|\bvendas (de|da|do|desse|dessa|deste|desta|hoje|ontem|no|na)\b|\bvendi\b/.test(t)) {
    return { tipo: 'vendas', periodo: acharPeriodo(t) }
  }

  if (/o que (eu )?(devo |posso )?comprar|qual (modelo|iphone|aparelho|celular)? ?(devo |vale |posso )?comprar|que (modelo|iphone) comprar|compro qual|vale a pena comprar|sugest\w* de compra/.test(t)) {
    return { tipo: 'o_que_comprar' }
  }
  if (/\b(quanto|posso|da pra|da para|consigo|pode|limite)\b.*\b(gastar|comprar|investir|compra)\b|\bprevis/.test(t)) return { tipo: 'pode_gastar' }
  if (/\bcaixa\b|\bsaldo\b|dinheiro (em caixa|disponivel|na conta|livre)|^quanto (eu )?tenho( de dinheiro| em dinheiro)?$/.test(t)) return { tipo: 'caixa' }

  if (/\bpagar\b|\bboleto|\bdespesa|\bvenc(e|endo|imento|id)|contas? (a|pra|para) pagar|\bdevo\b/.test(t)) return { tipo: 'pagar', quando: acharQuando(t) }
  if (/\breceber\b|me deve|\bdevendo\b|\bfiado\b|a receber/.test(t)) return { tipo: 'receber', quando: acharQuando(t) }

  if (/\baviso|\balerta|\bpendenc/.test(t)) return { tipo: 'avisos' }
  if (/\bparad|\bencalh|\bdemor|mais tempo no estoque|sem vender|nao vend|\bvelhos?\b/.test(t)) return { tipo: 'parados' }

  const modelo = acharModelo(t)
  if (modelo) {
    const capacidade = acharCapacidade(tirar(t, modelo))?.valor ?? null
    if (/\bpreco|\bvale\b|\bvalor|\bmercado|\btabela|quanto (custa|ta|esta|sai|cobram|cobro)|por quanto|\bmediana/.test(t)) {
      return { tipo: 'mercado', modelo: modelo.valor, capacidadeGb: capacidade }
    }
    return { tipo: 'tem_modelo', modelo: modelo.valor, capacidadeGb: capacidade }
  }

  if (/\bestoque\b|(quantos|quantas) (aparelhos|iphones|celulares)|(aparelhos|iphones|celulares) (eu )?(tenho|temos)|dinheiro (parado|preso)|\bcapital\b/.test(t)) return { tipo: 'estoque' }

  const tela = acharTela(t, dono)
  if (tela) return { tipo: 'abrir', tela }

  // Um código (A05), um final de IMEI ou um nome: vira busca.
  if (/^[a-z]\d{2,4}$/.test(t) || /\d{4,}/.test(t)) return { tipo: 'buscar', termo: t }
  if (abrir) return { tipo: 'buscar', termo: (abrir[1] ?? '') }
  return { tipo: 'nao_entendi', texto: bruto }
}

/** Exemplos por assunto, nas abas do JARVIS (pedido do Pedro: organizar por tipo). */
export const ABAS_JARVIS: { id: string; titulo: string; exemplos: string[] }[] = [
  { id: 'hoje', titulo: 'Hoje', exemplos: ['O que eu faço agora?', 'Resumo do dia', 'Quais entregas tenho hoje?', 'Quais são os avisos?', 'O que tenho para pagar hoje?', 'Quanto dá para gastar hoje?'] },
  { id: 'dinheiro', titulo: 'Dinheiro', exemplos: ['Quanto lucrei esse mês?', 'E no mês passado?', 'Quanto tenho no caixa?', 'Gastei 60 de gasolina', 'Quanto gastei com anúncio em dezembro?', 'Quanto preciso vender esse mês?', 'Quanto posso tirar pra mim?', 'Quanto dei de desconto esse mês?', 'Quanto falta para o limite do MEI?', 'Divide o lucro do mês', 'Tira 300 pra mim'] },
  { id: 'comprar', titulo: 'Comprar', exemplos: ['Vale a pena comprar iPhone 13 128 por 2.000 bateria 88?', 'Qual modelo dá mais retorno?', 'Se eu investir 5 mil, quanto volta?', 'Quanto vale o iPhone 14 128?'] },
  { id: 'estoque', titulo: 'Estoque', exemplos: ['Quais aparelhos estão parados?', 'Quanto custa segurar o estoque parado?', 'Abre o inventário', 'Tem iPhone 13 de 128?', 'Cadastra iPhone 13 128 azul bateria 89 por 2.100', 'Muda o preço do A10 para 5.290', 'Vender o A05'] },
  { id: 'contas', titulo: 'Contas', exemplos: ['Lança conta de luz de 150 pra dia 10', 'O João vai me pagar 300 dia 15', 'Marca o aluguel como pago', 'Quem está me devendo?'] },
  { id: 'mensagens', titulo: 'Mensagens', exemplos: ['Escreve uma mensagem do A10', 'Cobra o Carlos', 'Procura Maria'] },
]

export const EXEMPLOS_JARVIS = [
  'O que eu faço agora?',
  'Quanto lucrei esse mês?',
  'Quanto dá para gastar hoje?',
  'Quais aparelhos estão parados?',
  'Tem iPhone 13 de 128?',
  'Quanto vale o iPhone 14 128?',
  'Cadastra iPhone 13 128 azul bateria 89 por 2.100',
  'O que tenho para pagar essa semana?',
  'Abre a previsão de caixa',
  'Vender o A05',
  'Procura Maria',
]

/**
 * Print de anúncio (Marketplace, OLX, WhatsApp) lido pelo leitor de texto: tira modelo, capacidade,
 * bateria e preço para a decisão de compra. null quando não acha o modelo.
 */
export function lerAnuncioDoPrint(textoLido: string): Extract<Comando, { tipo: 'decidir_compra' }> | null {
  const bruto = textoLido.replace(/\r/g, ' ')
  const precoRs = /r\$\s*([\d.]{3,9}(?:,\d{2})?)/i.exec(bruto)
  const t = prepararFala(bruto)
  const modelo = acharModelo(t)
  if (!modelo) return null
  let resto = tirar(t, modelo)
  const bateria = acharBateria(resto)
  resto = tirar(resto, bateria)
  const cap = acharCapacidade(resto)
  resto = tirar(resto, cap)
  let preco = precoRs ? lerValor(precoRs[1] ?? '') : null
  if (preco !== null && preco < 150) preco = null
  if (preco === null) preco = acharValor(resto, 300)?.valor ?? null
  return { tipo: 'decidir_compra', modelo: modelo.valor, capacidadeGb: cap?.valor ?? null, preco, bateria: bateria?.valor ?? null }
}
