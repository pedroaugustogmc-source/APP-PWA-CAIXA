// De onde vem a venda (pedido do Pedro, 24/12/2026: "automático, só eu vejo, sem nada manual").
// Cada venda ganha um canal sozinha, pelo que o site e o painel já guardam:
// 1. Lista de espera: o telefone da venda é de alguém que pediu aviso na Loja antes de comprar.
// 2. Site: alguém tocou no WhatsApp na página daquele aparelho até 14 dias antes da venda.
//    O canal é a origem desse toque: bio do Instagram, story, status do WhatsApp, direto ou outro site.
// 3. Cliente que voltou: já tinha comprado antes (mesmo cadastro, telefone ou nome completo).
// 4. Site (prova fraca): toque no botão geral do site no dia da venda ou na véspera; cada toque vale uma venda.
// 5. Sem rastro: veio por fora do site (indicação, Marketplace, conversa direta).
// O site não guarda nada sobre a pessoa: o toque é anônimo, por isso a ligação é pelo aparelho e pela data.

export type OrigemSite = 'bio' | 'story' | 'whatsapp' | 'direto' | 'outro'
export type CanalVenda = 'lista_espera' | `site_${OrigemSite}` | 'cliente_voltou' | 'sem_rastro'

export const CANAIS: { canal: CanalVenda; titulo: string; detalhe: string }[] = [
  { canal: 'site_bio', titulo: 'Instagram (link da bio)', detalhe: 'Tocou no WhatsApp no site, vindo da bio' },
  { canal: 'site_story', titulo: 'Instagram (story)', detalhe: 'Tocou no WhatsApp no site, vindo de um story' },
  { canal: 'site_whatsapp', titulo: 'Status do WhatsApp', detalhe: 'Tocou no WhatsApp no site, vindo do status' },
  { canal: 'site_outro', titulo: 'Google e outros sites', detalhe: 'Chegou ao site por outro site' },
  { canal: 'site_direto', titulo: 'Site direto', detalhe: 'Abriu o site pelo endereço ou por link salvo' },
  { canal: 'lista_espera', titulo: 'Lista de espera', detalhe: 'Pediu aviso na Loja antes de comprar' },
  { canal: 'cliente_voltou', titulo: 'Cliente que voltou', detalhe: 'Já tinha comprado antes' },
  { canal: 'sem_rastro', titulo: 'Fora do site', detalhe: 'Indicação, Marketplace ou conversa direta' },
]

export interface VendaParaOrigem {
  id: string
  data_venda: string
  status?: string | null
  cliente_id?: string | null
  cliente_nome?: string | null
  cliente_contato?: string | null
  /** Aparelhos da venda (ids do Estoque). */
  aparelhos: string[]
  /** Lucro da venda em reais. */
  lucro: number
  total: number
}

export interface EventoSite {
  tipo: 'visita' | 'whatsapp'
  origem: OrigemSite
  vitrine_aparelho_id: string | null
  criado_em: string
}

export interface PedidoAviso {
  whatsapp: string
  criado_em: string
}

export interface VendaComOrigem {
  venda: VendaParaOrigem
  canal: CanalVenda
  motivo: string
}

export interface ResumoCanal {
  canal: CanalVenda
  titulo: string
  detalhe: string
  vendas: number
  lucro: number
  total: number
}

const DIAS_TOQUE_APARELHO = 14
const DIAS_LISTA_ESPERA = 90

/** Data (AAAA-MM-DD) de um horário, no fuso da loja (Imperatriz, -03:00). */
export function diaNaLoja(iso: string): string {
  const t = Date.parse(iso)
  if (Number.isNaN(t)) return iso.slice(0, 10)
  return new Date(t - 3 * 3_600_000).toISOString().slice(0, 10)
}

function diasEntre(de: string, ate: string): number {
  const a = Date.UTC(+de.slice(0, 4), +de.slice(5, 7) - 1, +de.slice(8, 10))
  const b = Date.UTC(+ate.slice(0, 4), +ate.slice(5, 7) - 1, +ate.slice(8, 10))
  return Math.round((b - a) / 86_400_000)
}

/** Os 8 últimos dígitos do telefone (ignora 55, DDD e o 9 na frente). */
export function chaveTelefone(t: string | null | undefined): string | null {
  const d = (t ?? '').replace(/\D/g, '')
  return d.length >= 8 ? d.slice(-8) : null
}

