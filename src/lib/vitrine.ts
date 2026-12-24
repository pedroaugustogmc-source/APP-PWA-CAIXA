// Regras da vitrine (a parte que o cliente vê). Tudo aqui é puro e testado em vitrine.test.ts.
// O banco confere de novo na hora de publicar (gatilho vitrine_aparelhos_antes_de_salvar);
// esta cópia existe para o painel mostrar o que falta ANTES de a pessoa tentar publicar.

export type StatusVitrine = 'rascunho' | 'disponivel' | 'reservado' | 'vendido'
export type Estado = 'impecavel' | 'marcas_leves' | 'marcas_visiveis'
export type Versao = 'brasil' | 'importado'
export type Chip = 'fisico_esim' | 'so_esim'
export type Acompanha = 'caixa' | 'cabo' | 'pelicula' | 'recibo'
export type PecaNome = 'tela' | 'bateria' | 'camera_traseira' | 'camera_frontal' | 'tampa_traseira' | 'alto_falante' | 'outra'
export type PecaStatus = 'original' | 'nao_original' | 'usada' | 'desconhecida'
export interface Peca {
  peca: PecaNome
  status: PecaStatus
}

export const ROTULO_STATUS: Record<StatusVitrine, string> = {
  rascunho: 'Rascunho',
  disponivel: 'No site',
  reservado: 'Reservado',
  vendido: 'Vendido',
}

// Estado do seminovo (pedido do Pedro, 24/12/2026): só "Seminovo" e "Semizero".
// "marcas_visiveis" continua aceito no banco só para dado antigo e aparece como "Seminovo".
export const ROTULO_ESTADO: Record<Estado, string> = {
  impecavel: 'Semizero',
  marcas_leves: 'Seminovo',
  marcas_visiveis: 'Seminovo',
}

/** As opções que aparecem para escolher, nesta ordem. */
export const ESTADOS_ESCOLHA: Estado[] = ['marcas_leves', 'impecavel']

export const ROTULO_ACOMPANHA: Record<Acompanha, string> = {
  caixa: 'Caixa',
  cabo: 'Carregador',
  pelicula: 'Película',
  recibo: 'Recibo de compra',
}

export const ROTULO_PECA: Record<PecaNome, string> = {
  tela: 'Tela',
  bateria: 'Bateria',
  camera_traseira: 'Câmera traseira',
  camera_frontal: 'Câmera frontal e Face ID',
  tampa_traseira: 'Tampa traseira',
  alto_falante: 'Alto-falante',
  outra: 'Outra peça',
}

export const ROTULO_PECA_STATUS: Record<PecaStatus, string> = {
  // Pedido do Pedro (24/12/2026): só "Original" e "Paralela". "usada" e "desconhecida" ficam só para dado antigo.
  original: 'peça original',
  nao_original: 'peça paralela',
  usada: 'peça original usada',
  desconhecida: 'peça desconhecida',
}

export function rotuloCapacidade(gb: number): string {
  return gb >= 1024 ? `${gb / 1024} TB` : `${gb} GB`
}

/** Campos que decidem se o aparelho pode ir para o site. */
export interface DadosPublicacao {
  condicao: 'seminovo' | 'lacrado'
  preco_centavos: number | null
  versao: Versao | null
  chip: Chip | null
  imei_consultado: boolean
  imei_consultado_em: string | null
  estado: Estado | null
  detalhe_estado: string | null
  bateria_saude: number | null
  face_id_ok: boolean | null
  face_id_detalhe: string | null
  foto_caixa_ok: boolean
}

/** Mesma lista, na mesma ordem e com as mesmas palavras do banco. Vazia = pode publicar. */
export function faltaParaPublicar(a: DadosPublicacao, qtdFotos: number): string[] {
  const falta: string[] = []
  const vazio = (t: string | null) => !t || t.trim() === ''
  if (a.preco_centavos === null) falta.push('preço')
  if (a.versao === null) falta.push('versão (Brasil ou importado)')
  if (a.chip === null) falta.push('chip')
  if (!a.imei_consultado || !a.imei_consultado_em) falta.push('IMEI consultado na Anatel, com a data')
  if (a.condicao === 'seminovo') {
    if (a.estado === null) falta.push('estado')
    if (vazio(a.detalhe_estado)) falta.push('detalhe do estado')
    if (a.bateria_saude === null) falta.push('saúde da bateria')
    if (a.face_id_ok === null) falta.push('Face ID')
    if (a.face_id_ok === false && vazio(a.face_id_detalhe)) falta.push('detalhe do Face ID')
  } else if (!a.foto_caixa_ok) {
    falta.push('foto da caixa lacrada')
  }
  if (qtdFotos < 3) falta.push('pelo menos 3 fotos')
  return falta
}

