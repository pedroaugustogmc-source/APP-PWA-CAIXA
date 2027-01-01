// As 12 melhorias de Avisos que o Pedro aprovou (25/12/2026, noite). Tudo é conta feita na hora,
// sem tabela nova: a soneca, o histórico e o horário do resumo ficam guardados neste aparelho.
import type { AvisoPlataforma } from './avisosPlataforma'

const reais = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const curta = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
const utc = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10))
const entre = (de: string, ate: string) => Math.round((utc(ate) - utc(de)) / 86_400_000)
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10)
export const somarDias = (dia: string, n: number) => iso(utc(dia) + n * 86_400_000)

/* ---------- Assuntos (filtro) ---------- */

export type Assunto = 'dinheiro' | 'estoque' | 'loja' | 'consignados' | 'clientes' | 'tarefas'
export const ASSUNTOS: Assunto[] = ['dinheiro', 'estoque', 'loja', 'consignados', 'clientes', 'tarefas']
export const ROTULO_ASSUNTO: Record<Assunto, string> = {
  dinheiro: 'Dinheiro',
  estoque: 'Estoque',
  loja: 'Loja',
  consignados: 'Consignados',
  clientes: 'Clientes',
  tarefas: 'Para fazer',
}

export function assuntoDoAviso(a: Pick<AvisoPlataforma, 'chave' | 'area'>): Assunto {
  const k = a.chave.split(':')[0]!
  if (k === 'repasse' || k === 'consignacao') return 'consignados'
  if (['parados', 'concentrado', 'oportunidade', 'lancamento', 'mercado', 'sem-imei'].includes(k)) return 'estoque'
  if (a.area === 'financeiro') return 'dinheiro'
  if (a.area === 'clientes') return 'clientes'
  if (a.area === 'loja') return 'loja'
  return 'tarefas'
}

/* ---------- Datas fortes e prazos ---------- */

/** n-ésimo dia da semana (0 = domingo) do mês. */
function nEsimo(ano: number, mes: number, diaSemana: number, n: number): string {
  const primeiro = new Date(Date.UTC(ano, mes - 1, 1)).getUTCDay()
  return iso(Date.UTC(ano, mes - 1, 1 + ((diaSemana - primeiro + 7) % 7) + (n - 1) * 7))
}

export interface DataForte {
  chave: string
  nome: string
  dia: string
  dica: string
}

export function datasFortes(ano: number): DataForte[] {
  return [
    { chave: 'volta-aulas', nome: 'Volta às aulas', dia: `${ano}-02-01`, dica: 'Aparelhos de entrada (iPhone 11 a 13) costumam sair mais.' },
    { chave: 'maes', nome: 'Dia das Mães', dia: nEsimo(ano, 5, 0, 2), dica: 'Deixe anúncios prontos e estoque conferido.' },
    // Black Friday: a sexta depois da quarta quinta-feira de novembro.
    { chave: 'black-friday', nome: 'Black Friday', dia: somarDias(nEsimo(ano, 11, 4, 4), 1), dica: 'Só anuncie desconto que a sua margem aguenta.' },
    { chave: 'decimo', nome: '13º salário', dia: `${ano}-11-30`, dica: 'A 1ª parcela sai até 30/11 e a 2ª até 20/12: é quando mais se troca de celular.' },
  ]
}

/** Prazos que o Pedro já informou. Novos prazos ele cria em "Programar aviso". */
export const PRAZOS_FIXOS = [{ chave: 'vercel', nome: 'Código da Vercel', dia: '2027-01-20', texto: 'Sem ele a publicação para. Resolva na conta da Vercel.' }]