function chaveNome(n: string | null | undefined): string | null {
  const s = (n ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return s.split(' ').length >= 2 ? s : null
}

const ROTULO_ORIGEM: Record<OrigemSite, string> = {
  bio: 'vindo da bio',
  story: 'vindo de um story',
  whatsapp: 'vindo do status do WhatsApp',
  direto: 'direto no site',
  outro: 'vindo de outro site',
}

const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

export function origemDasVendas(e: {
  vendas: VendaParaOrigem[]
  /** aparelho do Estoque → anúncio da Loja */
  anuncioDoAparelho: Map<string, string>
  eventos: EventoSite[]
  pedidosAviso: PedidoAviso[]
}): VendaComOrigem[] {
  const validas = e.vendas.filter((v) => v.status !== 'cancelada')
  const ordenadas = [...validas].sort((a, b) => a.data_venda.localeCompare(b.data_venda) || a.id.localeCompare(b.id))
  const toques = e.eventos.filter((x) => x.tipo === 'whatsapp').map((x) => ({ ...x, dia: diaNaLoja(x.criado_em) }))
  const avisos = e.pedidosAviso.map((p) => ({ tel: chaveTelefone(p.whatsapp), dia: diaNaLoja(p.criado_em) }))
  const visto = { clientes: new Set<string>(), telefones: new Set<string>(), nomes: new Set<string>() }
  const usados = new Set<(typeof toques)[number]>()
  const saida = new Map<string, VendaComOrigem>()

  for (const v of ordenadas) {
    const tel = chaveTelefone(v.cliente_contato)
    const nome = chaveNome(v.cliente_nome)
    let canal: CanalVenda = 'sem_rastro'
    let motivo = 'Nenhum toque no site nem pedido de aviso ligado a esta venda.'

    const aviso = tel ? avisos.find((a) => a.tel === tel && a.dia <= v.data_venda && diasEntre(a.dia, v.data_venda) <= DIAS_LISTA_ESPERA) : undefined
    if (aviso) {
      canal = 'lista_espera'
      motivo = `Pediu aviso na Loja em ${ddmm(aviso.dia)}, com o mesmo telefone.`
    } else {
      const anuncios = new Set(v.aparelhos.map((id) => e.anuncioDoAparelho.get(id)).filter((x): x is string => !!x))
      const doAparelho = toques
        .filter((t) => t.vitrine_aparelho_id && anuncios.has(t.vitrine_aparelho_id) && t.dia <= v.data_venda && diasEntre(t.dia, v.data_venda) <= DIAS_TOQUE_APARELHO)
        .sort((a, b) => b.criado_em.localeCompare(a.criado_em))[0]
      const voltou = (v.cliente_id && visto.clientes.has(v.cliente_id)) || (tel && visto.telefones.has(tel)) || (nome && visto.nomes.has(nome))
      // Toque no botão geral (sem aparelho) é prova fraca: só depois do cliente que voltou, e cada toque vale para uma venda.
      const geral =
        doAparelho || voltou
          ? undefined
          : toques
              .filter((t) => !t.vitrine_aparelho_id && !usados.has(t) && t.dia <= v.data_venda && diasEntre(t.dia, v.data_venda) <= 1)
              .sort((a, b) => b.criado_em.localeCompare(a.criado_em))[0]
      if (doAparelho) {
        canal = `site_${doAparelho.origem}`
        motivo = `Tocaram no WhatsApp na página deste aparelho em ${ddmm(doAparelho.dia)}, ${ROTULO_ORIGEM[doAparelho.origem]}.`
      } else if (voltou) {
        canal = 'cliente_voltou'
        motivo = 'Já tinha comprado antes com o mesmo cadastro, telefone ou nome.'
      } else if (geral) {
        usados.add(geral)
        canal = `site_${geral.origem}`
        motivo = `Tocaram no WhatsApp do site em ${ddmm(geral.dia)}, ${ROTULO_ORIGEM[geral.origem]}.`
      }
    }
    saida.set(v.id, { venda: v, canal, motivo })
    if (v.cliente_id) visto.clientes.add(v.cliente_id)
    if (tel) visto.telefones.add(tel)
    if (nome) visto.nomes.add(nome)
  }
  // Volta na ordem original (mais recente primeiro, como na tela de Vendas).
  return validas.map((v) => saida.get(v.id)!)
}

export function resumoPorCanal(lista: VendaComOrigem[]): ResumoCanal[] {
  const cent = (x: number) => Math.round(x * 100) / 100
  return CANAIS.map((c) => {
    const doCanal = lista.filter((x) => x.canal === c.canal)
    return {
      ...c,
      vendas: doCanal.length,
      lucro: cent(doCanal.reduce((s, x) => s + x.venda.lucro, 0)),
      total: cent(doCanal.reduce((s, x) => s + x.venda.total, 0)),
    }
  })
    .filter((r) => r.vendas > 0)
    .sort((a, b) => b.lucro - a.lucro || b.vendas - a.vendas)
}

/** Funil do site por origem: visitas → toques no WhatsApp → vendas ligadas ao site. */
export function funilDoSite(eventos: EventoSite[], lista: VendaComOrigem[]): { origem: OrigemSite; visitas: number; toques: number; vendas: number }[] {
  const origens: OrigemSite[] = ['bio', 'story', 'whatsapp', 'outro', 'direto']
  return origens
    .map((o) => ({
      origem: o,
      visitas: eventos.filter((x) => x.tipo === 'visita' && x.origem === o).length,
      toques: eventos.filter((x) => x.tipo === 'whatsapp' && x.origem === o).length,
      vendas: lista.filter((x) => x.canal === `site_${o}`).length,
    }))
    .filter((f) => f.visitas + f.toques + f.vendas > 0)
}
