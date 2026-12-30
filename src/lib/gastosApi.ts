import { supabase } from './supabase'
import { mensagemErroAmigavel } from './erros'
import { prepararFotoProva } from './fotosVitrine'
import { CATEGORIAS_GASTO, chaveMes, mesDe, type CategoriaGasto, type FormaPagamento } from './gastos'
import type { ContaPagar } from '../types/domain'
import { lerEntradaFinanceira } from './previsaoDados'
import type { EntradaFinanceiro } from './resumoFinanceiro'
import type { LinhaPlanejada } from './gastosPlano'

// Leitura e gravação dos Gastos (0061). Tudo com a sessão do dono: o banco confere que só ele vê e grava
// (contas_pagar e orçamentos são só do dono; o comprovante fica no cofre privado 'gastos').

export const COFRE_GASTOS = 'gastos'

export interface DadosGastos {
  contas: ContaPagar[]
  orcamentos: Partial<Record<CategoriaGasto, number>>
  /** Vendas concluídas por mês ('AAAA-MM' → quantidade), para o custo por venda. */
  vendasPorMes: Record<string, number>
  /** Os mesmos dados do Resumo (vendas, contas, retiradas, ajustes), para o "mês saudável". */
  entrada: EntradaFinanceiro
  /** Lucro mínimo por aparelho dos Ajustes da Loja, em reais (base quando ainda não há venda). */
  lucroMinimo: number | null
}

export async function lerGastos(): Promise<{ dados: DadosGastos | null; error: string | null }> {
  try {
    const [{ entrada }, orc, priv] = await Promise.all([
      lerEntradaFinanceira(),
      supabase.from('orcamentos_gastos').select('categoria, valor'),
      supabase.from('vitrine_lojas_privado').select('lucro_minimo_centavos').maybeSingle(),
    ])
    const orcamentos: Partial<Record<CategoriaGasto, number>> = {}
    for (const o of (orc.data ?? []) as { categoria: string; valor: number | string }[]) {
      if ((CATEGORIAS_GASTO as readonly string[]).includes(o.categoria)) orcamentos[o.categoria as CategoriaGasto] = Number(o.valor)
    }
    const vendasPorMes: Record<string, number> = {}
    for (const v of entrada.vendas) {
      const k = chaveMes(mesDe(v.data_venda))
      vendasPorMes[k] = (vendasPorMes[k] ?? 0) + 1
    }
    const minimo = (priv.data as { lucro_minimo_centavos?: number | null } | null)?.lucro_minimo_centavos
    return { dados: { contas: entrada.contasPagar, orcamentos, vendasPorMes, entrada, lucroMinimo: minimo != null ? minimo / 100 : null }, error: null }
  } catch {
    return { dados: null, error: 'Não consegui ler os gastos. Confira a internet e tente de novo.' }
  }
}

export interface NovoGasto {
  valor: number
  categoria: CategoriaGasto
  descricao: string
  forma: FormaPagamento | null
  /** Dia em que foi pago (AAAA-MM-DD). */
  data: string
  /** Fixo: repete todo mês (a conta do mês seguinte aparece em A pagar). */
  recorrente: boolean
  observacoes: string | null
  /** Para quem foi o dinheiro (0062). */
  pagoA?: string | null
  /** Garantia: a venda que deu o problema (0062). */
  vendaId?: string | null
}

const reais = (v: number) => Math.round(v * 100) / 100

/** Lança o gasto (conta já paga). O comprovante, quando vem, sobe depois que o gasto está gravado. */
export async function lancarGasto(g: NovoGasto, comprovante?: { lojaId: string; arquivo: File } | null): Promise<{ id: string | null; error: string | null; aviso: string | null }> {
  const { data, error } = await supabase
    .from('contas_pagar')
    .insert({
      descricao: g.descricao.trim(),
      categoria: g.categoria,
      valor: reais(g.valor),
      data_vencimento: g.data,
      data_pagamento: g.data,
      status: 'quitada',
      recorrente: g.recorrente,
      forma_pagamento: g.forma,
      observacoes: g.observacoes?.trim() || null,
      fornecedor_id: null,
    })
    .select('id')
    .single()
  if (error || !data) return { id: null, error: mensagemErroAmigavel(error) ?? 'Não consegui lançar o gasto. Tente de novo.', aviso: null }
  const id = (data as { id: string }).id
  if (comprovante) {
    const r = await anexarComprovante(id, comprovante.lojaId, comprovante.arquivo)
    if (r.error) return { id, error: null, aviso: 'O gasto foi lançado, mas a foto do comprovante não subiu. Toque em "Anexar comprovante" no gasto para tentar de novo.' }
  }
  return { id, error: null, aviso: null }
}

