// Lote "vendas" (aprovado pelo Pedro com SIM, 25/12/2026, noite): checklist de entrega, desconto dado,
// venda casada (capa + carregador, sem película), cliente reconhecido pelo telefone, travas contra erro de
// digitação, números por canal e por modelo e faturamento contra o limite do MEI. Tudo só no painel.
import { chaveTelefone } from './origemVenda'
import { diasEntre } from './calculations'

const r2 = (v: number) => Math.round(v * 100) / 100
const reais = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\u00a0/g, ' ')
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

/* ---------- 1. Checklist de entrega ---------- */
export const CHECKLIST_ENTREGA = [
  { id: 'face_id', titulo: 'Face ID testado na frente do cliente' },
  { id: 'icloud', titulo: 'Sem conta no iCloud (Buscar iPhone desligado)' },
  { id: 'acessorios', titulo: 'Acessórios combinados entregues' },
  { id: 'nota', titulo: 'Recibo ou nota entregue ao cliente' },
] as const
export type ItemChecklist = (typeof CHECKLIST_ENTREGA)[number]['id']
export type Checklist = Partial<Record<ItemChecklist | 'venda_antiga', boolean>>

export function checklistCompleto(c: Checklist): boolean {
  return c.venda_antiga === true || CHECKLIST_ENTREGA.every((i) => c[i.id] === true)
}

export function faltasDoChecklist(c: Checklist): string[] {
  if (c.venda_antiga) return []
  return CHECKLIST_ENTREGA.filter((i) => c[i.id] !== true).map((i) => i.titulo)
}

/* ---------- 2. Desconto dado ---------- */
export interface ItemPreco {
  nome: string
  quantidade: number
  precoTabela: number | null
  precoVendido: number
  custo: number
}

export interface DescontoItem {
  nome: string
  desconto: number
  lucroAntes: number
  lucroDepois: number
  /** Parte do lucro que o desconto levou (0 a 1, ou mais quando virou prejuízo). */
  fatiaDoLucro: number | null
}

export function descontoDoItem(i: ItemPreco): DescontoItem | null {
  if (i.precoTabela == null || !(i.precoTabela > i.precoVendido)) return null
  const q = Math.max(1, i.quantidade)
  const desconto = r2((i.precoTabela - i.precoVendido) * q)
  const lucroAntes = r2((i.precoTabela - i.custo) * q)
  const lucroDepois = r2((i.precoVendido - i.custo) * q)
  return { nome: i.nome, desconto, lucroAntes, lucroDepois, fatiaDoLucro: lucroAntes > 0 ? desconto / lucroAntes : null }
}

export function descontoDaVenda(itens: ItemPreco[]): { itens: DescontoItem[]; total: number } {
  const lista = itens.map(descontoDoItem).filter((x): x is DescontoItem => !!x)
  return { itens: lista, total: r2(lista.reduce((t, x) => t + x.desconto, 0)) }
}

export function textoDesconto(d: DescontoItem): string {
  const fatia = d.fatiaDoLucro === null ? '' : d.lucroDepois < 0 ? ' e virou prejuízo' : ` (${Math.round(d.fatiaDoLucro * 100)}% do lucro)`
  return `Desconto de ${reais(d.desconto)}: tirou ${reais(d.desconto)} do lucro${fatia}. Lucro ${reais(d.lucroAntes)} → ${reais(d.lucroDepois)}.`
}

/* ---------- 3. Venda casada: capa + carregador (sem película) ---------- */
export interface AcessorioVenda {
  id: string
  nome: string
  custo_unitario: number
  preco_venda: number
  quantidade_estoque: number
}

const PELICULA = /pel[ií]cula|vidro|3d|privacidade/i
const CAPA = /\b(capa|capinha|case)\b/i
const CARREGADOR = /\b(carregador|fonte|carregamento|adaptador de tomada)\b/i

function melhor(lista: AcessorioVenda[], re: RegExp): AcessorioVenda | null {
  const ok = lista.filter((a) => re.test(a.nome) && !PELICULA.test(a.nome) && a.quantidade_estoque > 0 && a.preco_venda > 0)
  // O que dá mais lucro primeiro (empate: o mais barato para o cliente).
  ok.sort((a, b) => b.preco_venda - b.custo_unitario - (a.preco_venda - a.custo_unitario) || a.preco_venda - b.preco_venda || a.nome.localeCompare(b.nome))
  return ok[0] ?? null
}

export interface VendaCasada {
  capa: AcessorioVenda | null
  carregador: AcessorioVenda | null
  custo: number
  preco: number
  lucro: number
  falta: ('capa' | 'carregador')[]
}

export function vendaCasada(acessorios: AcessorioVenda[]): VendaCasada {
  const capa = melhor(acessorios, CAPA)
  const carregador = melhor(acessorios, CARREGADOR)
  const itens = [capa, carregador].filter((x): x is AcessorioVenda => !!x)
  const custo = r2(itens.reduce((t, a) => t + Number(a.custo_unitario), 0))
  const preco = r2(itens.reduce((t, a) => t + Number(a.preco_venda), 0))
  const falta: VendaCasada['falta'] = []
  if (!capa) falta.push('capa')
  if (!carregador) falta.push('carregador')
  return { capa, carregador, custo, preco, lucro: r2(preco - custo), falta }
}

