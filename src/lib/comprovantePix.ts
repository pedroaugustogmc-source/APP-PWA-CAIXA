// Conferência de comprovante Pix contra golpe (pedido do Pedro, 24/12/2026). Só dentro do painel.
// O Pedro manda o print do comprovante que o cliente enviou; a leitura roda no próprio aparelho e
// devolve valor, data e hora, quem pagou, quem recebeu e o código da transação (ID E2E).
// A conferência compara com o que ele esperava e aponta o que não bate.
// Nunca substitui olhar o extrato no app do banco: comprovante pode ser montado.
//
// O ID E2E do Pix tem 32 caracteres: "E" + 8 números do banco (ISPB) + data e hora UTC (AAAAMMDDHHMM)
// + 11 letras ou números. A data do ID tem que bater com a data impressa no comprovante.

export interface LeituraComprovante {
  valor: number | null
  data: string | null
  hora: string | null
  pagador: string | null
  recebedor: string | null
  e2e: string | null
  /** Data e hora (em Brasília) que estão dentro do ID E2E. */
  dataDoE2e: string | null
  horaDoE2e: string | null
  agendado: boolean
  textoLido: string
}

const MESES: Record<string, number> = {
  jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6, jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12,
  janeiro: 1, fevereiro: 2, marco: 3, abril: 4, maio: 5, junho: 6, julho: 7, agosto: 8, setembro: 9, outubro: 10, novembro: 11, dezembro: 12,
}

function simples(t: string): string {
  return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

/** "R$ 2.390,00" → 2390 */
export function lerValor(t: string): number | null {
  const m = /R\s*\$\s*([\d.]{1,9},\d{2})/.exec(t.replace(/\s+/g, ' '))
  if (!m) return null
  const v = Number(m[1]!.replace(/\./g, '').replace(',', '.'))
  return Number.isFinite(v) && v > 0 ? v : null
}

const dois = (n: number) => String(n).padStart(2, '0')

function lerData(t: string): string | null {
  const s = simples(t)
  let m = /\b(\d{2})\/(\d{2})\/(\d{4})\b/.exec(s)
  if (m) return `${m[3]}-${m[2]}-${m[1]}`
  m = /\b(\d{1,2})\s*(?:de\s+)?([a-z]{3,9})\.?\s*(?:de\s+)?(\d{4})\b/.exec(s)
  if (m && MESES[m[2]!] ) return `${m[3]}-${dois(MESES[m[2]!]!)}-${dois(Number(m[1]))}`
  if (m && MESES[m[2]!.slice(0, 3)]) return `${m[3]}-${dois(MESES[m[2]!.slice(0, 3)]!)}-${dois(Number(m[1]))}`
  return null
}

function lerHora(t: string): string | null {
  const m = /\b([01]\d|2[0-3])[:h]([0-5]\d)(?::[0-5]\d)?\b/.exec(t)
  return m ? `${m[1]}:${m[2]}` : null
}

/** Acha o ID E2E (corrige O→0 nos números do banco e da data, que a leitura às vezes troca). */
export function lerE2e(t: string): string | null {
  const limpo = t.replace(/\s+/g, '')
  const m = /[E£€]([0-9O]{8})([0-9O]{12})([A-Za-z0-9]{11})/.exec(limpo)
  if (!m) return null
  const num = (x: string) => x.replace(/O/g, '0')
  return `E${num(m[1]!)}${num(m[2]!)}${m[3]}`
}

/** Data e hora do E2E (UTC no código) passadas para o horário de Brasília (UTC−3). */
export function dataDoE2e(e2e: string): { data: string; hora: string } | null {
  const d = /^E\d{8}(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})/.exec(e2e)
  if (!d) return null
  const [ano, mes, dia, h, min] = d.slice(1).map(Number) as [number, number, number, number, number]
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31 || h > 23 || min > 59) return null
  const utc = new Date(Date.UTC(ano, mes - 1, dia, h, min))
  const br = new Date(utc.getTime() - 3 * 3600_000)
  return {
    data: `${br.getUTCFullYear()}-${dois(br.getUTCMonth() + 1)}-${dois(br.getUTCDate())}`,
    hora: `${dois(br.getUTCHours())}:${dois(br.getUTCMinutes())}`,
  }
}

// Rótulos só no começo da linha ("De", "Para: Pedro..."), para um nome com "de" ("Pedro de Castro") não virar rótulo.
const ROTULO_PAGADOR = /^(de|origem|pagador|quem pagou|dados do pagador|dados de origem|enviado por|conta de origem)\b[:\s]*/
const ROTULO_RECEBEDOR = /^(para|destino|recebedor|quem recebeu|favorecido|dados do recebedor|dados do favorecido|dados de destino|beneficiario|conta de destino)\b[:\s]*/
const LINHA_NAO_NOME = /(cpf|cnpj|chave|instituic|banco|agencia|conta|valor|data|hora|id|tipo|r\$|\d{3}\.\d{3}|\*\*\*|pix|transac|autentica|comprovante)/

