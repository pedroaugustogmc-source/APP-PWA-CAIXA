// Saúde do estoque e dos consignados (aprovado pelo Pedro com SIM em 25/12/2026, noite):
// idade do estoque em faixas, custo de segurar o aparelho parado (com o capital investido), nota de liquidez,
// ficha de quem vendeu (procedência), preço do consignado contra o mercado e inventário pelo IMEI.
// Tudo com os números que o sistema já tem; quando falta dado, a conta diz que falta (não inventa).
import { custoTotalAparelho, diasEntre } from './calculations'
import type { Aparelho, Fornecedor, VendaCompleta } from '../types/domain'

/** CDI anual aproximado (Selic 13,75% a.a., Copom de 09/12/2026, menos 0,10). O Pedro troca em Estoque. */
export const TAXA_CAPITAL_PADRAO = 13.65

const r2 = (v: number) => Math.round(v * 100) / 100
function custoDe(a: Partial<Aparelho>): number {
  if (a.custo_compra == null || !Number.isFinite(Number(a.custo_compra))) return 0
  try {
    return custoTotalAparelho({ custo_compra: a.custo_compra, custos_extras: Array.isArray(a.custos_extras) ? a.custos_extras : [] }).toNumber()
  } catch {
    return 0
  }
}
const noEstoque = (a: Aparelho) => (a.status === 'em_estoque' || a.status === 'reservado') && custoDe(a) > 0

/* ---------- 1. Idade do estoque em faixas ---------- */
export interface FaixaIdade {
  id: 'novo' | 'atencao' | 'parado' | 'encalhado'
  titulo: string
  de: number
  ate: number | null
  acao: string
  qtd: number
  capital: number
  aparelhos: { id: string; nome: string; dias: number; custo: number }[]
}

const FAIXAS: Omit<FaixaIdade, 'qtd' | 'capital' | 'aparelhos'>[] = [
  { id: 'novo', titulo: 'Até 15 dias', de: 0, ate: 15, acao: 'No ritmo. Mantenha o preço e o anúncio no ar.' },
  { id: 'atencao', titulo: '16 a 30 dias', de: 16, ate: 30, acao: 'Refaça fotos e stories e confira o preço com 2 ou 3 anúncios da cidade.' },
  { id: 'parado', titulo: '31 a 60 dias', de: 31, ate: 60, acao: 'Coloque no preço de mercado e ofereça na troca.' },
  { id: 'encalhado', titulo: 'Mais de 60 dias', de: 61, ate: null, acao: 'Venda pelo custo ou na troca para soltar o dinheiro e girar.' },
]

export function idadeDoEstoque(aparelhos: Aparelho[], hoje: string): { faixas: FaixaIdade[]; total: number; capital: number } {
  const faixas: FaixaIdade[] = FAIXAS.map((f) => ({ ...f, qtd: 0, capital: 0, aparelhos: [] }))
  for (const a of aparelhos.filter(noEstoque)) {
    const dias = Math.max(0, diasEntre(a.data_compra, hoje))
    const f = faixas.find((x) => dias >= x.de && (x.ate === null || dias <= x.ate))!
    const custo = custoDe(a)
    f.qtd++
    f.capital = r2(f.capital + custo)
    f.aparelhos.push({ id: a.id, nome: a.nome, dias, custo })
  }
  for (const f of faixas) f.aparelhos.sort((x, y) => y.dias - x.dias)
  return { faixas, total: faixas.reduce((t, f) => t + f.qtd, 0), capital: r2(faixas.reduce((t, f) => t + f.capital, 0)) }
}

/* ---------- 2. Quanto custa segurar o aparelho parado ---------- */
export interface CustoParado {
  id: string
  nome: string
  dias: number
  capital: number
  /** Parte do dinheiro investido no estoque que está presa neste aparelho (0 a 1). */
  fatiaDoCapital: number
  /** O que esse dinheiro já teria rendido na taxa do capital, desde a compra. */
  rendimentoPerdido: number
  /** Desvalorização do modelo desde a compra (tabela de depreciação), quando cadastrada. */
  desvalorizacao: number | null
  total: number
  /** Quanto custa cada dia a mais parado (rendimento + desvalorização). */
  porDia: number
  /** Quanto vai ter custado se ficar mais 30 dias. */
  em30Dias: number
}

export interface Depreciacao {
  modelo: string
  condicao: string
  valor_base: number
  depreciacao_mensal_pct: number
}