export async function editarGasto(id: string, g: Omit<NovoGasto, 'recorrente'>): Promise<{ error: string | null }> {
  const { error } = await supabase
    .from('contas_pagar')
    .update({ descricao: g.descricao.trim(), categoria: g.categoria, valor: reais(g.valor), data_pagamento: g.data, forma_pagamento: g.forma, observacoes: g.observacoes?.trim() || null, pago_a: g.pagoA?.trim() || null, venda_id: g.categoria === 'Garantia' ? (g.vendaId ?? null) : null })
    .eq('id', id)
    .eq('status', 'quitada')
  return { error: error ? (mensagemErroAmigavel(error) ?? 'Não consegui salvar.') : null }
}

/** Tira dos gastos sem apagar: a conta fica cancelada (aparece em A pagar › Mostrar canceladas). */
export async function cancelarGasto(id: string): Promise<{ error: string | null }> {
  const { error } = await supabase.from('contas_pagar').update({ status: 'cancelada', data_pagamento: null }).eq('id', id)
  return { error: error ? (mensagemErroAmigavel(error) ?? 'Não consegui cancelar.') : null }
}

export async function anexarComprovante(contaId: string, lojaId: string, arquivo: File): Promise<{ error: string | null }> {
  try {
    const foto = await prepararFotoProva(arquivo)
    const caminho = `${lojaId}/${crypto.randomUUID()}.${foto.extensao}`
    const up = await supabase.storage.from(COFRE_GASTOS).upload(caminho, foto.blob, { contentType: foto.tipo, upsert: false, cacheControl: '3600' })
    if (up.error) return { error: 'Não consegui enviar a foto. Confira a internet e tente de novo.' }
    const { error } = await supabase.from('contas_pagar').update({ comprovante_path: caminho }).eq('id', contaId)
    if (error) return { error: 'A foto subiu, mas não consegui ligar ao gasto. Tente de novo.' }
    return { error: null }
  } catch (e) {
    return { error: e instanceof Error && /grande|HEIC/i.test(e.message) ? e.message : 'Não consegui preparar a foto. Tente outra.' }
  }
}

/** Link temporário (5 minutos) para ver o comprovante. */
export async function linkComprovante(caminho: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from(COFRE_GASTOS).createSignedUrl(caminho, 300)
  return error ? null : (data?.signedUrl ?? null)
}

/** Orçamento do mês de uma categoria; valor vazio tira o orçamento. */
export async function salvarOrcamento(lojaId: string, categoria: CategoriaGasto, valor: number | null): Promise<{ error: string | null }> {
  if (valor === null || valor <= 0) {
    const { error } = await supabase.from('orcamentos_gastos').delete().eq('loja_id', lojaId).eq('categoria', categoria)
    return { error: error ? (mensagemErroAmigavel(error) ?? 'Não consegui tirar o orçamento.') : null }
  }
  const { error } = await supabase.from('orcamentos_gastos').upsert({ loja_id: lojaId, categoria, valor: reais(valor) }, { onConflict: 'loja_id,categoria' })
  return { error: error ? (mensagemErroAmigavel(error) ?? 'Não consegui salvar o orçamento.') : null }
}

export interface AparelhoParaConserto {
  id: string
  nome: string
  identificador: string | null
  modelo: string
  capacidade_gb: number | null
  cor: string | null
  status: string
}

export async function lerAparelhosParaConserto(): Promise<AparelhoParaConserto[]> {
  const { data } = await supabase.from('aparelhos').select('id, nome, identificador, modelo, capacidade_gb, cor, status').in('status', ['em_estoque', 'reservado', 'devolvido']).order('data_compra', { ascending: false })
  return (data ?? []) as AparelhoParaConserto[]
}

/** Conserto de aparelho do estoque: soma no custo dele (não é gasto da loja). Devolve o custo extra total. */
export async function somarConsertoNoAparelho(aparelhoId: string, descricao: string, valor: number): Promise<{ total: number | null; error: string | null }> {
  const { data, error } = await supabase.rpc('phoneitz_somar_custo_aparelho', { p_aparelho_id: aparelhoId, p_descricao: descricao.trim(), p_valor: reais(valor) })
  if (error) return { total: null, error: mensagemErroAmigavel(error) ?? 'Não consegui somar no aparelho.' }
  return { total: Number(data), error: null }
}

/* ---------- Segunda leva (0062) ---------- */

/**
 * Grava o gasto já planejado (único, parcelas ou fixo). As parcelas vão juntas, num pedido só:
 * ou entram todas, ou nenhuma. O comprovante fica na primeira conta (a parcela de hoje).
 */
