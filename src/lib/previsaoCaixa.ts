// Previsão de caixa (pedido do Pedro, 24/12/2026): como o caixa da loja fica nos próximos 30 dias.
// Dois cenários, sem prometer nada:
// - "Sem vender nada": só o que já está marcado (contas a pagar e a receber, contas fixas dos próximos meses,
//   repasse a dono de consignado). É o piso: serve para saber quanto dá para comprar sem faltar dinheiro.
// - "Vendendo no seu ritmo": soma a venda provável de cada aparelho do estoque, no preço anunciado
//   (ou no sugerido), no dia em que ele costuma vender pelo seu giro.
// Recebimento atrasado não entra na linha (pode não vir); aparece à parte.
import { mediana } from './oQueComprar'

export interface ContaPrevista {
  id: string
  descricao: string
  valor: number
  data_vencimento: string
  status: string
  recorrente?: boolean | null
  serie_id?: string | null
}

export interface RepassePendente {
  codigo: string
  dono: string
  valor: number
  /** Até quando pagar o dono (AAAA-MM-DD). */
  ate: string
}

export interface AparelhoPrevisto {
  id: string
  nome: string
  status: string
  data_compra: string
  /** Custo total em reais; zero = consignado (de terceiro), fica de fora. */
  custo: number
  /** Preço de venda esperado em reais (anunciado na Loja ou sugerido); null = sem preço. */
  preco: number | null
}

export interface VendaParaGiro {
  data_venda: string
  status?: string
  itens: { aparelho_id: string | null; aparelho?: { data_compra: string; custo_compra: number; condicao?: string } | null }[]
}

export interface EntradaPrevisao {
  hoje: string
  saldoHoje: number
  contasPagar: ContaPrevista[]
  contasReceber: ContaPrevista[]
  repasses: RepassePendente[]
  estoque: AparelhoPrevisto[]
  vendas: VendaParaGiro[]
  /** Saldo da reserva de garantia: dinheiro que não é para gastar. */
  reserva?: number
  dias?: number
  /** Parte da venda que fica com a maquininha (padrão 3%, a mesma conta de "O que comprar agora"). */
  taxa?: number
}

export type TipoMovimento = 'pagar' | 'fixa_pagar' | 'receber' | 'fixa_receber' | 'repasse' | 'venda'

export interface MovimentoPrevisto {
  dia: string
  tipo: TipoMovimento
  descricao: string
  /** Positivo entra, negativo sai. */
  valor: number
  atrasado?: boolean
}

export interface PontoSaldo {
  dia: string
  saldo: number
}

export interface PrevisaoCaixa {
  hoje: string
  ate: string
  saldoHoje: number
  movimentos: MovimentoPrevisto[]
  semVender: PontoSaldo[]
  vendendo: PontoSaldo[]
  menorSemVender: PontoSaldo
  menorVendendo: PontoSaldo
  fimSemVender: number
  fimVendendo: number
  reserva: number
  /** Quanto dá para gastar hoje (em compra) sem o caixa ficar abaixo da reserva nos próximos dias, mesmo sem vender. */
  podeGastar: number
  receberAtrasado: { quantidade: number; total: number }
  vendasPrevistas: { quantidade: number; total: number }
  semPreco: number
  giroDias: number
  giroFonte: 'suas vendas' | 'padrão, até você ter 3 vendas'
}

const DIAS_PADRAO = 21
const DIAS_HISTORICO = 180
/** Aparelho que já passou do giro: conta que vende em até uma semana (com ajuste de preço, se precisar). */
const DIAS_PARADO = 7

const cent = (v: number) => Math.round(v * 100) / 100

export function somarDias(iso: string, d: number): string {
  const x = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10) + d))
  return x.toISOString().slice(0, 10)
}