export function custoDeSegurar(aparelhos: Aparelho[], e: { hoje: string; taxaAnual?: number | null; depreciacoes?: Depreciacao[] }): { itens: CustoParado[]; total: number; porDia: number; taxaAnual: number } {
  const taxa = (e.taxaAnual ?? TAXA_CAPITAL_PADRAO) / 100
  const diaria = (1 + taxa) ** (1 / 365) - 1
  const lista = aparelhos.filter(noEstoque)
  const capitalTotal = lista.reduce((t, a) => t + custoDe(a), 0)
  const itens = lista.map((a) => {
    const dias = Math.max(0, diasEntre(a.data_compra, e.hoje))
    const capital = custoDe(a)
    const rendimento = capital * ((1 + diaria) ** dias - 1)
    const dep = (e.depreciacoes ?? []).find((d) => d.modelo.trim().toLowerCase() === (a.modelo ?? '').trim().toLowerCase() && d.condicao === a.condicao)
    const depDia = dep ? (Number(dep.valor_base) * Number(dep.depreciacao_mensal_pct)) / 30 : null
    const desvalorizacao = depDia === null ? null : depDia * dias
    const porDia = capital * diaria + (depDia ?? 0)
    return {
      id: a.id,
      nome: a.nome,
      dias,
      capital: r2(capital),
      fatiaDoCapital: capitalTotal > 0 ? capital / capitalTotal : 0,
      rendimentoPerdido: r2(rendimento),
      desvalorizacao: desvalorizacao === null ? null : r2(desvalorizacao),
      total: r2(rendimento + (desvalorizacao ?? 0)),
      porDia: r2(porDia),
      em30Dias: r2(rendimento + (desvalorizacao ?? 0) + porDia * 30),
    }
  })
  itens.sort((a, b) => b.total - a.total)
  return { itens, total: r2(itens.reduce((t, i) => t + i.total, 0)), porDia: r2(itens.reduce((t, i) => t + i.porDia, 0)), taxaAnual: taxa * 100 }
}

/* ---------- 3. Nota de liquidez (0 a 100) ---------- */
export interface Liquidez {
  nota: number
  rotulo: 'Vende rápido' | 'Normal' | 'Lento'
  motivos: string[]
}

const linhaDoModelo = (t: string | null | undefined) => (t ?? '').toLowerCase().replace(/\s+/g, ' ').match(/iphone \d+( pro max| pro| plus| mini)?/)?.[0] ?? null

/** Dias médios para vender por linha de modelo, das vendas da própria loja. */
export function diasParaVenderPorModelo(vendas: VendaCompleta[]): Map<string, number> {
  const soma = new Map<string, { t: number; n: number }>()
  for (const v of vendas) {
    if (v.status !== 'concluida') continue
    for (const i of v.itens ?? []) {
      const a = i.aparelho
      if (!a?.data_compra) continue
      const linha = linhaDoModelo(a.modelo || a.nome)
      if (!linha) continue
      const s = soma.get(linha) ?? { t: 0, n: 0 }
      s.t += Math.max(0, diasEntre(a.data_compra, v.data_venda))
      s.n++
      soma.set(linha, s)
    }
  }
  return new Map([...soma].map(([k, s]) => [k, Math.round(s.t / s.n)]))
}

export function notaDeLiquidez(
  a: Pick<Aparelho, 'nome' | 'modelo' | 'condicao' | 'bateria_saude' | 'data_compra'>,
  e: { hoje: string; precoAnuncio?: number | null; medianaMercado?: number | null; diasPorModelo?: Map<string, number> },
): Liquidez {
  let nota = 50
  const motivos: string[] = []
  if (e.precoAnuncio && e.medianaMercado) {
    const r = e.precoAnuncio / e.medianaMercado
    if (r <= 0.95) (nota += 20), motivos.push('Preço abaixo do mercado da cidade')
    else if (r <= 1.02) (nota += 10), motivos.push('Preço no mercado da cidade')
    else if (r <= 1.1) (nota -= 5), motivos.push('Preço um pouco acima do mercado')
    else (nota -= 20), motivos.push(`Preço ${Math.round((r - 1) * 100)}% acima do mercado`)
  } else motivos.push('Sem preço de mercado para comparar')
  const linha = linhaDoModelo(a.modelo || a.nome)
  const dias = linha ? e.diasPorModelo?.get(linha) : undefined
  if (dias !== undefined) {
    if (dias <= 10) (nota += 15), motivos.push(`Esse modelo vende em ${dias} dias na sua loja`)
    else if (dias <= 20) (nota += 8), motivos.push(`Esse modelo vende em ${dias} dias na sua loja`)
    else if (dias > 40) (nota -= 10), motivos.push(`Esse modelo demora ${dias} dias para vender na sua loja`)
  }
  if (a.condicao === 'novo') (nota += 10), motivos.push('Lacrado')
  else if (a.bateria_saude != null) {
    if (a.bateria_saude >= 90) (nota += 8), motivos.push(`Bateria ${a.bateria_saude}%`)
    else if (a.bateria_saude >= 85) nota += 4
    else if (a.bateria_saude < 80) (nota -= 10), motivos.push(`Bateria ${a.bateria_saude}% (abaixo de 80%)`)
  }
  const parado = Math.max(0, diasEntre(a.data_compra, e.hoje))
  if (parado > 60) (nota -= 20), motivos.push(`${parado} dias no estoque`)
  else if (parado > 30) (nota -= 12), motivos.push(`${parado} dias no estoque`)
  else if (parado > 15) nota -= 5
  nota = Math.max(0, Math.min(100, Math.round(nota)))
  return { nota, rotulo: nota >= 70 ? 'Vende rápido' : nota >= 45 ? 'Normal' : 'Lento', motivos }
}

