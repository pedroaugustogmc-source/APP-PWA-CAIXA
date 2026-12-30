import { normalizar } from './buscaUniversal'
import type { ContaPagar } from '../types/domain'

/** Minúsculas, sem acento e sem pontuação ("Pró-labore" → "pro labore"). */
function limpo(texto: string | null | undefined): string {
  return normalizar(texto).replace(/[^a-z0-9$ ]+/g, ' ').replace(/\s+/g, ' ').trim()
}

// Gastos da loja (pedido do Pedro, 26/12/2026; aprovou todas as sugestões). O gasto é uma conta a pagar já
// paga: o que se lança em Gastos aparece em "A pagar" como paga, e a conta paga em "A pagar" aparece aqui.
// Os números desta tela são os mesmos das "despesas" do Resumo: nada é contado duas vezes.

export const CATEGORIAS_GASTO = [
  'Anúncios',
  'Transporte e entrega',
  'Ferramentas e material de foto',
  'Embalagem e brinde',
  'Internet e telefone',
  'Banco e maquininha',
  'Contador e impostos',
  'Garantia',
  'Outros',
] as const
export type CategoriaGasto = (typeof CATEGORIAS_GASTO)[number]

/** Exemplo curto de cada categoria, para escolher sem pensar. */
export const EXEMPLO_CATEGORIA: Record<CategoriaGasto, string> = {
  Anúncios: 'Impulsionar post, tráfego pago',
  'Transporte e entrega': 'Gasolina, Uber, mototáxi, frete',
  'Ferramentas e material de foto': 'Fundo, ring light, tripé, chave',
  'Embalagem e brinde': 'Caixa, sacola, brinde',
  'Internet e telefone': 'Internet, plano do celular',
  'Banco e maquininha': 'Tarifa do banco, aluguel da maquininha',
  'Contador e impostos': 'Contador, DAS do MEI, alvará',
  Garantia: 'Conserto de aparelho já vendido',
  Outros: 'Luz, aluguel e o que não cabe nas outras',
}

export const FORMAS_PAGAMENTO = [
  { id: 'pix', rotulo: 'Pix' },
  { id: 'dinheiro', rotulo: 'Dinheiro' },
  { id: 'debito', rotulo: 'Débito' },
  { id: 'credito', rotulo: 'Crédito' },
  { id: 'boleto', rotulo: 'Boleto' },
  { id: 'transferencia', rotulo: 'Transferência' },
  { id: 'outro', rotulo: 'Outro' },
] as const
export type FormaPagamento = (typeof FORMAS_PAGAMENTO)[number]['id']

export function rotuloForma(forma: string | null | undefined): string | null {
  return FORMAS_PAGAMENTO.find((f) => f.id === forma)?.rotulo ?? null
}

/** Forma de pagamento dita na frase: "no pix", "em dinheiro", "no cartão de crédito", "no débito". */
export function formaFalada(texto: string): FormaPagamento | null {
  const t = limpo(texto)
  if (/\bpix\b/.test(t)) return 'pix'
  if (/\b(dinheiro|especie|em maos)\b/.test(t)) return 'dinheiro'
  if (/\bdebito\b/.test(t)) return 'debito'
  if (/\b(credito|cartao)\b/.test(t)) return 'credito'
  if (/\bboleto\b/.test(t)) return 'boleto'
  if (/\b(transferencia|ted)\b/.test(t)) return 'transferencia'
  return null
}

// Palavras de cada categoria, na ordem em que são conferidas ("taxa da maquininha" é banco, não imposto).
const PALAVRAS: [CategoriaGasto, RegExp][] = [
  ['Garantia', /\bgarantia\b/],
  ['Anúncios', /\b(anuncio|anuncios|anunciar|impulsion\w*|trafego|ads|patrocinad\w*|campanha|meta|instagram pago)\b/],
  ['Banco e maquininha', /\b(banco|bancaria|bancario|tarifa|tarifas|maquininha|maquina de cartao|moderninha|stone|cielo|pagseguro|infinitepay|mercado pago|anuidade|cesta de servicos)\b/],
  ['Contador e impostos', /\b(contador|contadora|contabilidade|contabil|imposto|impostos|das do mei|das mei|guia do das|boleto do das|mei|alvara|prefeitura|iss|nota fiscal|cnpj|receita federal)\b/],
  ['Internet e telefone', /\b(internet|wifi|wi fi|fibra|telefone|plano do celular|plano de celular|chip|recarga|dados moveis)\b/],
  ['Transporte e entrega', /\b(gasolina|combustivel|etanol|diesel|abastec\w*|uber|99 pop|99pop|taxi|mototaxi|moto taxi|onibus|passagem|frete|correios|sedex|entrega|entregas|entregador|motoboy|estacionamento|pedagio|transporte|corrida|oleo da moto|borracharia)\b/],
  ['Embalagem e brinde', /\b(embalagem|embalagens|caixa|caixinha|caixas|sacola|sacolas|saquinho|plastico bolha|brinde|brindes|adesivo|adesivos|cartao de agradecimento|lacre|lacres)\b/],
  ['Ferramentas e material de foto', /\b(ferramenta|ferramentas|chave|chaves|parafusadeira|fundo infinito|fundo de foto|ring light|iluminacao|tripe|softbox|fotografia|material de foto|estudio|lupa|alcool isopropilico|kit de limpeza|soprador)\b/],
]

