// Cópia de segurança da vitrine em planilha (CSV com ponto e vírgula: abre direto no Excel e no Google Planilhas).
// Todos os aparelhos da vitrine, inclusive vendidos e na lixeira, com o que só o Pedro vê (custo, IMEI, lucro).

import { supabase } from './supabase'
import { mensagemErroAmigavel } from './erros'
import { custoTotalAparelho } from './calculations'
import { compararCodigo, rotuloCapacidade } from './vitrine'
import { urlFoto, type VitrineAparelho, type VitrineFoto } from './vitrineApi'
import { ROTULO_ACOMPANHA, ROTULO_CHIP, ROTULO_ESTADO, ROTULO_PECA, ROTULO_PECA_STATUS, ROTULO_VERSAO } from '../loja/lib/aparelho'
import type { Acompanha, PecaNome, PecaStatus } from '../loja/lib/tipos'

const ROTULO_SITUACAO: Record<VitrineAparelho['status'], string> = {
  rascunho: 'Rascunho',
  disponivel: 'Disponível',
  reservado: 'Reservado',
  vendido: 'Vendido',
}

/** Centavos → "2390,00" (número que a planilha soma). */
function reais(c: number | null | undefined): string {
  return c == null ? '' : (c / 100).toFixed(2).replace('.', ',')
}

function simNao(v: boolean | null | undefined): string {
  return v == null ? '' : v ? 'Sim' : 'Não'
}

function data(momento: string | null | undefined): string {
  if (!momento) return ''
  const d = /^\d{4}-\d{2}-\d{2}$/.test(momento) ? new Date(`${momento}T12:00:00`) : new Date(momento)
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Fortaleza' }).format(d)
}