/* ---------- 4. Cliente reconhecido pelo telefone ---------- */
export interface VendaHistorico {
  id: string
  data_venda: string
  cliente_nome: string | null
  cliente_contato: string | null
  total: number
  itens: string[]
}

export interface ClienteConhecido {
  nome: string | null
  compras: number
  total: number
  ultima: string
  ultimosItens: string[]
}

export function clienteConhecido(contato: string, vendas: VendaHistorico[], clientes: { nome: string; contato: string | null }[] = []): ClienteConhecido | null {
  const chave = chaveTelefone(contato)
  if (!chave) return null
  const dele = vendas.filter((v) => chaveTelefone(v.cliente_contato) === chave).sort((a, b) => b.data_venda.localeCompare(a.data_venda))
  const cadastro = clientes.find((c) => chaveTelefone(c.contato) === chave)
  if (!dele.length && !cadastro) return null
  return {
    nome: dele.find((v) => v.cliente_nome?.trim())?.cliente_nome?.trim() ?? cadastro?.nome ?? null,
    compras: dele.length,
    total: r2(dele.reduce((t, v) => t + v.total, 0)),
    ultima: dele[0]?.data_venda ?? '',
    ultimosItens: dele[0]?.itens.slice(0, 3) ?? [],
  }
}

export function textoClienteConhecido(c: ClienteConhecido): string {
  if (!c.compras) return `${c.nome ?? 'Cliente'} já está nos seus clientes (ainda sem compra registrada).`
  const vezes = c.compras === 1 ? '1 compra' : `${c.compras} compras`
  const ultima = c.ultima ? `, a última em ${ddmm(c.ultima)}/${c.ultima.slice(0, 4)}` : ''
  const itens = c.ultimosItens.length ? ` (${c.ultimosItens.join(', ')})` : ''
  return `${c.nome ?? 'Cliente'} já comprou com você: ${vezes}${ultima}${itens}. Total ${reais(c.total)}.`
}

/* ---------- 7. Travas contra erro de digitação ---------- */
export interface Trava {
  id: string
  tipo: 'bloqueia' | 'confirmar'
  texto: string
}

export function travasDaVenda(e: { itens: (ItemPreco & { aparelho: boolean })[]; dataVenda: string; hoje: string }): Trava[] {
  const t: Trava[] = []
  if (/^\d{4}-\d{2}-\d{2}$/.test(e.dataVenda) && e.dataVenda > e.hoje) {
    t.push({ id: 'data-futura', tipo: 'bloqueia', texto: `A data da venda (${ddmm(e.dataVenda)}/${e.dataVenda.slice(0, 4)}) está no futuro. Confira a data.` })
  } else if (/^\d{4}-\d{2}-\d{2}$/.test(e.dataVenda)) {
    const dias = diasEntre(e.dataVenda, e.hoje)
    if (dias > 60) t.push({ id: 'data-antiga', tipo: 'confirmar', texto: `A data da venda é de ${dias} dias atrás (${ddmm(e.dataVenda)}/${e.dataVenda.slice(0, 4)}). É uma venda antiga mesmo?` })
  }
  e.itens.forEach((i, n) => {
    if (!(i.precoVendido > 0)) return
    const q = Math.max(1, i.quantidade)
    if (i.custo > 0 && i.precoVendido < i.custo) {
      t.push({ id: `abaixo-${n}`, tipo: 'confirmar', texto: `${i.nome} por ${reais(i.precoVendido)}: abaixo do custo de ${reais(i.custo)}. Prejuízo de ${reais(r2((i.custo - i.precoVendido) * q))}.` })
      return
    }
    const base = i.precoTabela && i.precoTabela > 0 ? i.precoTabela : null
    if (base && i.precoVendido >= base * 1.5) {
      t.push({ id: `alto-${n}`, tipo: 'confirmar', texto: `${i.nome} por ${reais(i.precoVendido)}: bem acima do anunciado (${reais(base)}). Não sobrou um zero?` })
    } else if (base && i.precoVendido <= base * 0.6) {
      t.push({ id: `baixo-${n}`, tipo: 'confirmar', texto: `${i.nome} por ${reais(i.precoVendido)}: bem abaixo do anunciado (${reais(base)}). Não faltou um zero?` })
    } else if (!base && i.aparelho && i.custo > 0 && i.precoVendido >= i.custo * 2) {
      t.push({ id: `alto-${n}`, tipo: 'confirmar', texto: `${i.nome} por ${reais(i.precoVendido)}: mais que o dobro do custo (${reais(i.custo)}). Não sobrou um zero?` })
    }
  })
  return t
}

/* ---------- 5. Valor médio, margem e prazo por canal e por modelo ---------- */
export interface VendaParaDesempenho {
  total: number
  lucro: number
  /** Dias do aparelho no estoque até a venda (null sem aparelho ou sem data de compra). */
  dias: number | null
}