/** Categoria sugerida pelas palavras do texto; null quando nada combina. */
export function sugerirCategoria(texto: string | null | undefined): CategoriaGasto | null {
  const t = limpo(texto)
  if (!t) return null
  if (/\bconta de (luz|energia|agua)\b|\baluguel\b(?!.*maquin)/.test(t)) return 'Outros'
  for (const [categoria, re] of PALAVRAS) if (re.test(t)) return categoria
  return null
}

/** A categoria do gasto: a escolhida (se for uma das fixas) ou a que as palavras indicam; senão, Outros. */
export function categoriaDoGasto(c: { categoria: string | null; descricao: string }): CategoriaGasto {
  const escolhida = limpo(c.categoria)
  if (escolhida) {
    const exata = CATEGORIAS_GASTO.find((cat) => limpo(cat) === escolhida)
    if (exata) return exata
  }
  return sugerirCategoria(`${c.categoria ?? ''} ${c.descricao}`) ?? 'Outros'
}

/* ---------- Meses ---------- */

export interface MesRef {
  ano: number
  /** 1 a 12 */
  mes: number
}

const NOMES_MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

export function mesDe(iso: string): MesRef {
  return { ano: Number(iso.slice(0, 4)), mes: Number(iso.slice(5, 7)) }
}
export function mesAnterior(m: MesRef): MesRef {
  return m.mes === 1 ? { ano: m.ano - 1, mes: 12 } : { ano: m.ano, mes: m.mes - 1 }
}
export function mesSeguinte(m: MesRef): MesRef {
  return m.mes === 12 ? { ano: m.ano + 1, mes: 1 } : { ano: m.ano, mes: m.mes + 1 }
}
export function chaveMes(m: MesRef): string {
  return `${m.ano}-${String(m.mes).padStart(2, '0')}`
}
export function mesmoMes(a: MesRef, b: MesRef): boolean {
  return a.ano === b.ano && a.mes === b.mes
}
export function nomeMes(m: MesRef, comAno = true): string {
  return comAno ? `${NOMES_MES[m.mes - 1]} de ${m.ano}` : (NOMES_MES[m.mes - 1] ?? '')
}
export function noMes(iso: string | null | undefined, m: MesRef): boolean {
  return !!iso && iso.slice(0, 7) === chaveMes(m)
}
/** "dezembro" (do ano de hoje ou do passado mais perto), a partir do nome falado. */
export function mesFalado(texto: string, hoje: string): MesRef | null {
  const t = limpo(texto)
  const atual = mesDe(hoje)
  if (/\b(esse|este|nesse|neste|desse|deste) mes\b|\bmes atual\b|\bno mes\b$/.test(t)) return atual
  if (/\bmes passado\b|\bultimo mes\b/.test(t)) return mesAnterior(atual)
  const nomes = NOMES_MES.map((n) => normalizar(n))
  for (let i = 0; i < 12; i++) {
    if (new RegExp(`\\b${nomes[i]}\\b`).test(t)) {
      const anoDito = /\b(20\d\d)\b/.exec(t)
      const mes = i + 1
      const ano = anoDito ? Number(anoDito[1]) : mes > atual.mes ? atual.ano - 1 : atual.ano
      return { ano, mes }
    }
  }
  return null
}

/* ---------- Os gastos ---------- */

type ContaGasto = Pick<ContaPagar, 'id' | 'descricao' | 'categoria' | 'valor' | 'status' | 'data_pagamento'> & Partial<Pick<ContaPagar, 'created_at' | 'recorrente' | 'forma_pagamento' | 'comprovante_path'>>

const centavos = (v: number | string) => Math.round(Number(v) * 100)
const reaisDe = (c: number) => c / 100