/* ---------- 4. Ficha de quem vendeu (procedência) ---------- */
export interface ConferenciaResumo {
  aparelho_id: string | null
  vendedor: string | null
  itens: Record<string, boolean | undefined>
  concluida_em: string | null
  fotosRecibo: number
}

export interface FichaVendedor {
  chave: string
  nome: string
  contato: string | null
  compras: number
  totalPago: number
  vendidos: number
  lucroMedio: number | null
  diasMedios: number | null
  problemas: number
  conferidas: number
  comRecibo: number
  nota: number
  rotulo: 'Confiável' | 'Atenção' | 'Evite'
  motivos: string[]
  aparelhos: { id: string; nome: string; status: string; data_compra: string }[]
}

const OBRIGATORIOS = ['face_id', 'anatel', 'tela']
const PROBLEMA = new Set(['devolvido', 'perdido_danificado', 'baixado'])
const normal = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/\s+/g, ' ')

export function fichasDosVendedores(e: { aparelhos: Aparelho[]; fornecedores: Fornecedor[]; conferencias: ConferenciaResumo[]; vendas: VendaCompleta[] }): FichaVendedor[] {
  const porAparelho = new Map(e.conferencias.filter((c) => c.aparelho_id).map((c) => [c.aparelho_id!, c]))
  const lucroPorAparelho = new Map<string, { lucro: number; dias: number | null }>()
  for (const v of e.vendas) {
    if (v.status !== 'concluida') continue
    for (const i of v.itens ?? []) {
      if (!i.aparelho_id) continue
      const lucro = (Number(i.preco_unitario) - Number(i.custo_unitario_snapshot ?? 0)) * (i.quantidade || 1)
      lucroPorAparelho.set(i.aparelho_id, { lucro, dias: i.aparelho?.data_compra ? Math.max(0, diasEntre(i.aparelho.data_compra, v.data_venda)) : null })
    }
  }
  const grupos = new Map<string, FichaVendedor>()
  for (const a of e.aparelhos) {
    if (custoDe(a) <= 0) continue // consignado não é compra
    const conf = porAparelho.get(a.id)
    const forn = a.fornecedor_id ? e.fornecedores.find((f) => f.id === a.fornecedor_id) : null
    const nomeTexto = forn?.nome ?? conf?.vendedor?.trim() ?? null
    if (!nomeTexto) continue
    const chave = forn ? `f:${forn.id}` : `t:${normal(nomeTexto)}`
    const g =
      grupos.get(chave) ??
      ({ chave, nome: nomeTexto, contato: forn?.contato ?? null, compras: 0, totalPago: 0, vendidos: 0, lucroMedio: null, diasMedios: null, problemas: 0, conferidas: 0, comRecibo: 0, nota: 0, rotulo: 'Atenção', motivos: [], aparelhos: [] } as FichaVendedor)
    g.compras++
    g.totalPago = r2(g.totalPago + custoDe(a))
    if (PROBLEMA.has(a.status)) g.problemas++
    if (conf && OBRIGATORIOS.every((k) => conf.itens?.[k] === true)) g.conferidas++
    if (conf && (conf.itens?.recibo === true || conf.fotosRecibo > 0)) g.comRecibo++
    g.aparelhos.push({ id: a.id, nome: a.nome, status: a.status, data_compra: a.data_compra })
    grupos.set(chave, g)
  }
  const fichas = [...grupos.values()]
  for (const g of fichas) {
    const vendidos = g.aparelhos.map((x) => lucroPorAparelho.get(x.id)).filter((x): x is { lucro: number; dias: number | null } => !!x)
    g.vendidos = vendidos.length
    g.lucroMedio = vendidos.length ? r2(vendidos.reduce((t, x) => t + x.lucro, 0) / vendidos.length) : null
    const comDias = vendidos.filter((x) => x.dias !== null)
    g.diasMedios = comDias.length ? Math.round(comDias.reduce((t, x) => t + x.dias!, 0) / comDias.length) : null
    let nota = 60
    const semProblema = g.compras - g.problemas
    nota += Math.min(20, Math.max(0, semProblema - 1) * 5)
    if (semProblema > 1) g.motivos.push(`${semProblema} compras sem problema`)
    if (g.problemas) (nota -= 25 * g.problemas), g.motivos.push(`${g.problemas} ${g.problemas === 1 ? 'aparelho voltou, quebrou ou foi baixado' : 'aparelhos voltaram, quebraram ou foram baixados'}`)
    const taxaConf = g.conferidas / g.compras
    nota += Math.round(taxaConf * 15 - (1 - taxaConf) * 10)
    g.motivos.push(taxaConf === 1 ? 'Toda compra conferida (Face ID, Anatel, tela)' : `${g.compras - g.conferidas} de ${g.compras} sem a conferência completa`)
    if (g.comRecibo) nota += Math.round((g.comRecibo / g.compras) * 5)
    else g.motivos.push('Sem recibo assinado guardado')
    g.nota = Math.max(0, Math.min(100, nota))
    g.rotulo = g.nota >= 70 ? 'Confiável' : g.nota >= 45 ? 'Atenção' : 'Evite'
    g.aparelhos.sort((x, y) => y.data_compra.localeCompare(x.data_compra))
  }
  return fichas.sort((a, b) => b.compras - a.compras || a.nome.localeCompare(b.nome))
}