export function avisosDeCalendario(hoje: string): AvisoPlataforma[] {
  const saida: AvisoPlataforma[] = []
  const ano = +hoje.slice(0, 4)
  for (const d of [...datasFortes(ano), ...datasFortes(ano + 1)]) {
    const faltam = entre(hoje, d.dia)
    if (faltam < 0 || faltam > 30) continue
    saida.push({
      chave: `data-forte:${d.chave}:${d.dia}:${faltam <= 15 ? 15 : 30}`,
      area: 'tarefas',
      nivel: faltam <= 15 ? 'atencao' : 'info',
      titulo: faltam === 0 ? `Hoje: ${d.nome}` : `${d.nome} em ${faltam} ${faltam === 1 ? 'dia' : 'dias'}`,
      texto: `${curta(d.dia)}. ${d.dica}`,
      quando: d.dia,
      link: '/estoque/aparelhos',
      rotuloLink: 'Conferir estoque',
    })
  }
  for (const p of PRAZOS_FIXOS) {
    const faltam = entre(hoje, p.dia)
    if (faltam > 30 || faltam < -15) continue
    saida.push({
      chave: `prazo:${p.chave}`,
      area: 'tarefas',
      nivel: faltam <= 7 ? 'urgente' : 'atencao',
      titulo: faltam < 0 ? `${p.nome}: prazo passou` : faltam === 0 ? `${p.nome}: prazo é hoje` : `${p.nome}: faltam ${faltam} ${faltam === 1 ? 'dia' : 'dias'}`,
      texto: `Até ${curta(p.dia)}. ${p.texto}`,
      quando: p.dia,
    })
  }
  return saida
}

/* ---------- Cadastro incompleto, estoque concentrado, anúncio parado, fora do normal, oportunidade ---------- */

export interface VendaExtra {
  id: string
  data_venda: string
  status: string
  cliente_id: string | null
  cliente_nome: string | null
  lucro: number | null
}

export interface EntradaExtras {
  hoje: string
  vendas: VendaExtra[]
  /** Aparelhos próprios em estoque. */
  aparelhos: { id: string; modelo: string | null; nome: string | null; imei: string | null }[]
  clientes: { id: string; nome: string; contato: string | null }[]
  despesas: { id: string; descricao: string; valor: number; data_vencimento: string; status: string; repetida: boolean }[]
  anuncios: { id: string; codigo: string; nome: string; preco_desde: string | null; toquesRecentes: number }[]
  oportunidade: { nome: string; teto: number; lucro: number } | null
}

const lista = (nomes: string[]) => nomes.slice(0, 3).join(', ') + (nomes.length > 3 ? ` e mais ${nomes.length - 3}` : '')

