// Leitura e gravação do lote "vendas" (0060): extras da venda (checklist e desconto), foto da entrega
// no cofre privado, devolução sem apagar e fila de entregas. Só o painel usa.
import { supabase } from './supabase'
import { prepararFotoProva } from './fotosVitrine'
import { mensagemErroAmigavel } from './erros'
import type { Checklist } from './vendaExtras'

export const COFRE_ENTREGAS = 'entregas'

type Resultado<T> = PromiseLike<{ data: T | null; error: { message: string; code?: string } | null }>
interface Consulta<T> extends Resultado<T> {
  eq: (k: string, v: unknown) => Consulta<T>
  in: (k: string, v: unknown[]) => Consulta<T>
  order: (k: string, o?: { ascending?: boolean }) => Consulta<T>
  limit: (n: number) => Consulta<T>
}
const db = supabase as unknown as {
  from: (t: string) => {
    select: <T>(c: string) => Consulta<T>
    insert: (v: Record<string, unknown>) => Resultado<unknown> & { select: (c: string) => { single: <T>() => Resultado<T> } }
    update: (v: Record<string, unknown>) => { eq: (k: string, v: unknown) => Resultado<unknown> }
  }
  rpc: (f: string, a: Record<string, unknown>) => Resultado<unknown>
}

/* ---------- Extras da venda ---------- */
export interface ItemExtra {
  aparelho_id: string | null
  acessorio_id: string | null
  nome: string
  quantidade: number
  preco_tabela: number | null
  preco_vendido: number
  custo: number
}

export interface VendaExtra {
  venda_id: string
  checklist: Checklist
  itens: ItemExtra[]
  venda_casada: boolean
  criado_em: string
}

export async function salvarExtrasVenda(vendaId: string, e: { checklist: Checklist; itens: ItemExtra[]; vendaCasada: boolean }): Promise<{ error: string | null }> {
  try {
    const { error } = await db.from('venda_extras').insert({ venda_id: vendaId, checklist: e.checklist, itens: e.itens, venda_casada: e.vendaCasada })
    return { error: error ? (mensagemErroAmigavel(error) ?? 'Não consegui salvar o checklist.') : null }
  } catch {
    return { error: 'Não consegui salvar o checklist. Confira a internet.' }
  }
}

export async function lerExtrasVendas(): Promise<Map<string, VendaExtra>> {
  try {
    const { data } = await db.from('venda_extras').select<VendaExtra[]>('venda_id, checklist, itens, venda_casada, criado_em').limit(5000)
    return new Map((Array.isArray(data) ? data : []).map((x) => [x.venda_id, { ...x, itens: Array.isArray(x.itens) ? x.itens : [], checklist: x.checklist ?? {} }]))
  } catch {
    return new Map()
  }
}

/* ---------- Foto da entrega ---------- */
export interface FotoEntrega {
  id: string
  venda_id: string
  caminho: string
  autorizou_postar: boolean
  tirada_em: string
}

export async function lerFotosEntrega(): Promise<{ fotos: FotoEntrega[]; urls: Record<string, string> }> {
  const urls: Record<string, string> = {}
  try {
    const { data } = await db.from('venda_fotos_entrega').select<FotoEntrega[]>('id, venda_id, caminho, autorizou_postar, tirada_em').order('tirada_em').limit(2000)
    const fotos = Array.isArray(data) ? data : []
    if (fotos.length) {
      try {
        const { data: assinadas } = await supabase.storage.from(COFRE_ENTREGAS).createSignedUrls(
          fotos.map((f) => f.caminho),
          3600,
        )
        for (const a of Array.isArray(assinadas) ? assinadas : []) if (a.path && a.signedUrl) urls[a.path] = a.signedUrl
      } catch {
        /* sem internet: mostra sem a miniatura */
      }
    }
    return { fotos, urls }
  } catch {
    return { fotos: [], urls }
  }
}

export async function enviarFotoEntrega(lojaId: string, vendaId: string, arquivo: File, autorizou: boolean): Promise<{ error: string | null }> {
  try {
    const foto = await prepararFotoProva(arquivo)
    const caminho = `${lojaId}/${vendaId}/entrega-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${foto.extensao}`
    const up = await supabase.storage.from(COFRE_ENTREGAS).upload(caminho, foto.blob, { contentType: foto.tipo, upsert: false, cacheControl: '3600' })
    if (up.error) return { error: 'Não consegui enviar a foto. Confira a internet e tente de novo.' }
    const { error } = await db.from('venda_fotos_entrega').insert({ venda_id: vendaId, caminho, autorizou_postar: autorizou })
    if (error) return { error: 'A foto subiu, mas não consegui registrar na venda. Tente de novo.' }
    return { error: null }
  } catch {
    return { error: 'Não consegui preparar a foto. Tente outra.' }
  }
}