export interface Desempenho {
  vendas: number
  ticketMedio: number
  lucroMedio: number
  margem: number | null
  diasMedios: number | null
}

export function desempenho(lista: VendaParaDesempenho[]): Desempenho {
  const n = lista.length
  const total = lista.reduce((t, v) => t + v.total, 0)
  const lucro = lista.reduce((t, v) => t + v.lucro, 0)
  const comDias = lista.filter((v) => v.dias !== null)
  return {
    vendas: n,
    ticketMedio: n ? r2(total / n) : 0,
    lucroMedio: n ? r2(lucro / n) : 0,
    margem: total > 0 ? lucro / total : null,
    diasMedios: comDias.length ? Math.round(comDias.reduce((t, v) => t + (v.dias ?? 0), 0) / comDias.length) : null,
  }
}

/** Linha do modelo pelo nome do aparelho ("IPHONE 13 PRO MAX AZUL" → "iPhone 13 Pro Max"). */
export function linhaDoModelo(nome: string | null | undefined): string | null {
  const m = (nome ?? '').toLowerCase().replace(/\s+/g, ' ').match(/iphone (\d+|se|xr|xs|x)( pro max| pro| plus| mini| max)?/)
  if (!m) return null
  const num = m[1]!.toUpperCase().replace(/^(\d+)$/, '$1')
  const resto = (m[2] ?? '').replace(/\b\w/g, (c) => c.toUpperCase())
  return `iPhone ${num === 'SE' || num === 'XR' || num === 'XS' || num === 'X' ? num : num}${resto}`
}

/* ---------- 10. Faturamento contra o limite do MEI (LC 123/2006 com a LC 238/2026) ---------- */
/** Limite anual do MEI por ano-calendário: R$ 81 mil até 2026, R$ 110 mil em 2027 e R$ 140 mil a partir de 2028 (LC 238/2026). */
export function limiteAnualMei(ano: number): number {
  if (ano <= 2026) return 81000
  if (ano === 2027) return 110000
  return 140000
}

/** Limite proporcional por mês de atividade no ano de abertura (fração de mês conta como mês inteiro). */
export function limiteMensalMei(ano: number): number {
  if (ano <= 2026) return 6750
  if (ano === 2027) return 9166.67
  return 11666.67
}

export interface SituacaoMei {
  ano: number
  limite: number
  /** Limite cheio do ano (sem a conta proporcional). */
  limiteAno: number
  proporcional: boolean
  meses: number
  faturado: number
  consignado: number
  pct: number
  falta: number
  nivel: 'ok' | 'atencao' | 'perto' | 'passou' | 'passou_muito'
  texto: string
  temMei: boolean
}

export function situacaoMei(e: { hoje: string; meiAbertoEm: string | null; vendas: { data_venda: string; total: number; consignado?: number }[] }): SituacaoMei {
  const ano = Number(e.hoje.slice(0, 4))
  const limiteAno = limiteAnualMei(ano)
  const abertoNoAno = !!e.meiAbertoEm && Number(e.meiAbertoEm.slice(0, 4)) === ano
  const meses = abertoNoAno ? 12 - Number(e.meiAbertoEm!.slice(5, 7)) + 1 : 12
  const limite = abertoNoAno ? r2(Math.min(limiteAno, limiteMensalMei(ano) * meses)) : limiteAno
  const desde = abertoNoAno ? e.meiAbertoEm! : `${ano}-01-01`
  const doAno = e.vendas.filter((v) => v.data_venda >= desde && v.data_venda.slice(0, 4) === String(ano) && v.data_venda <= e.hoje)
  const faturado = r2(doAno.reduce((t, v) => t + v.total, 0))
  const consignado = r2(doAno.reduce((t, v) => t + (v.consignado ?? 0), 0))
  const pct = limite > 0 ? faturado / limite : 0
  const nivel: SituacaoMei['nivel'] = pct > 1.2 ? 'passou_muito' : pct > 1 ? 'passou' : pct >= 0.9 ? 'perto' : pct >= 0.7 ? 'atencao' : 'ok'
  const lim = reais(limite)
  const texto =
    nivel === 'passou_muito'
      ? `Passou mais de 20% do limite de ${lim}: o MEI é desenquadrado desde o começo do ano (ou da abertura). Fale com o contador agora.`
      : nivel === 'passou'
        ? `Passou o limite de ${lim} (até 20% acima): paga um DAS complementar sobre o que passou e vira microempresa no ano que vem. Fale com o contador.`
        : nivel === 'perto'
          ? `Faltam ${reais(r2(limite - faturado))} para o limite de ${lim}. Converse com o contador antes de passar.`
          : nivel === 'atencao'
            ? `Já usou ${Math.round(pct * 100)}% do limite de ${lim}. Faltam ${reais(r2(limite - faturado))}.`
            : `Usou ${Math.round(pct * 100)}% do limite de ${lim}. Faltam ${reais(r2(limite - faturado))}.`
  return { ano, limite, limiteAno, proporcional: abertoNoAno && limite < limiteAno, meses, faturado, consignado, pct, falta: r2(Math.max(0, limite - faturado)), nivel, texto, temMei: !!e.meiAbertoEm }
}
