// Linha do tempo do aparelho vendido (fila aprovada pelo Pedro): da compra à nota fiscal, em ordem.
// Só junta o que já está guardado no banco; não inventa data nenhuma.

import { todayISO } from './calculations'

export interface EventoLinha {
  /** Dia no horário da loja (AAAA-MM-DD). */
  quando: string
  /** Data e hora original, para a ordem dentro do mesmo dia. */
  instante?: string
  tipo: 'compra' | 'consignacao' | 'conferencia' | 'anuncio' | 'publicado' | 'preco' | 'reserva' | 'venda' | 'nota' | 'nota_cancelada' | 'repasse' | 'devolvido'
  titulo: string
  detalhe?: string
}

export interface FontesLinha {
  aparelho: { data_compra: string | null; custo_compra: number | null; created_at?: string | null; nome?: string | null }
  consignacao?: { numero: number; dono_nome: string; entrada_em: string; repassado_em: string | null; repasse: number | null; devolvido_em: string | null } | null
  conferencia?: { criado_em: string; concluida_em: string | null } | null
  anuncio?: { codigo: string; criado_em: string; publicado_em: string | null; preco_mudou_em: string | null; preco_centavos: number | null; preco_anterior_centavos: number | null; reservado_em: string | null } | null
  venda?: { data_venda: string; preco: number; cliente_nome: string | null } | null
  notas?: { numero: string; criado_em: string; situacao: string; cancelado_em: string | null }[]
}

const reais = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 }).replace(/\u00a0/g, ' ')

export function montarLinhaDoTempo(f: FontesLinha): EventoLinha[] {
  const ev: EventoLinha[] = []
  if (f.consignacao) {
    ev.push({ quando: f.consignacao.entrada_em, tipo: 'consignacao', titulo: `Recebido em consignação (CS-${String(f.consignacao.numero).padStart(4, '0')})`, detalhe: `Dono: ${f.consignacao.dono_nome}` })
  } else if (f.aparelho.data_compra) {
    ev.push({ quando: f.aparelho.data_compra, tipo: 'compra', titulo: 'Comprado', detalhe: f.aparelho.custo_compra != null ? `por ${reais(f.aparelho.custo_compra)}` : undefined })
  }
  if (f.conferencia) {
    ev.push({ quando: f.conferencia.criado_em, tipo: 'conferencia', titulo: 'Conferência da compra aberta' })
    if (f.conferencia.concluida_em) ev.push({ quando: f.conferencia.concluida_em, tipo: 'conferencia', titulo: 'Compra conferida ✓' })
  }
  if (f.anuncio) {
    ev.push({ quando: f.anuncio.criado_em, tipo: 'anuncio', titulo: `Anúncio criado na Loja (${f.anuncio.codigo})` })
    if (f.anuncio.publicado_em) ev.push({ quando: f.anuncio.publicado_em, tipo: 'publicado', titulo: 'Publicado na Loja' })
    if (f.anuncio.preco_mudou_em && f.anuncio.preco_anterior_centavos && f.anuncio.preco_centavos) {
      ev.push({ quando: f.anuncio.preco_mudou_em, tipo: 'preco', titulo: 'Preço mudou', detalhe: `de ${reais(f.anuncio.preco_anterior_centavos / 100)} para ${reais(f.anuncio.preco_centavos / 100)}` })
    }
    if (f.anuncio.reservado_em) ev.push({ quando: f.anuncio.reservado_em, tipo: 'reserva', titulo: 'Reservado para um cliente' })
  }
  if (f.venda) {
    ev.push({ quando: f.venda.data_venda, tipo: 'venda', titulo: `Vendido por ${reais(f.venda.preco)}`, detalhe: f.venda.cliente_nome ? `para ${f.venda.cliente_nome}` : undefined })
  }
  for (const n of f.notas ?? []) {
    ev.push({ quando: n.criado_em, tipo: 'nota', titulo: `Nota fiscal ${n.numero} emitida` })
    if (n.situacao === 'cancelado' && n.cancelado_em) ev.push({ quando: n.cancelado_em, tipo: 'nota_cancelada', titulo: `Nota fiscal ${n.numero} cancelada` })
  }
  if (f.consignacao?.repassado_em) ev.push({ quando: f.consignacao.repassado_em, tipo: 'repasse', titulo: 'Repasse feito ao dono', detalhe: f.consignacao.repasse != null ? reais(f.consignacao.repasse) : undefined })
  if (f.consignacao?.devolvido_em) ev.push({ quando: f.consignacao.devolvido_em, tipo: 'devolvido', titulo: 'Devolvido ao dono' })
  // Data e hora (UTC) vira o dia da loja: um evento às 22h de Imperatriz não pode cair no dia seguinte.
  for (const e of ev) {
    if (e.quando.length > 10) {
      e.instante = e.quando
      e.quando = todayISO(new Date(e.quando))
    }
  }
  // Ordem da história: por data; no mesmo dia, na ordem em que as coisas acontecem.
  const ordem: EventoLinha['tipo'][] = ['compra', 'consignacao', 'conferencia', 'anuncio', 'publicado', 'preco', 'reserva', 'venda', 'nota', 'nota_cancelada', 'repasse', 'devolvido']
  return ev
    .map((e, i) => ({ e, i }))
    .sort((x, y) => x.e.quando.localeCompare(y.e.quando) || (x.e.instante && y.e.instante ? x.e.instante.localeCompare(y.e.instante) : 0) || ordem.indexOf(x.e.tipo) - ordem.indexOf(y.e.tipo) || x.i - y.i)
    .map((x) => x.e)
}

/** "12 dias da compra à venda" (só quando as duas datas existem). */
export function diasAteVender(f: FontesLinha): number | null {
  const inicioBruto = f.consignacao?.entrada_em ?? f.aparelho.data_compra
  const fim = f.venda?.data_venda
  const inicio = inicioBruto && inicioBruto.length > 10 ? todayISO(new Date(inicioBruto)) : inicioBruto
  if (!inicio || !fim) return null
  const d = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10))
  return Math.max(0, Math.round((d(fim) - d(inicio)) / 86_400_000))
}

export function dataCurta(quando: string): string {
  return `${quando.slice(8, 10)}/${quando.slice(5, 7)}/${quando.slice(0, 4)}`
}