export function avisosExtras(e: EntradaExtras): AvisoPlataforma[] {
  const saida: AvisoPlataforma[] = []
  const agora = `${e.hoje}T12:00:00`
  const concluidas = e.vendas.filter((v) => v.status === 'concluida')

  const semCliente = concluidas.filter((v) => !v.cliente_id && !v.cliente_nome?.trim() && entre(v.data_venda.slice(0, 10), e.hoje) <= 90)
  if (semCliente.length)
    saida.push({
      chave: 'incompleto-venda',
      area: 'tarefas',
      nivel: 'info',
      titulo: `${semCliente.length} ${semCliente.length === 1 ? 'venda sem cliente' : 'vendas sem cliente'}`,
      texto: `Nos últimos 90 dias. Sem o nome, você não acha o comprador se der problema.`,
      quando: agora,
      link: '/vendas',
      rotuloLink: 'Abrir vendas',
    })
  const semImei = e.aparelhos.filter((a) => !a.imei?.trim())
  if (semImei.length)
    saida.push({
      chave: 'sem-imei',
      area: 'tarefas',
      nivel: 'atencao',
      titulo: `${semImei.length} ${semImei.length === 1 ? 'aparelho sem IMEI' : 'aparelhos sem IMEI'}`,
      texto: lista(semImei.map((a) => (a.nome || a.modelo || 'Aparelho').trim())),
      quando: agora,
      link: '/estoque/aparelhos',
      rotuloLink: 'Completar no estoque',
    })
  const semTel = e.clientes.filter((c) => !c.contato?.trim())
  if (semTel.length)
    saida.push({
      chave: 'incompleto-cliente',
      area: 'tarefas',
      nivel: 'info',
      titulo: `${semTel.length} ${semTel.length === 1 ? 'cliente sem telefone' : 'clientes sem telefone'}`,
      texto: lista(semTel.map((c) => c.nome)),
      quando: agora,
      link: '/financeiro/clientes',
      rotuloLink: 'Completar clientes',
    })

  if (e.aparelhos.length >= 4) {
    const por = new Map<string, { nome: string; n: number }>()
    for (const a of e.aparelhos) {
      const nome = (a.modelo || a.nome || '').trim()
      if (!nome) continue
      const k = nome.toLowerCase().replace(/\s+/g, ' ')
      por.set(k, { nome, n: (por.get(k)?.n ?? 0) + 1 })
    }
    const maior = [...por.entries()].sort((a, b) => b[1].n - a[1].n)[0]
    if (maior && maior[1].n / e.aparelhos.length > 0.4)
      saida.push({
        chave: `concentrado:${maior[0]}`,
        area: 'loja',
        nivel: 'info',
        titulo: `Estoque concentrado em ${maior[1].nome}`,
        texto: `${maior[1].n} de ${e.aparelhos.length} aparelhos são esse modelo. Se o preço dele cair, o prejuízo vem junto.`,
        quando: agora,
        link: '/estoque/aparelhos',
        rotuloLink: 'Ver estoque',
      })
  }

  for (const a of e.anuncios) {
    if (!a.preco_desde || a.toquesRecentes > 0) continue
    const dias = entre(a.preco_desde.slice(0, 10), e.hoje)
    if (dias < 15) continue
    saida.push({
      chave: `anuncio-parado:${a.id}`,
      area: 'loja',
      nivel: 'atencao',
      titulo: `Anúncio parado há ${dias} dias`,
      texto: `${a.codigo} ${a.nome}: mesmo preço e nenhum toque no WhatsApp em 15 dias. Troque a foto ou o preço.`,
      quando: a.preco_desde,
      link: `/estoque/vitrine/${a.id}`,
      rotuloLink: 'Editar anúncio',
    })
  }

  // Lucro muito abaixo da sua média: vendas dos últimos 7 dias contra a média dos 90 dias anteriores.
  const comLucro = concluidas.filter((v) => v.lucro !== null)
  const base = comLucro.filter((v) => {
    const d = entre(v.data_venda.slice(0, 10), e.hoje)
    return d > 7 && d <= 97
  })
  if (base.length >= 5) {
    const media = base.reduce((t, v) => t + v.lucro!, 0) / base.length
    for (const v of comLucro) {
      if (entre(v.data_venda.slice(0, 10), e.hoje) > 7 || media <= 0 || v.lucro! >= media * 0.4) continue
      saida.push({
        chave: `lucro-baixo:${v.id}`,
        area: 'financeiro',
        nivel: v.lucro! < 0 ? 'urgente' : 'atencao',
        titulo: v.lucro! < 0 ? 'Venda com prejuízo' : 'Venda com lucro muito baixo',
        texto: `${reais(v.lucro!)} em ${curta(v.data_venda)}. A sua média é ${reais(media)}. Confira o custo e o preço lançados.`,
        quando: v.data_venda,
        link: '/vendas',
        rotuloLink: 'Conferir venda',
      })
    }
  }

  // Lançamento repetido: mesma descrição, valor e dia (fora contas fixas e parcelas).
  const vistos = new Map<string, number>()
  for (const d of e.despesas) {
    if (d.status === 'cancelada' || d.repetida || entre(d.data_vencimento, e.hoje) > 30) continue
    const k = `${d.descricao.trim().toLowerCase()}|${d.valor}|${d.data_vencimento}`
    const n = (vistos.get(k) ?? 0) + 1
    vistos.set(k, n)
    if (n === 2)
      saida.push({
        chave: `repetido:${k}`,
        area: 'financeiro',
        nivel: 'atencao',
        titulo: 'Lançamento repetido?',
        texto: `${d.descricao} · ${reais(d.valor)} aparece duas vezes em ${curta(d.data_vencimento)}. Se foi engano, apague um.`,
        quando: d.data_vencimento,
        link: '/financeiro/pagar',
        rotuloLink: 'Conferir',
      })
  }

  if (e.oportunidade)
    saida.push({
      chave: `oportunidade:${e.oportunidade.nome}`,
      area: 'loja',
      nivel: 'info',
      titulo: `Oportunidade: ${e.oportunidade.nome}`,
      texto: `Cabe no seu caixa. Pagando até ${reais(e.oportunidade.teto)}, o lucro esperado é ${reais(e.oportunidade.lucro)}. Confira 2 ou 3 anúncios reais antes.`,
      quando: agora,
      link: '/financeiro/investimentos',
      rotuloLink: 'Ver a conta',
    })

  return saida
}