export async function lancarGastoPlanejado(linhas: LinhaPlanejada[], comprovante?: { lojaId: string; arquivo: File } | null): Promise<{ ids: string[]; error: string | null; aviso: string | null }> {
  if (linhas.length === 0) return { ids: [], error: 'Nada para lançar.', aviso: null }
  const grupo = linhas.length > 1 ? crypto.randomUUID() : null
  const { data, error } = await supabase
    .from('contas_pagar')
    .insert(linhas.map((l) => ({ ...l, valor: reais(l.valor), parcela_grupo: grupo, fornecedor_id: null })))
    .select('id, data_vencimento')
  if (error || !data) return { ids: [], error: mensagemErroAmigavel(error) ?? 'Não consegui lançar o gasto. Tente de novo.', aviso: null }
  const ordem = (data as { id: string; data_vencimento: string }[]).sort((a, b) => a.data_vencimento.localeCompare(b.data_vencimento))
  const ids = ordem.map((d) => d.id)
  if (comprovante && ids[0]) {
    const r = await anexarComprovante(ids[0], comprovante.lojaId, comprovante.arquivo)
    if (r.error) return { ids, error: null, aviso: 'O gasto foi lançado, mas a foto do comprovante não subiu. Toque em "Anexar comprovante" no gasto para tentar de novo.' }
  }
  return { ids, error: null, aviso: null }
}

/** Paga agora uma cobrança que estava para vir (a conta vira gasto do dia). */
export async function pagarCobranca(id: string, data: string): Promise<{ error: string | null }> {
  const { error } = await supabase.from('contas_pagar').update({ status: 'quitada', data_pagamento: data }).eq('id', id).eq('status', 'pendente')
  return { error: error ? (mensagemErroAmigavel(error) ?? 'Não consegui marcar como paga.') : null }
}

/** Parcelado: cancela as parcelas que ainda não foram pagas (as pagas continuam nos gastos). */
export async function cancelarParcelasRestantes(grupo: string): Promise<{ error: string | null }> {
  const { error } = await supabase.from('contas_pagar').update({ status: 'cancelada' }).eq('parcela_grupo', grupo).eq('status', 'pendente')
  return { error: error ? (mensagemErroAmigavel(error) ?? 'Não consegui cancelar as parcelas.') : null }
}

/** Revisão dos fixos: "ainda uso" vale por mais 3 meses. */
export async function marcarFixoRevisado(serieId: string, hoje: string): Promise<{ error: string | null }> {
  const { error } = await supabase.from('contas_pagar').update({ revisado_em: hoje }).eq('serie_id', serieId).neq('status', 'cancelada')
  return { error: error ? (mensagemErroAmigavel(error) ?? 'Não consegui salvar.') : null }
}

/** Revisão dos fixos: "não uso mais". Para de repetir e cancela a do mês que ainda não foi paga. Nada é apagado. */
export async function pararFixo(serieId: string): Promise<{ error: string | null }> {
  const a = await supabase.from('contas_pagar').update({ status: 'cancelada' }).eq('serie_id', serieId).eq('status', 'pendente')
  if (a.error) return { error: mensagemErroAmigavel(a.error) ?? 'Não consegui parar o fixo.' }
  const b = await supabase.from('contas_pagar').update({ recorrente: false }).eq('serie_id', serieId)
  return { error: b.error ? (mensagemErroAmigavel(b.error) ?? 'Não consegui parar o fixo.') : null }
}

/** Vários orçamentos de uma vez (orçamento sugerido). */
export async function salvarOrcamentos(lojaId: string, valores: Partial<Record<CategoriaGasto, number>>): Promise<{ error: string | null }> {
  const linhas = Object.entries(valores).filter(([, v]) => (v ?? 0) > 0).map(([categoria, valor]) => ({ loja_id: lojaId, categoria, valor: reais(valor!) }))
  if (linhas.length === 0) return { error: null }
  const { error } = await supabase.from('orcamentos_gastos').upsert(linhas, { onConflict: 'loja_id,categoria' })
  return { error: error ? (mensagemErroAmigavel(error) ?? 'Não consegui salvar os orçamentos.') : null }
}

/** Cartão de crédito da loja: dia que a fatura fecha e dia que vence (vazio tira). */
export async function salvarCartaoLoja(lojaId: string, fecha: number | null, vence: number | null): Promise<{ error: string | null }> {
  const { error } = await supabase.from('configuracoes').update({ cartao_fecha_dia: fecha, cartao_vence_dia: vence }).eq('loja_id', lojaId)
  return { error: error ? (mensagemErroAmigavel(error) ?? 'Não consegui salvar o cartão.') : null }
}

/** Para quem: os nomes já usados, para sugerir enquanto digita. */
export function nomesUsados(contas: { pago_a?: string | null }[]): string[] {
  const vistos = new Map<string, string>()
  for (const c of contas) {
    const n = c.pago_a?.trim()
    if (n && !vistos.has(n.toLowerCase())) vistos.set(n.toLowerCase(), n)
  }
  return [...vistos.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'))
}