function nomeNaLinha(linha: string): string | null {
  const s = simples(linha)
  if (LINHA_NAO_NOME.test(s.replace(/^(nome)\b/, ''))) {
    // "Nome  João da Silva" ainda vale
    const m = /^nome[:\s]+(.+)$/i.exec(linha.trim())
    if (m && !LINHA_NAO_NOME.test(simples(m[1]!))) return limparNome(m[1]!)
    return null
  }
  const so = linha.replace(/^(nome|de|para|origem|destino|pagador|recebedor|favorecido)[:\s]+/i, '').trim()
  if (!/^[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'.\s]{4,60}$/.test(so)) return null
  if (so.split(/\s+/).length < 2) return null
  return limparNome(so)
}

function limparNome(n: string): string {
  return n.replace(/\s+/g, ' ').trim()
}

/** Lê o texto de um comprovante (Nubank, Itaú, Bradesco, Caixa, BB, Inter, PicPay, Mercado Pago...). */
export function lerComprovante(texto: string): LeituraComprovante {
  const linhas = texto.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  const tudo = linhas.join('\n')
  const s = simples(tudo)

  // Valor: depois de "Valor"; senão o primeiro R$ do comprovante.
  let valor: number | null = null
  for (let i = 0; i < linhas.length && valor === null; i++) {
    if (/\bvalor\b/.test(simples(linhas[i]!))) valor = lerValor(linhas[i]!) ?? lerValor(linhas[i + 1] ?? '')
  }
  valor ??= lerValor(tudo)

  // Data e hora: a primeira data do comprovante (normalmente a do pagamento).
  let data: string | null = null
  let hora: string | null = null
  for (let i = 0; i < linhas.length && !data; i++) {
    const d = lerData(linhas[i]!)
    if (d) {
      data = d
      hora = lerHora(linhas[i]!) ?? lerHora(linhas[i + 1] ?? '')
    }
  }
  hora ??= lerHora(tudo)

  // Quem pagou e quem recebeu: o primeiro nome depois de cada rótulo.
  let pagador: string | null = null
  let recebedor: string | null = null
  let modo: 'pagador' | 'recebedor' | null = null
  for (const linha of linhas) {
    const sl = simples(linha)
    let resto = linha
    const rec = ROTULO_RECEBEDOR.exec(sl)
    const pag = rec ? null : ROTULO_PAGADOR.exec(sl)
    if (rec) {
      modo = 'recebedor'
      resto = linha.slice(rec[0].length)
    } else if (pag) {
      modo = 'pagador'
      resto = linha.slice(pag[0].length)
    }
    const nome = resto.trim() ? nomeNaLinha(resto) : null
    if (!nome || !modo) continue
    if (modo === 'pagador' && !pagador) pagador = nome
    if (modo === 'recebedor' && !recebedor) recebedor = nome
  }

  const e2e = lerE2e(tudo)
  const doE2e = e2e ? dataDoE2e(e2e) : null
  const agendado = /\bagendad[oa]s?\b|\bagendamento\b|\bprogramad[oa]\b/.test(s)

  return {
    valor,
    data,
    hora,
    pagador,
    recebedor,
    e2e,
    dataDoE2e: doE2e?.data ?? null,
    horaDoE2e: doE2e?.hora ?? null,
    agendado,
    textoLido: tudo,
  }
}

export type GravidadeAlerta = 'grave' | 'atencao' | 'ok'

export interface ItemConferenciaPix {
  chave: 'valor' | 'data' | 'recebedor' | 'e2e' | 'e2e_data' | 'agendado' | 'repetido' | 'pagador'
  gravidade: GravidadeAlerta
  texto: string
}

export interface EsperadoPix {
  valor: number | null
  hoje: string
  /** Nome de quem tem que receber (o dono da conta Pix da loja). */
  recebedor: string | null
  /** Nome do cliente, se souber (para conferir quem pagou). */
  cliente?: string | null
  /** O mesmo código E2E apareceu numa conferência de mais de 30 minutos atrás (golpe do repetido). */
  e2eJaUsadoEm?: string | null
  /** Você mesmo conferiu este comprovante há pouco (menos de 30 minutos): não é golpe. */
  e2eConferidoHaPouco?: boolean
}

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const dataBr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`

function nomesBatem(a: string, b: string): boolean {
  const pa = simples(a).split(/\s+/).filter((p) => p.length > 2 && !['dos', 'das', 'de', 'da', 'do'].includes(p))
  const pb = simples(b).split(/\s+/).filter((p) => p.length > 2 && !['dos', 'das', 'de', 'da', 'do'].includes(p))
  if (!pa.length || !pb.length) return false
  // Bancos abreviam ("PEDRO A G CASTRO"): o primeiro nome e pelo menos mais uma parte batendo.
  return pa[0] === pb[0] && (pa.length === 1 || pb.length === 1 || pa.slice(1).some((p) => pb.includes(p)))
}

function minutosEntre(h1: string, h2: string): number {
  const [a, b] = h1.split(':').map(Number) as [number, number]
  const [c, d] = h2.split(':').map(Number) as [number, number]
  return Math.abs(a * 60 + b - (c * 60 + d))
}

/** Compara o comprovante com o esperado. "grave" = não entregue o aparelho antes de ver no extrato. */
export function conferirComprovante(l: LeituraComprovante, e: EsperadoPix): ItemConferenciaPix[] {
  const itens: ItemConferenciaPix[] = []
  if (l.agendado) itens.push({ chave: 'agendado', gravidade: 'grave', texto: 'É um Pix AGENDADO: o dinheiro ainda não saiu. Só entregue quando cair na sua conta.' })

  if (l.valor === null) itens.push({ chave: 'valor', gravidade: 'atencao', texto: 'Não consegui ler o valor. Confira no print.' })
  else if (e.valor !== null && Math.abs(l.valor - e.valor) > 0.009)
    itens.push({ chave: 'valor', gravidade: 'grave', texto: `Valor diferente: o comprovante mostra ${brl(l.valor)}, a venda é de ${brl(e.valor)}.` })
  else itens.push({ chave: 'valor', gravidade: 'ok', texto: `Valor ${brl(l.valor)}${e.valor !== null ? ', igual ao da venda' : ''}.` })

  if (l.data === null) itens.push({ chave: 'data', gravidade: 'atencao', texto: 'Não consegui ler a data. Confira no print.' })
  else if (l.data !== e.hoje) itens.push({ chave: 'data', gravidade: 'grave', texto: `Comprovante de outro dia (${dataBr(l.data)}). Pix de venda de hoje tem que ser de hoje.` })
  else itens.push({ chave: 'data', gravidade: 'ok', texto: `Feito hoje${l.hora ? `, às ${l.hora}` : ''}.` })

  if (l.recebedor === null) itens.push({ chave: 'recebedor', gravidade: 'atencao', texto: 'Não consegui ler quem recebeu. Confira se é você.' })
  else if (e.recebedor && !nomesBatem(l.recebedor, e.recebedor))
    itens.push({ chave: 'recebedor', gravidade: 'grave', texto: `O Pix foi para "${l.recebedor}", não para você (${e.recebedor}).` })
  else itens.push({ chave: 'recebedor', gravidade: e.recebedor ? 'ok' : 'atencao', texto: e.recebedor ? `Recebido por ${l.recebedor}.` : `Recebido por ${l.recebedor}. Confira se é você.` })

  if (l.pagador && e.cliente && !nomesBatem(l.pagador, e.cliente))
    itens.push({ chave: 'pagador', gravidade: 'atencao', texto: `Quem pagou foi "${l.pagador}", não ${e.cliente}. Pode ser de outra pessoa da família: pergunte.` })

  if (!l.e2e) itens.push({ chave: 'e2e', gravidade: 'atencao', texto: 'Sem o código da transação (ID E2E) no print. Peça o comprovante completo.' })
  else {
    itens.push({ chave: 'e2e', gravidade: 'ok', texto: `Código da transação no formato certo (final ${l.e2e.slice(-6)}).` })
    if (l.dataDoE2e && l.data && l.dataDoE2e !== l.data)
      itens.push({ chave: 'e2e_data', gravidade: 'grave', texto: `O código da transação é de ${dataBr(l.dataDoE2e)}, mas o comprovante diz ${dataBr(l.data)}: sinal de comprovante editado.` })
    else if (l.horaDoE2e && l.hora && l.dataDoE2e === l.data && minutosEntre(l.horaDoE2e, l.hora) > 10)
      itens.push({ chave: 'e2e_data', gravidade: 'grave', texto: `O código da transação é das ${l.horaDoE2e}, mas o comprovante diz ${l.hora}: sinal de comprovante editado.` })
  }

  if (e.e2eJaUsadoEm) itens.push({ chave: 'repetido', gravidade: 'grave', texto: `Este mesmo comprovante já foi usado em ${e.e2eJaUsadoEm}. Golpe do comprovante repetido.` })
  else if (e.e2eConferidoHaPouco) itens.push({ chave: 'repetido', gravidade: 'ok', texto: 'Você já conferiu este comprovante há pouco.' })
  return itens
}

export function resumoConferencia(itens: ItemConferenciaPix[]): { gravidade: GravidadeAlerta; titulo: string } {
  if (itens.some((i) => i.gravidade === 'grave')) return { gravidade: 'grave', titulo: 'Não entregue o aparelho: algo não bate.' }
  if (itens.some((i) => i.gravidade === 'atencao')) return { gravidade: 'atencao', titulo: 'Quase tudo certo, mas confira os pontos abaixo.' }
  return { gravidade: 'ok', titulo: 'O comprovante bate com a venda.' }
}