function diasEntre(de: string, ate: string): number {
  const a = Date.UTC(+de.slice(0, 4), +de.slice(5, 7) - 1, +de.slice(8, 10))
  const b = Date.UTC(+ate.slice(0, 4), +ate.slice(5, 7) - 1, +ate.slice(8, 10))
  return Math.round((b - a) / 86_400_000)
}

/** Igual ao banco (date + interval '1 month'): 31/01 vira 28/02 (ou 29/02). */
export function mesSeguinte(iso: string): string {
  const ano = +iso.slice(0, 4)
  const mes = +iso.slice(5, 7)
  const dia = +iso.slice(8, 10)
  const proxAno = mes === 12 ? ano + 1 : ano
  const proxMes = mes === 12 ? 1 : mes + 1
  const ultimo = new Date(Date.UTC(proxAno, proxMes, 0)).getUTCDate()
  return `${proxAno}-${String(proxMes).padStart(2, '0')}-${String(Math.min(dia, ultimo)).padStart(2, '0')}`
}

/** Mediana dos dias entre comprar e vender (seminovo próprio, últimos 180 dias, 3 vendas ou mais). */
export function giroDasVendas(vendas: VendaParaGiro[], hoje: string): { dias: number; fonte: PrevisaoCaixa['giroFonte'] } {
  const dias: number[] = []
  for (const v of vendas) {
    if (v.status === 'cancelada' || diasEntre(v.data_venda, hoje) > DIAS_HISTORICO) continue
    for (const it of v.itens) {
      const a = it.aparelho
      if (!it.aparelho_id || !a || !(Number(a.custo_compra) > 0) || (a.condicao && a.condicao !== 'seminovo')) continue
      dias.push(Math.max(0, diasEntre(a.data_compra, v.data_venda)))
    }
  }
  return dias.length >= 3 ? { dias: Math.round(mediana(dias)!), fonte: 'suas vendas' } : { dias: DIAS_PADRAO, fonte: 'padrão, até você ter 3 vendas' }
}

/** Próximas contas de cada série fixa que o banco ainda não criou (ele cria só até 10 dias à frente). */
function fixasFuturas(contas: ContaPrevista[], ate: string): { conta: ContaPrevista; dia: string }[] {
  const ultima = new Map<string, ContaPrevista>()
  for (const c of contas) {
    if (!c.recorrente || !c.serie_id) continue
    const atual = ultima.get(c.serie_id)
    if (!atual || c.data_vencimento > atual.data_vencimento) ultima.set(c.serie_id, c)
  }
  const saida: { conta: ContaPrevista; dia: string }[] = []
  for (const c of ultima.values()) {
    if (c.status === 'cancelada' || !c.recorrente) continue
    for (let d = mesSeguinte(c.data_vencimento), n = 0; d <= ate && n < 24; d = mesSeguinte(d), n++) saida.push({ conta: c, dia: d })
  }
  return saida
}

function linha(saldo: number, hoje: string, ate: string, movimentos: MovimentoPrevisto[]): PontoSaldo[] {
  const porDia = new Map<string, number>()
  for (const m of movimentos) porDia.set(m.dia, (porDia.get(m.dia) ?? 0) + m.valor)
  const pontos: PontoSaldo[] = []
  let s = saldo
  for (let d = hoje; d <= ate; d = somarDias(d, 1)) {
    s = cent(s + (porDia.get(d) ?? 0))
    pontos.push({ dia: d, saldo: s })
  }
  return pontos
}

const menor = (pontos: PontoSaldo[]) => pontos.reduce((m, p) => (p.saldo < m.saldo ? p : m), pontos[0]!)