/* ---------- 5. Consignado: preço do dono contra o mercado ---------- */
export interface ComparacaoMercado {
  mediana: number
  diferenca: number
  pct: number
  situacao: 'abaixo' | 'no_mercado' | 'acima' | 'muito_acima'
  texto: string
}

export function precoContraMercado(preco: number, mediana: number | null | undefined): ComparacaoMercado | null {
  if (!mediana || mediana <= 0 || !preco) return null
  const diferenca = r2(preco - mediana)
  const pct = diferenca / mediana
  const reais = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).replace(/\u00a0/g, ' ')
  const situacao = pct <= -0.03 ? 'abaixo' : pct <= 0.03 ? 'no_mercado' : pct <= 0.1 ? 'acima' : 'muito_acima'
  const texto =
    situacao === 'abaixo'
      ? `${reais(-diferenca)} abaixo do mercado (${reais(mediana)}): vende rápido.`
      : situacao === 'no_mercado'
        ? `No mercado da cidade (${reais(mediana)}).`
        : situacao === 'acima'
          ? `${reais(diferenca)} acima do mercado (${reais(mediana)}): pode demorar.`
          : `${reais(diferenca)} acima do mercado (${reais(mediana)}, ${Math.round(pct * 100)}% a mais): converse com o dono antes de aceitar.`
  return { mediana, diferenca, pct, situacao, texto }
}

/* ---------- 6. Inventário pelo IMEI ---------- */
export interface Inventario {
  conferidos: { id: string; nome: string; imei: string }[]
  faltando: { id: string; nome: string; imei: string | null }[]
  sobrando: { imei: string; motivo: string; nome?: string }[]
}

export function inventario(aparelhos: Aparelho[], lidos: string[]): Inventario {
  const emLoja = aparelhos.filter((a) => a.status === 'em_estoque' || a.status === 'reservado')
  const unicos = [...new Set(lidos.map((i) => i.replace(/\D/g, '')).filter((i) => i.length === 15))]
  const conferidos: Inventario['conferidos'] = []
  const sobrando: Inventario['sobrando'] = []
  const achados = new Set<string>()
  for (const imei of unicos) {
    const a = emLoja.find((x) => x.imei === imei || x.imei2 === imei)
    if (a) {
      if (!achados.has(a.id)) conferidos.push({ id: a.id, nome: a.nome, imei })
      achados.add(a.id)
      continue
    }
    const outro = aparelhos.find((x) => x.imei === imei || x.imei2 === imei)
    sobrando.push(
      outro
        ? { imei, nome: outro.nome, motivo: outro.status === 'vendido' ? 'Está como vendido no sistema' : `Está como "${outro.status.replace(/_/g, ' ')}" no sistema` }
        : { imei, motivo: 'Não está cadastrado no estoque' },
    )
  }
  const faltando = emLoja.filter((a) => !achados.has(a.id)).map((a) => ({ id: a.id, nome: a.nome, imei: a.imei }))
  return { conferidos, faltando, sobrando }
}