export function celula(v: string | number | null | undefined): string {
  if (v === null || v === undefined) return ''
  let t = String(v)
  // Evita que a planilha interprete o texto como fórmula.
  if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`
  return /[";\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
}

const COLUNAS = [
  'Código',
  'Aparelho',
  'Situação',
  'Condição',
  'Estado',
  'Detalhe do estado',
  'Saúde da bateria (%)',
  'Ciclos da bateria',
  'Peças trocadas',
  'Face ID funciona',
  'Versão',
  'Chip',
  'IMEI consultado na Anatel em',
  'Acompanha',
  'Preço no site (R$)',
  'Custo com frete (R$)',
  'Vendido por (R$)',
  'Lucro bruto (R$)',
  'IMEI',
  'Comprado em',
  'Observação do estoque',
  'Publicado em',
  'Vendido em',
  'Na lixeira desde',
  'Fotos',
  'Página na loja',
]

export interface LinhaCopia {
  aparelho: VitrineAparelho
  nomeModelo: string
  fotos: VitrineFoto[]
  custoCentavos: number | null
  vendidoCentavos: number | null
  imei: string | null
  compradoEm: string | null
  observacao: string | null
}

export function montarPlanilha(linhas: LinhaCopia[], origem: string): string {
  const corpo = [...linhas]
    .sort((x, y) => compararCodigo(x.aparelho.codigo, y.aparelho.codigo))
    .map((l) => {
      const a = l.aparelho
      const venda = a.status === 'vendido' ? l.vendidoCentavos : a.preco_centavos
      const lucro = venda != null && l.custoCentavos != null ? venda - l.custoCentavos : null
      const pecas = Array.isArray(a.pecas) ? (a.pecas as { peca: PecaNome; status: PecaStatus }[]) : []
      return [
        a.codigo,
        `${l.nomeModelo} ${rotuloCapacidade(a.capacidade_gb)} ${a.cor}`,
        a.excluido_em ? `Na lixeira (era ${ROTULO_SITUACAO[a.status].toLowerCase()})` : ROTULO_SITUACAO[a.status],
        a.condicao === 'lacrado' ? 'Lacrado' : 'Seminovo',
        a.estado ? ROTULO_ESTADO[a.estado] : '',
        a.detalhe_estado,
        a.bateria_saude,
        a.bateria_ciclos,
        pecas.map((p) => `${ROTULO_PECA[p.peca] ?? p.peca} (${ROTULO_PECA_STATUS[p.status] ?? p.status})`).join(', '),
        simNao(a.face_id_ok),
        a.versao ? ROTULO_VERSAO[a.versao] : '',
        a.chip ? ROTULO_CHIP[a.chip] : '',
        data(a.imei_consultado_em),
        (a.acompanha ?? []).map((x) => ROTULO_ACOMPANHA[x as Acompanha] ?? x).join(', '),
        reais(a.preco_centavos),
        reais(l.custoCentavos),
        reais(l.vendidoCentavos),
        lucro != null ? reais(lucro) : '',
        l.imei,
        data(l.compradoEm),
        l.observacao,
        data(a.publicado_em),
        data(a.vendido_em),
        data(a.excluido_em),
        l.fotos.map((f) => urlFoto(f.caminho_grande)).join(' '),
        `${origem}/loja/aparelho/${a.slug}`,
      ]
    })
  return '\uFEFF' + [COLUNAS, ...corpo].map((l) => l.map(celula).join(';')).join('\r\n') + '\r\n'
}

/** Busca tudo (inclusive lixeira e vendidos) e devolve o texto da planilha. */
export async function gerarCopiaVitrine(lojaId: string, nomeModelo: (slug: string) => string, origem: string): Promise<{ texto: string | null; erro: string | null }> {
  const [ap, fotos] = await Promise.all([
    supabase.from('vitrine_aparelhos').select('*').eq('loja_id', lojaId),
    supabase.from('vitrine_fotos').select('*').eq('loja_id', lojaId).order('ordem'),
  ])
  if (ap.error || fotos.error) return { texto: null, erro: mensagemErroAmigavel(ap.error ?? fotos.error) }
  const aparelhos = ap.data ?? []
  const ids = aparelhos.map((a) => a.aparelho_id)
  const estoque = new Map<string, { imei: string | null; custo: number; data_compra: string | null; observacoes: string | null; vendido: number | null }>()
  if (ids.length) {
    const [est, itens] = await Promise.all([
      supabase.from('aparelhos').select('id, imei, custo_compra, custos_extras, data_compra, observacoes').in('id', ids),
      supabase.from('venda_itens').select('aparelho_id, preco_unitario, venda:vendas(status)').in('aparelho_id', ids),
    ])
    const vendidoPor = new Map<string, number>()
    for (const i of (itens.data ?? []) as { aparelho_id: string | null; preco_unitario: number; venda: { status: string } | { status: string }[] | null }[]) {
      const venda = Array.isArray(i.venda) ? i.venda[0] : i.venda
      if (i.aparelho_id && venda?.status === 'concluida') vendidoPor.set(i.aparelho_id, Math.round(Number(i.preco_unitario) * 100))
    }
    for (const e of est.data ?? []) {
      estoque.set(e.id, {
        imei: e.imei,
        custo: Math.round(custoTotalAparelho(e as never).toNumber() * 100),
        data_compra: e.data_compra,
        observacoes: e.observacoes,
        vendido: vendidoPor.get(e.id) ?? null,
      })
    }
  }
  const porAparelho = new Map<string, VitrineFoto[]>()
  for (const f of fotos.data ?? []) porAparelho.set(f.vitrine_aparelho_id, [...(porAparelho.get(f.vitrine_aparelho_id) ?? []), f])
  const linhas: LinhaCopia[] = aparelhos.map((a) => {
    const e = estoque.get(a.aparelho_id)
    return {
      aparelho: a,
      nomeModelo: nomeModelo(a.modelo_slug),
      fotos: porAparelho.get(a.id) ?? [],
      custoCentavos: e ? e.custo : null,
      vendidoCentavos: e?.vendido ?? null,
      imei: e?.imei ?? null,
      compradoEm: e?.data_compra ?? null,
      observacao: e?.observacoes ?? null,
    }
  })
  return { texto: montarPlanilha(linhas, origem), erro: null }
}