export function previsaoCaixa(e: EntradaPrevisao): PrevisaoCaixa {
  const dias = e.dias ?? 30
  const taxa = e.taxa ?? 0.03
  const ate = somarDias(e.hoje, dias)
  const movimentos: MovimentoPrevisto[] = []

  for (const c of e.contasPagar) {
    if (c.status !== 'pendente' || c.data_vencimento > ate) continue
    const atrasado = c.data_vencimento < e.hoje
    movimentos.push({ dia: atrasado ? e.hoje : c.data_vencimento, tipo: 'pagar', descricao: c.descricao, valor: -Math.abs(Number(c.valor)), atrasado })
  }
  for (const { conta, dia } of fixasFuturas(e.contasPagar, ate)) {
    movimentos.push({ dia, tipo: 'fixa_pagar', descricao: conta.descricao, valor: -Math.abs(Number(conta.valor)) })
  }

  let atrasadoQtd = 0
  let atrasadoTotal = 0
  for (const c of e.contasReceber) {
    if (c.status !== 'pendente' || c.data_vencimento > ate) continue
    if (c.data_vencimento < e.hoje) {
      atrasadoQtd++
      atrasadoTotal += Math.abs(Number(c.valor))
      continue
    }
    movimentos.push({ dia: c.data_vencimento, tipo: 'receber', descricao: c.descricao, valor: Math.abs(Number(c.valor)) })
  }
  for (const { conta, dia } of fixasFuturas(e.contasReceber, ate)) {
    movimentos.push({ dia, tipo: 'fixa_receber', descricao: conta.descricao, valor: Math.abs(Number(conta.valor)) })
  }

  for (const r of e.repasses) {
    if (r.ate > ate) continue
    const atrasado = r.ate < e.hoje
    movimentos.push({ dia: atrasado ? e.hoje : r.ate, tipo: 'repasse', descricao: `Repasse ${r.codigo} · ${r.dono}`, valor: -Math.abs(Number(r.valor)), atrasado })
  }

  const giro = giroDasVendas(e.vendas, e.hoje)
  let semPreco = 0
  let vendasQtd = 0
  let vendasTotal = 0
  for (const a of e.estoque) {
    if (!['em_estoque', 'reservado'].includes(a.status) || !(a.custo > 0)) continue
    if (a.preco === null || !(a.preco > 0)) {
      semPreco++
      continue
    }
    let dia = somarDias(a.data_compra, giro.dias)
    if (a.status === 'reservado') dia = somarDias(e.hoje, 1)
    else if (dia <= e.hoje) dia = somarDias(e.hoje, DIAS_PARADO)
    if (dia > ate) continue
    const valor = cent(a.preco * (1 - taxa))
    vendasQtd++
    vendasTotal += valor
    movimentos.push({ dia, tipo: 'venda', descricao: `Venda provável: ${a.nome}`, valor })
  }

  movimentos.sort((a, b) => a.dia.localeCompare(b.dia) || a.valor - b.valor || a.descricao.localeCompare(b.descricao))
  const semVender = linha(e.saldoHoje, e.hoje, ate, movimentos.filter((m) => m.tipo !== 'venda'))
  const vendendo = linha(e.saldoHoje, e.hoje, ate, movimentos)
  const menorSem = menor(semVender)
  const reserva = Math.max(0, cent(e.reserva ?? 0))
  // O dia de hoje conta: comprar hoje tira do saldo de hoje em diante.
  const piso = Math.min(e.saldoHoje, menorSem.saldo)
  return {
    hoje: e.hoje,
    ate,
    saldoHoje: cent(e.saldoHoje),
    movimentos,
    semVender,
    vendendo,
    menorSemVender: menorSem,
    menorVendendo: menor(vendendo),
    fimSemVender: semVender[semVender.length - 1]!.saldo,
    fimVendendo: vendendo[vendendo.length - 1]!.saldo,
    reserva,
    podeGastar: Math.max(0, Math.floor((piso - reserva) / 50) * 50),
    receberAtrasado: { quantidade: atrasadoQtd, total: cent(atrasadoTotal) },
    vendasPrevistas: { quantidade: vendasQtd, total: cent(vendasTotal) },
    semPreco,
    giroDias: giro.dias,
    giroFonte: giro.fonte,
  }
}