/** Gasto = conta já paga (com a data do pagamento). */
export function ehGasto(c: Pick<ContaPagar, 'status' | 'data_pagamento'>): boolean {
  return c.status === 'quitada' && !!c.data_pagamento
}

/** Gastos do mês, do mais novo para o mais antigo. */
export function gastosDoMes<T extends ContaGasto>(contas: T[], m: MesRef): T[] {
  return contas
    .filter((c) => ehGasto(c) && noMes(c.data_pagamento, m))
    .sort((a, b) => (b.data_pagamento ?? '').localeCompare(a.data_pagamento ?? '') || (b.created_at ?? '').localeCompare(a.created_at ?? ''))
}

export function totalDe(contas: Pick<ContaPagar, 'valor'>[]): number {
  return reaisDe(contas.reduce((t, c) => t + centavos(c.valor), 0))
}

export type NivelOrcamento = 'sem' | 'ok' | 'perto' | 'passou'

export interface LinhaCategoria {
  categoria: CategoriaGasto
  total: number
  quantidade: number
  orcamento: number | null
  /** Quanto do orçamento já foi (1 = 100%); null sem orçamento. */
  uso: number | null
  nivel: NivelOrcamento
}

export function nivelDoOrcamento(total: number, orcamento: number | null): { uso: number | null; nivel: NivelOrcamento } {
  if (!orcamento || orcamento <= 0) return { uso: null, nivel: 'sem' }
  const uso = total / orcamento
  return { uso, nivel: uso > 1 ? 'passou' : uso >= 0.8 ? 'perto' : 'ok' }
}

export interface ResumoGastos {
  mes: MesRef
  total: number
  quantidade: number
  totalAnterior: number
  /** total − mês anterior (positivo = gastou mais). */
  diferenca: number
  /** Variação em relação ao mês anterior (0,15 = 15% a mais); null quando o mês anterior foi zero. */
  variacao: number | null
  /** Categorias com gasto ou com orçamento, da que mais gastou para a que menos gastou. */
  categorias: LinhaCategoria[]
  vendas: number
  /** Gastos do mês ÷ vendas do mês; null sem venda. */
  custoPorVenda: number | null
}

export function resumoGastos(contas: ContaGasto[], m: MesRef, orcamentos: Partial<Record<CategoriaGasto, number>>, vendasNoMes: number): ResumoGastos {
  const doMes = gastosDoMes(contas, m)
  const anterior = gastosDoMes(contas, mesAnterior(m))
  const totalC = doMes.reduce((t, c) => t + centavos(c.valor), 0)
  const anteriorC = anterior.reduce((t, c) => t + centavos(c.valor), 0)
  const porCat = new Map<CategoriaGasto, { c: number; n: number }>()
  for (const g of doMes) {
    const cat = categoriaDoGasto(g)
    const atual = porCat.get(cat) ?? { c: 0, n: 0 }
    porCat.set(cat, { c: atual.c + centavos(g.valor), n: atual.n + 1 })
  }
  const categorias: LinhaCategoria[] = CATEGORIAS_GASTO.filter((cat) => porCat.has(cat) || (orcamentos[cat] ?? 0) > 0)
    .map((cat) => {
      const total = reaisDe(porCat.get(cat)?.c ?? 0)
      const orcamento = orcamentos[cat] ?? null
      return { categoria: cat, total, quantidade: porCat.get(cat)?.n ?? 0, orcamento, ...nivelDoOrcamento(total, orcamento) }
    })
    .sort((a, b) => b.total - a.total || CATEGORIAS_GASTO.indexOf(a.categoria) - CATEGORIAS_GASTO.indexOf(b.categoria))
  const total = reaisDe(totalC)
  return {
    mes: m,
    total,
    quantidade: doMes.length,
    totalAnterior: reaisDe(anteriorC),
    diferenca: reaisDe(totalC - anteriorC),
    variacao: anteriorC > 0 ? (totalC - anteriorC) / anteriorC : null,
    categorias,
    vendas: vendasNoMes,
    custoPorVenda: vendasNoMes > 0 ? reaisDe(Math.round(totalC / vendasNoMes)) : null,
  }
}

/** Orçamentos do mês que chegaram perto (80%) ou passaram, para os Avisos. */
export function orcamentosEmAlerta(contas: ContaGasto[], m: MesRef, orcamentos: Partial<Record<CategoriaGasto, number>>): LinhaCategoria[] {
  return resumoGastos(contas, m, orcamentos, 0).categorias.filter((l) => l.nivel === 'perto' || l.nivel === 'passou')
}

/* ---------- O que não é gasto ---------- */