export async function mudarAutorizacaoFoto(fotoId: string, autorizou: boolean): Promise<{ error: string | null }> {
  const { error } = await db.from('venda_fotos_entrega').update({ autorizou_postar: autorizou }).eq('id', fotoId)
  return { error: error ? (mensagemErroAmigavel(error) ?? 'Não consegui salvar.') : null }
}

/* ---------- Devolução sem apagar ---------- */
export async function devolverVenda(vendaId: string, e: { motivo: string; valor: number; destino: 'estoque' | 'separado' }): Promise<{ error: string | null }> {
  const { error } = await db.rpc('phoneitz_devolver_venda', { p_venda_id: vendaId, p_motivo: e.motivo, p_valor: Math.round(e.valor * 100) / 100, p_destino: e.destino })
  return { error: error ? (mensagemErroAmigavel(error) ?? 'Não consegui registrar a devolução.') : null }
}

/* ---------- Fila de entregas ---------- */
export interface Entrega {
  id: string
  aparelho_id: string | null
  descricao: string
  cliente_nome: string
  cliente_contato: string | null
  quando: string
  local: string
  observacao: string | null
  lembrete_min: number
  status: 'agendada' | 'feita' | 'cancelada'
  venda_id: string | null
  criado_em: string
}

export const LEMBRETES_ENTREGA = [
  { min: 15, rotulo: '15 min antes' },
  { min: 30, rotulo: '30 min antes' },
  { min: 60, rotulo: '1 hora antes' },
  { min: 120, rotulo: '2 horas antes' },
  { min: 1440, rotulo: '1 dia antes' },
] as const

export async function lerEntregas(): Promise<{ lista: Entrega[]; erro: string | null }> {
  try {
    const { data, error } = await db.from('entregas_agendadas').select<Entrega[]>('*').order('quando', { ascending: true }).limit(500)
    if (error) return { lista: [], erro: mensagemErroAmigavel(error) ?? 'Não consegui carregar as entregas.' }
    return { lista: Array.isArray(data) ? data : [], erro: null }
  } catch {
    return { lista: [], erro: 'Não consegui carregar as entregas.' }
  }
}

export async function agendarEntrega(e: Omit<Entrega, 'id' | 'status' | 'venda_id' | 'criado_em'>): Promise<{ error: string | null }> {
  const { error } = await db.from('entregas_agendadas').insert({ ...e })
  return { error: error ? (mensagemErroAmigavel(error) ?? 'Não consegui agendar.') : null }
}

export async function mudarEntrega(id: string, m: Partial<Pick<Entrega, 'status' | 'quando' | 'local' | 'lembrete_min' | 'observacao' | 'venda_id'>>): Promise<{ error: string | null }> {
  const { error } = await db.from('entregas_agendadas').update(m).eq('id', id)
  return { error: error ? (mensagemErroAmigavel(error) ?? 'Não consegui salvar.') : null }
}

/** "AAAA-MM-DD" + "HH:MM" no horário de Imperatriz (-03:00) → ISO. */
export function quandoISO(dia: string, hora: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || !/^\d{2}:\d{2}$/.test(hora)) return null
  const t = Date.parse(`${dia}T${hora}:00-03:00`)
  return Number.isNaN(t) ? null : new Date(t).toISOString()
}

export function textoQuando(iso: string, agora = Date.now()): { data: string; hora: string; relativo: string; atrasada: boolean; hoje: boolean } {
  const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Fortaleza', ...o }).format(new Date(iso))
  const dia = (t: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Fortaleza' }).format(new Date(t))
  const ms = Date.parse(iso) - agora
  const hoje = dia(Date.parse(iso)) === dia(agora)
  const amanha = dia(Date.parse(iso)) === dia(agora + 86_400_000)
  const h = Math.floor(Math.abs(ms) / 3_600_000)
  const min = Math.max(1, Math.round((Math.abs(ms) % 3_600_000) / 60_000))
  const relativo = ms < 0 ? (h >= 1 ? `atrasada ${h} h` : `atrasada ${min} min`) : hoje ? (h >= 1 ? `em ${h} h ${min} min` : `em ${min} min`) : amanha ? 'amanhã' : `em ${Math.ceil(ms / 86_400_000)} dias`
  return { data: f({ weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', ''), hora: f({ hour: '2-digit', minute: '2-digit' }), relativo, atrasada: ms < 0, hoje }
}

export function mensagemEntrega(e: Pick<Entrega, 'cliente_nome' | 'descricao' | 'quando' | 'local'>): string {
  const { hora } = textoQuando(e.quando)
  const dia = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Fortaleza', day: '2-digit', month: '2-digit' }).format(new Date(e.quando))
  const primeiro = e.cliente_nome.trim().split(/\s+/)[0]
  return `Oi, ${primeiro}! Confirmando a entrega do seu ${e.descricao} no dia ${dia} às ${hora}, em ${e.local}. Qualquer coisa me avisa por aqui.`
}