/** Lê o erro que o banco devolve quando falta algo para publicar. */
export function lerFaltaDoBanco(mensagem: string | null | undefined): string[] | null {
  if (!mensagem) return null
  const m = /PUBLICAR_FALTANDO:\s*(.+)$/s.exec(mensagem)
  if (!m) return null
  return (m[1] ?? '')
    .split(';')
    .map((x) => x.trim())
    .filter(Boolean)
}

/** "2.390" / "2.390,50" / "2390" / "R$ 2.390,50" → centavos. Inválido → null. */
export function lerReais(texto: string): number | null {
  const t = texto.replace(/R\$\s?/i, '').replace(/\s/g, '').trim()
  if (!t) return null
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(t)) return null
  const [inteiro = '', decimal = ''] = t.split(',')
  const reais = Number(inteiro.replace(/\./g, ''))
  const centavos = Number(decimal.padEnd(2, '0') || '0')
  const total = reais * 100 + centavos
  return Number.isFinite(total) ? total : null
}

/** 239050 → "2.390,50"; 239000 → "2.390" (para o campo de texto). */
export function centavosParaCampo(c: number | null | undefined): string {
  if (c === null || c === undefined) return ''
  const inteiro = Math.floor(c / 100).toLocaleString('pt-BR')
  const resto = c % 100
  return resto ? `${inteiro},${String(resto).padStart(2, '0')}` : inteiro
}

export function formatarCentavos(c: number): string {
  return (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: c % 100 ? 2 : 0 })
}

/** Lucro bruto no Pix: preço da vitrine menos o custo total do estoque (compra + extras), em centavos. */
export function lucroNoPix(precoCentavos: number | null, custoTotalReais: number | null): number | null {
  if (precoCentavos === null || custoTotalReais === null) return null
  return precoCentavos - Math.round(custoTotalReais * 100)
}

/** WhatsApp no formato que o banco aceita: 55 + DDD + número (com ou sem o 9). */
export function normalizarWhatsapp(texto: string): string | null {
  let d = texto.replace(/\D/g, '')
  if (!d) return null
  if (!d.startsWith('55') && (d.length === 10 || d.length === 11)) d = '55' + d
  return /^55[1-9][0-9]9?[0-9]{8}$/.test(d) ? d : null
}

/** Taxa em texto ("4,99" ou "4.99") → pontos-base (499). Vazio → null. Fora de 0–50% → undefined (inválido). */
export function lerTaxa(texto: string): number | null | undefined {
  const t = texto.replace('%', '').replace(',', '.').trim()
  if (!t) return null
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(t)) return undefined
  const bp = Math.round(Number(t) * 100)
  return bp <= 5000 ? bp : undefined
}

export function taxaParaCampo(bp: number | null | undefined): string {
  if (bp === null || bp === undefined) return ''
  return (bp / 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })
}

export function slugValido(slug: string): boolean {
  return /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(slug)
}

/** Código interno da vitrine (A01, A02…): ordena pelo número, não pelo texto. */
export function compararCodigo(a: string, b: string): number {
  const ma = /^([A-Z]+)(\d+)$/.exec(a)
  const mb = /^([A-Z]+)(\d+)$/.exec(b)
  if (ma && mb && ma[1] === mb[1]) return Number(ma[2]) - Number(mb[2])
  return a.localeCompare(b)
}

/** Converte o jsonb de peças trocadas, descartando o que não for válido. */
export function lerPecas(valor: unknown): Peca[] {
  if (!Array.isArray(valor)) return []
  return valor.filter(
    (p): p is Peca =>
      !!p &&
      typeof p === 'object' &&
      (p as Peca).peca in ROTULO_PECA &&
      (p as Peca).status in ROTULO_PECA_STATUS,
  )
}

/** Data de hoje (aaaa-mm-dd) no fuso de Imperatriz. */
export function hojeNoBrasil(agora = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Araguaina' }).format(agora)
}