export interface NaoEGasto {
  tipo: 'aparelho' | 'acessorio' | 'retirada' | 'repasse' | 'taxa_venda'
  titulo: string
  texto: string
  para?: string
  rotulo?: string
}

/** Quando o que foi escrito não é gasto da loja, diz onde lançar (para o lucro sair certo). */
export function naoEGasto(texto: string | null | undefined): NaoEGasto | null {
  const t = limpo(texto)
  if (!t) return null
  const acessorio = /\b(capa|capas|capinha|capinhas|pelicula|peliculas|carregador|carregadores|cabo|cabos|fonte|fontes|fone|fones)\b/.test(t)
  if (acessorio && /\b(vender|revender|revenda|estoque|pra loja|para a loja)\b/.test(t) && !/\bbrinde/.test(t)) {
    return { tipo: 'acessorio', titulo: 'Acessório para vender não é gasto', texto: 'Ele entra no estoque de acessórios, com o custo, e o lucro sai na venda.', para: '/estoque/acessorios', rotulo: 'Abrir Acessórios' }
  }
  if (/\b(iphone|aparelho|celular|smartphone)\b/.test(t) && /\b(compr\w*|paguei|pagamento do)\b/.test(t) && !acessorio && !pareceConserto(t) && !/\bbrinde/.test(t) && !sugerirCategoria(t)) {
    return { tipo: 'aparelho', titulo: 'Compra de aparelho não é gasto', texto: 'Cadastre no Estoque com o custo dele. Assim o lucro da venda sai certo e o caixa bate.', para: '/estoque/aparelhos', rotulo: 'Ir para o Estoque' }
  }
  if (/\b(retirada|retirei|pro labore|prolabore|pra mim|para mim|meu salario|salario meu|uso pessoal|pessoal)\b/.test(t)) {
    return { tipo: 'retirada', titulo: 'Dinheiro para você é retirada, não gasto', texto: 'Registre em Resumo › Retiradas pessoais: sai do caixa, mas não diminui o lucro da loja.', para: '/financeiro/resumo', rotulo: 'Registrar retirada' }
  }
  if (/\b(repasse|consignad\w*|dono do aparelho|dona do aparelho)\b/.test(t)) {
    return { tipo: 'repasse', titulo: 'Repasse ao dono do consignado não é gasto', texto: 'Marque o repasse na consignação: o sistema já tira a sua comissão e acerta o caixa.', para: '/estoque/consignados', rotulo: 'Abrir Consignados' }
  }
  if (/\btaxa\b/.test(t) && /\b(venda|cartao|credito|debito|parcelamento|parcela|maquininha)\b/.test(t) && !/\b(aluguel|mensalidade|anuidade)\b/.test(t)) {
    return { tipo: 'taxa_venda', titulo: 'A taxa do cartão de cada venda já sai da venda', texto: 'Ela já é descontada no lucro de cada venda. Aqui entra só o que a maquininha cobra à parte, como aluguel ou mensalidade.' }
  }
  return null
}

/** Conserto de aparelho (tela, bateria, peça): se o aparelho está no estoque, vai no custo dele. */
export function pareceConserto(texto: string | null | undefined): boolean {
  const t = limpo(texto)
  if (!t || /\bgarantia\b/.test(t)) return false
  return /\b(conserto|consertar|consertei|reparo|reparar|assistencia|tecnico|troca de (tela|bateria|vidro|tampa|camera|lente|alto falante|conector|botao|face id)|tela nova|bateria nova|peca|pecas|frontal|placa)\b/.test(t)
}

/* ---------- Repetido ---------- */

const dia = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)))

/**
 * Um gasto que parece o mesmo do que está sendo lançado: mesmo valor, a até 2 dias, e mesma categoria
 * ou mesma descrição. Devolve o mais perto na data; null quando não há.
 */
export function pareceRepetido<T extends ContaGasto>(novo: { valor: number; categoria: CategoriaGasto; descricao: string; data: string }, existentes: T[], dias = 2): T | null {
  const v = centavos(novo.valor)
  const desc = limpo(novo.descricao)
  let melhor: { c: T; d: number } | null = null
  for (const c of existentes) {
    if (!ehGasto(c) || centavos(c.valor) !== v) continue
    const d = Math.abs(dia(c.data_pagamento!) - dia(novo.data)) / 86_400_000
    if (d > dias) continue
    if (categoriaDoGasto(c) !== novo.categoria && limpo(c.descricao) !== desc) continue
    if (!melhor || d < melhor.d) melhor = { c, d }
  }
  return melhor?.c ?? null
}