/* ---------- Soneca, histórico e resumo do dia (neste aparelho) ---------- */

function ler<T>(chave: string, vazio: T): T {
  try {
    return (JSON.parse(localStorage.getItem(chave) ?? 'null') as T) ?? vazio
  } catch {
    return vazio
  }
}
function guardar(chave: string, v: unknown) {
  try {
    localStorage.setItem(chave, JSON.stringify(v))
  } catch {
    /* sem espaço: segue sem guardar */
  }
}

const SONECA = 'phoneitz-avisos-soneca'
const HISTORICO = 'phoneitz-avisos-historico'
const ABERTOS = 'phoneitz-avisos-abertos'
const RESUMO = 'phoneitz-avisos-resumo'

/** chave do aviso → primeiro dia em que ele volta. */
export type Soneca = Record<string, string>
export const lerSoneca = () => ler<Soneca>(SONECA, {})

export function separarSoneca<T extends { chave: string }>(avisos: T[], soneca: Soneca, hoje: string): { ativos: T[]; adiados: T[] } {
  const ativos: T[] = []
  const adiados: T[] = []
  for (const a of avisos) ((soneca[a.chave] ?? '') > hoje ? adiados : ativos).push(a)
  return { ativos, adiados }
}

export function adiar(chave: string, hoje: string): Soneca {
  const s = Object.fromEntries(Object.entries(lerSoneca()).filter(([, ate]) => ate > hoje))
  s[chave] = somarDias(hoje, 1)
  guardar(SONECA, s)
  return s
}

export function acordar(chave: string): Soneca {
  const s = lerSoneca()
  delete s[chave]
  guardar(SONECA, s)
  return s
}

export interface Resolvido {
  chave: string
  titulo: string
  texto: string
  /** ISO de quando o aviso saiu da lista. */
  quando: string
}

export const lerHistorico = () => ler<Resolvido[]>(HISTORICO, [])

/** Avisos de calendário somem pela data, não por terem sido resolvidos. */
const some_sozinho = (chave: string) => /^(data-forte|prazo|oportunidade|lancamento|mercado):?/.test(chave)

/** Compara com o que estava aberto na última leitura completa: o que sumiu foi resolvido. */
export function registrarResolvidos(atuais: { chave: string; titulo: string; texto: string }[], agora: string): Resolvido[] {
  const antes = ler<{ chave: string; titulo: string; texto: string }[]>(ABERTOS, [])
  const agoraAbertos = new Set(atuais.map((a) => a.chave))
  const novos = antes.filter((a) => !agoraAbertos.has(a.chave) && !some_sozinho(a.chave)).map((a) => ({ ...a, quando: agora }))
  guardar(
    ABERTOS,
    atuais.map(({ chave, titulo, texto }) => ({ chave, titulo, texto })),
  )
  const hist = [...novos, ...lerHistorico()].slice(0, 100)
  if (novos.length) guardar(HISTORICO, hist)
  return hist
}

export interface PrefResumo {
  /** "08:00"; vazio = desligado. */
  hora: string
  /** Dia em que o resumo já foi fechado. */
  visto: string
}
export const lerPrefResumo = () => ler<PrefResumo>(RESUMO, { hora: '', visto: '' })
export function guardarPrefResumo(p: PrefResumo) {
  guardar(RESUMO, p)
}
export function mostrarResumo(p: PrefResumo, hoje: string, horaAgora: string): boolean {
  return !!p.hora && p.visto !== hoje && horaAgora >= p.hora
}

/** "3 de dinheiro, 2 do estoque". */
export function frasePorAssunto(avisos: Pick<AvisoPlataforma, 'chave' | 'area'>[]): string {
  const n = new Map<Assunto, number>()
  for (const a of avisos) n.set(assuntoDoAviso(a), (n.get(assuntoDoAviso(a)) ?? 0) + 1)
  return ASSUNTOS.filter((s) => n.has(s))
    .map((s) => `${n.get(s)} em ${ROTULO_ASSUNTO[s]}`)
    .join(' · ')
}
