// As melhorias do Financeiro que o Pedro aprovou (25/12/2026): régua de cobrança, quem pagar primeiro,
// pagamento parcial, previsto contra realizado, calendário do dinheiro e DAS do MEI. Só contas, sem tela.
import type { PrevisaoCaixa, MovimentoPrevisto } from './previsaoCaixa'

const utc = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10))
const entre = (de: string, ate: string) => Math.round((utc(ate) - utc(de)) / 86_400_000)
const somar = (dia: string, n: number) => new Date(utc(dia) + n * 86_400_000).toISOString().slice(0, 10)
const br = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`
const reais = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\u00a0/g, ' ')
const cent = (v: number) => Math.round(v * 100) / 100

/* ---------- Régua de cobrança ---------- */

export type EtapaCobranca = 'antes' | 'dia' | 'depois'
export const ROTULO_ETAPA: Record<EtapaCobranca, string> = { antes: 'antes do dia', dia: 'no dia', depois: 'depois do dia' }

/** O passo da régua hoje: até 3 dias antes, no dia, ou a partir de 3 dias de atraso. null = não é hora. */
export function etapaDaCobranca(vencimento: string, hoje: string): EtapaCobranca | null {
  const faltam = entre(hoje, vencimento)
  if (faltam === 0) return 'dia'
  if (faltam > 0 && faltam <= 3) return 'antes'
  if (faltam <= -3) return 'depois'
  return null
}

export function mensagemCobranca(etapa: EtapaCobranca, c: { cliente_nome: string | null; descricao: string; valor: number; data_vencimento: string }): string {
  const nome = c.cliente_nome?.trim().split(/\s+/)[0]
  const oi = nome ? `Oi, ${nome}!` : 'Oi!'
  const oque = `${c.descricao}, ${reais(Number(c.valor))}`
  if (etapa === 'antes') return `${oi} Passando pra lembrar que ${br(c.data_vencimento)} é o dia de ${oque}.`
  if (etapa === 'dia') return `${oi} Hoje é o dia de ${oque}. Quando fizer, me manda o comprovante?`
  return `${oi} Ainda não vi aqui o pagamento de ${oque}, que era dia ${br(c.data_vencimento)}. Consegue me dar um retorno?`
}

export function linkWhatsApp(contato: string | null, texto: string): string {
  let n = (contato ?? '').replace(/\D/g, '')
  if (n.length === 10 || n.length === 11) n = `55${n}`
  const numero = n.startsWith('55') && (n.length === 12 || n.length === 13) ? n : ''
  return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`
}

/** Linha que fica nas observações da conta, para o registro aparecer em todos os aparelhos. */
export function linhaDeCobranca(etapa: EtapaCobranca, quando: Date): string {
  const p = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Araguaina', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(quando)
  return `Cobrança ${ROTULO_ETAPA[etapa]} aberta no WhatsApp em ${p.replace(',', ' às')}.`
}

/** Só as cobranças desta conta: a conta do mês seguinte copia as observações, e as antigas não contam. */
export function cobrancasRegistradas(observacoes: string | null, criadaEm: string): { texto: string; dia: string }[] {
  const desde = criadaEm.slice(0, 10)
  return (observacoes ?? '')
    .split('\n')
    .map((l) => {
      const m = /^Cobrança .+ aberta no WhatsApp em (\d{2})\/(\d{2})\/(\d{4})/.exec(l.trim())
      return m ? { texto: l.trim(), dia: `${m[3]}-${m[2]}-${m[1]}` } : null
    })
    .filter((x): x is { texto: string; dia: string } => !!x && x.dia >= somar(desde, -1))
}

/* ---------- Quem pagar primeiro ---------- */

export interface ContaAPagarCurta {
  id: string
  descricao: string
  categoria: string | null
  valor: number
  data_vencimento: string
  status: string
}

export interface OrdemDePagar {
  id: string
  descricao: string
  valor: number
  vencimento: string
  motivo: string
  cabe: boolean
}

const ESSENCIAL = /aluguel|energia|\bluz\b|[aá]gua|internet|telefone|\bdas\b|imposto|sal[aá]rio|fornecedor/i

/** Contas atrasadas e dos próximos 7 dias, na ordem: atrasada, essencial, a que vence antes. */
export function quemPagarPrimeiro(contas: ContaAPagarCurta[], hoje: string, caixa: number): { total: number; falta: number; ordem: OrdemDePagar[] } {
  const limite = somar(hoje, 7)
  const lista = contas
    .filter((c) => c.status === 'pendente' && c.data_vencimento <= limite)
    .map((c) => {
      const atraso = entre(c.data_vencimento, hoje)
      const essencial = ESSENCIAL.test(`${c.descricao} ${c.categoria ?? ''}`)
      return { c, atraso, essencial, peso: atraso > 0 ? (essencial ? 0 : 1) : essencial ? 2 : 3 }
    })
    .sort((a, b) => a.peso - b.peso || a.c.data_vencimento.localeCompare(b.c.data_vencimento) || Number(a.c.valor) - Number(b.c.valor))
  let resto = caixa
  const ordem = lista.map(({ c, atraso, essencial }) => {
    const valor = Number(c.valor)
    const cabe = valor <= resto + 0.001
    if (cabe) resto = cent(resto - valor)
    const motivo =
      (atraso > 0 ? `atrasada há ${atraso} ${atraso === 1 ? 'dia' : 'dias'}, pode ter juros ou multa` : atraso === 0 ? 'vence hoje' : `vence em ${-atraso} ${atraso === -1 ? 'dia' : 'dias'}`) +
      (essencial ? ' · essencial para a loja' : '')
    return { id: c.id, descricao: c.descricao, valor, vencimento: c.data_vencimento, motivo, cabe }
  })
  const total = cent(ordem.reduce((t, o) => t + o.valor, 0))
  return { total, falta: cent(Math.max(0, total - caixa)), ordem }
}

