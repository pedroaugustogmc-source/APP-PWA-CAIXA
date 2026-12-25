import { MODELOS_APPLE, type ModeloApple } from '../loja/lib/catalogo-apple'
import { lerValor, normalizar, TELAS } from './buscaUniversal'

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

/** Transforma a frase num comando. `dono` decide quais telas valem (as de dinheiro são só do dono). */
export function interpretarComando(bruto: string, dono = true): Comando {
  const t = prepararFala(bruto).replace(/^(jarvis|ei jarvis|oi jarvis|ok jarvis)\s+/, '').trim()
  if (!t) return { tipo: 'nao_entendi', texto: bruto }

  if (/^(ajuda|socorro|comandos|o que (voce|vc|tu)? ?(faz|sabe fazer|pode fazer|consegue)|como (funciona|usar|te uso)|me ajuda)\b/.test(t)) return { tipo: 'ajuda' }
  if (/^(oi|ola|opa|bom dia|boa tarde|boa noite|e ai|eae|salve|jarvis|fala|tudo bem|beleza)( jarvis)?$/.test(t)) return { tipo: 'saudacao' }

  const abrir = RE_ABRIR.exec(t)
  if (abrir) {
    const tela = acharTela((abrir[1] ?? ''), dono)
    if (tela) return { tipo: 'abrir', tela }
  }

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

  if (/\baviso|\balerta|\bpendenc|o que (eu )?(tenho|preciso|falta) (que |pra |para )?fazer|resumo do dia|como (esta|ta) (a loja|o dia|tudo|as coisas)/.test(t)) return { tipo: 'avisos' }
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

export const EXEMPLOS_JARVIS = [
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
