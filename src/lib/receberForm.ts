import { formatBRL, formatDate } from './format'

// Formulário do A receber no modelo novo (pedido do Pedro, 25/12/2026): Mensal, Avulsa ou Parcelada,
// valor sempre igual ou que muda todo mês, e quando avisar. As contas ficam aqui para serem testadas.

export type TipoEntrada = 'mensal' | 'avulsa' | 'parcelada'
export type AvisoReceber = '7_dias' | '1_dia' | 'no_dia' | 'atrasado'

export const AVISOS_RECEBER: { chave: AvisoReceber; rotulo: string }[] = [
  { chave: '7_dias', rotulo: '7 dias antes' },
  { chave: '1_dia', rotulo: '1 dia antes' },
  { chave: 'no_dia', rotulo: 'No dia' },
  { chave: 'atrasado', rotulo: 'Se atrasar' },
]
export const AVISOS_PADRAO: AvisoReceber[] = ['7_dias', 'no_dia', 'atrasado']

export const EXPLICACAO_TIPO: Record<TipoEntrada, string> = {
  mensal:
    'Entra todo mês: aluguel, mensalidade, comissão, um valor combinado sem data para acabar. Você cadastra uma vez só e ela aparece sozinha em todos os meses, com os avisos, até você parar.',
  avulsa: 'Entra uma vez só: o restante de uma venda, um empréstimo que vão te devolver, um sinal combinado.',
  parcelada:
    'Entra em parcelas com data para acabar: venda parcelada direto com o cliente, sem maquininha. Você cadastra uma vez e o app cria todas as parcelas, uma por mês, com os avisos.',
}

const pad = (n: number) => String(n).padStart(2, '0')
const ultimoDia = (ano: number, mes: number) => new Date(ano, mes, 0).getDate()

/** Soma meses mantendo o dia; em mês mais curto, cai no último dia (31/01 + 1 = 28/02, + 2 = 31/03). */
export function somarMeses(iso: string, meses: number): string {
  const [a, m, d] = iso.split('-').map(Number) as [number, number, number]
  const total = a * 12 + (m - 1) + meses
  const ano = Math.floor(total / 12)
  const mes = (total % 12) + 1
  return `${ano}-${pad(mes)}-${pad(Math.min(d, ultimoDia(ano, mes)))}`
}

/** Divide um total em n parcelas em centavos; a diferença do arredondamento vai para a última. */
export function dividirParcelas(total: number, n: number): number[] {
  const centavos = Math.round(total * 100)
  const base = Math.floor(centavos / n)
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? centavos - base * (n - 1) : base) / 100)
}

export interface Parcela {
  parcela: number
  data: string
  valor: number
}

export function gerarParcelas(primeira: string, n: number, valor: number, valorEhTotal: boolean): Parcela[] {
  const valores = valorEhTotal ? dividirParcelas(valor, n) : Array.from({ length: n }, () => Math.round(valor * 100) / 100)
  return valores.map((v, i) => ({ parcela: i + 1, data: somarMeses(primeira, i), valor: v }))
}

/** "iPhone 13 · parcela 2 de 6" (ou só "Parcela 2 de 6"). */
export function descricaoParcela(doQue: string, parcela: number, parcelas: number): string {
  const base = doQue.trim()
  return base ? `${base} · parcela ${parcela} de ${parcelas}` : `Parcela ${parcela} de ${parcelas}`
}

/** Tira o "· parcela 2 de 6" para editar só o "Do quê". */
export function semSufixoParcela(descricao: string): string {
  return descricao.replace(/\s*·\s*parcela \d+ de \d+$/i, '').replace(/^parcela \d+ de \d+$/i, '').trim()
}

export function descricaoPadrao(tipo: TipoEntrada): string {
  return tipo === 'mensal' ? 'Entrada mensal' : 'Entrada avulsa'
}

const SEMANA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado']

export function resumoEntrada(e: {
  tipo: TipoEntrada
  primeira: string
  valor: number
  variavel: boolean
  parcelas: number
  valorEhTotal: boolean
}): { titulo: string; texto: string } {
  const dia = Number(e.primeira.slice(8, 10))
  const mesCurto = dia >= 29 ? ' Em mês mais curto, entra no último dia.' : ''
  if (e.tipo === 'mensal') {
    const valorTexto =
      e.valor <= 0
        ? ' Digite o valor para ver quanto dá no ano.'
        : e.variavel
          ? ' O valor muda: todo mês a entrada aparece com o último valor e o app te lembra de conferir.'
          : ` Dá ${formatBRL(e.valor * 12)} em 12 meses.`
    return { titulo: `Todo dia ${dia}`, texto: `Começa em ${formatDate(e.primeira)} e repete sem data final.${valorTexto}${mesCurto}` }
  }
  if (e.tipo === 'avulsa') {
    const semana = SEMANA[new Date(`${e.primeira}T00:00:00`).getDay()]
    return {
      titulo: `Uma vez só, em ${formatDate(e.primeira)}`,
      texto: `Cai numa ${semana}.${e.valor > 0 ? ` ${formatBRL(e.valor)} para receber.` : ' Digite o valor.'} Quando receber, é só marcar como recebida.`,
    }
  }
  const lista = gerarParcelas(e.primeira, e.parcelas, e.valor, e.valorEhTotal)
  const ultima = lista[lista.length - 1]!
  let valorTexto = ' Digite o valor para ver cada parcela.'
  if (e.valor > 0) {
    const primeiraValor = lista[0]!.valor
    const total = lista.reduce((t, p) => t + p.valor, 0)
    const diferente = ultima.valor !== primeiraValor ? ` (a última de ${formatBRL(ultima.valor)})` : ''
    valorTexto = ` ${e.parcelas}x de ${formatBRL(primeiraValor)}${diferente}, total de ${formatBRL(total)}.`
  }
  return { titulo: `${e.parcelas} parcelas, todo dia ${dia}`, texto: `De ${formatDate(e.primeira)} a ${formatDate(ultima.data)}.${valorTexto}${mesCurto}` }
}