/* ---------- Pagamento parcial ---------- */

export function dividirRecebimento(total: number, parte: number): { parte: number; saldo: number } | null {
  const p = cent(parte)
  if (!(p > 0) || p >= cent(total)) return null
  return { parte: p, saldo: cent(total - p) }
}

/* ---------- Previsto contra realizado (neste aparelho) ---------- */

export interface PrevisaoGuardada {
  feita: string
  pontos: { dias: number; dia: string; semVender: number; vendendo: number }[]
}

export function retratoDaPrevisao(p: PrevisaoCaixa): PrevisaoGuardada {
  return {
    feita: p.hoje,
    pontos: [7, 15, 30]
      .filter((d) => p.semVender[d] && p.vendendo[d])
      .map((d) => ({ dias: d, dia: p.semVender[d]!.dia, semVender: p.semVender[d]!.saldo, vendendo: p.vendendo[d]!.saldo })),
  }
}

/** Uma por dia, no máximo 60 dias guardados. */
export function juntarPrevisao(lista: PrevisaoGuardada[], nova: PrevisaoGuardada): PrevisaoGuardada[] {
  return lista.some((x) => x.feita === nova.feita) ? lista : [...lista, nova].slice(-60)
}

const CHAVE_PREVISOES = 'phoneitz-previsoes'
export function lerPrevisoes(): PrevisaoGuardada[] {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE_PREVISOES) ?? '[]')
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}
export function guardarPrevisoes(lista: PrevisaoGuardada[]) {
  try {
    localStorage.setItem(CHAVE_PREVISOES, JSON.stringify(lista))
  } catch {
    /* sem espaço: segue */
  }
}

export interface Comparacao {
  feita: string
  dia: string
  dias: number
  semVender: number
  vendendo: number
  real: number
}

/** Previsões que já venceram, uma por data alvo (a feita com mais antecedência), da mais nova para a mais antiga. */
export function comparacoes(lista: PrevisaoGuardada[], hoje: string, realNoDia: (dia: string) => number | null): Comparacao[] {
  const porAlvo = new Map<string, Comparacao>()
  for (const p of lista) {
    for (const x of p.pontos) {
      if (x.dia > hoje) continue
      const atual = porAlvo.get(x.dia)
      if (atual && atual.dias >= x.dias) continue
      const real = realNoDia(x.dia)
      if (real === null) continue
      porAlvo.set(x.dia, { feita: p.feita, dia: x.dia, dias: x.dias, semVender: x.semVender, vendendo: x.vendendo, real })
    }
  }
  return [...porAlvo.values()].sort((a, b) => b.dia.localeCompare(a.dia)).slice(0, 5)
}

export function proximaComparacao(lista: PrevisaoGuardada[], hoje: string): string | null {
  const dias = lista.flatMap((p) => p.pontos.map((x) => x.dia)).filter((d) => d > hoje)
  return dias.sort()[0] ?? null
}

/* ---------- Calendário do dinheiro ---------- */

export interface DiaDeDinheiro {
  dia: string
  saldo: number
  comVendas: number
  movimentos: MovimentoPrevisto[]
}

/** Um dia por data da previsão, com o saldo do fim do dia e o que entra ou sai. */
export function diasDeDinheiro(p: PrevisaoCaixa): Map<string, DiaDeDinheiro> {
  const com = new Map(p.vendendo.map((x) => [x.dia, x.saldo]))
  const mov = new Map<string, MovimentoPrevisto[]>()
  for (const m of p.movimentos) if (m.tipo !== 'venda') mov.set(m.dia, [...(mov.get(m.dia) ?? []), m])
  return new Map(p.semVender.map((x) => [x.dia, { dia: x.dia, saldo: x.saldo, comVendas: com.get(x.dia) ?? x.saldo, movimentos: mov.get(x.dia) ?? [] }]))
}

export function saldoCurto(v: number): string {
  const a = Math.abs(v)
  const t = a >= 10000 ? `${Math.round(a / 1000)}k` : a >= 1000 ? `${(Math.floor(a / 100) / 10).toString().replace('.', ',')}k` : String(Math.round(a))
  return v < 0 ? `-${t}` : t
}

/* ---------- DAS do MEI ---------- */

/** Comércio: 5% do salário mínimo + R$ 1 de ICMS (2027 soma R$ 1 de CBS/IBS). Mínimo de 2027: R$ 1.743 (Decreto 13.219/2026). */
export const DAS_COMERCIO: Record<number, number> = { 2026: 82.05, 2027: 89.15 }

/** Próximo dia 20 a pagar, sem cobrar o mês em que o MEI ainda não existia. */
export function proximoDas(hoje: string, meiAbertoEm: string): { vencimento: string; valor: number; competencia: string } {
  const vinte = (ano: number, mes: number) => new Date(Date.UTC(ano, mes - 1, 20)).toISOString().slice(0, 10)
  const ano = +hoje.slice(0, 4)
  const mes = +hoje.slice(5, 7)
  let venc = hoje <= vinte(ano, mes) ? vinte(ano, mes) : vinte(ano, mes + 1)
  const primeiro = vinte(+meiAbertoEm.slice(0, 4), +meiAbertoEm.slice(5, 7) + 1)
  if (venc < primeiro) venc = primeiro
  const comp = new Date(Date.UTC(+venc.slice(0, 4), +venc.slice(5, 7) - 2, 1)).toISOString().slice(0, 7)
  return { vencimento: venc, valor: DAS_COMERCIO[+comp.slice(0, 4)] ?? DAS_COMERCIO[2027]!, competencia: `${comp.slice(5, 7)}/${comp.slice(0, 4)}` }
}
