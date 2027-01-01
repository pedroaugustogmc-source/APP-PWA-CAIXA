// Leitura dos dados das melhorias de Avisos. Só o dono recebe (tem custo e lucro).
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from './supabase'
import type { EntradaExtras } from './avisosExtras'
import { lerEntradaFinanceira } from './previsaoDados'
import { caixaAtual } from './resumoFinanceiro'
import { oQueComprar, rotuloCapacidade } from './oQueComprar'
import { lucroDaVenda } from './vendaNumeros'
import type { PrecoMercado } from './precoInteligente'

interface Anuncio {
  id: string
  codigo: string
  nome: string
  status: string
  preco_desde: string | null
}

export async function lerAvisosExtras(
  lojaId: string,
  hoje: string,
  lucroMinimoCentavos: number,
  anuncios: Anuncio[],
): Promise<EntradaExtras | null> {
  try {
    const db = supabase as unknown as SupabaseClient
    const desde = new Date(Date.now() - 15 * 86_400_000).toISOString()
    const [{ entrada }, clientes, toques, precos] = await Promise.all([
      lerEntradaFinanceira(),
      db.from('clientes').select('id, nome, contato').eq('loja_id', lojaId),
      db.from('vitrine_eventos').select('vitrine_aparelho_id').eq('loja_id', lojaId).eq('tipo', 'whatsapp').gte('criado_em', desde).limit(2000),
      db.from('precos_mercado_modelos').select('*').eq('loja_id', lojaId),
    ])
    const tocados = new Map<string, number>()
    for (const t of (toques.data ?? []) as { vitrine_aparelho_id: string | null }[])
      if (t.vitrine_aparelho_id) tocados.set(t.vitrine_aparelho_id, (tocados.get(t.vitrine_aparelho_id) ?? 0) + 1)

    let oportunidade: EntradaExtras['oportunidade'] = null
    const caixa = caixaAtual(entrada, hoje)
    if (caixa && !precos.error) {
      const r = oQueComprar({
        hoje,
        vendas: entrada.vendas,
        aparelhos: entrada.aparelhos,
        precos: (precos.data ?? []) as PrecoMercado[],
        lucroMinimo: lucroMinimoCentavos / 100,
        caixa: caixa.saldo.toNumber(),
      })
      const s = r.comprar[0]
      // Só vira aviso com risco baixo e com o modelo que você ainda não tem no estoque.
      if (s && s.nivel === 'baixo' && s.noEstoque === 0)
        oportunidade = { nome: `${s.modelo.nome} ${rotuloCapacidade(s.capacidadeGb)}`, teto: s.teto, lucro: s.lucro }
    }

    return {
      hoje,
      vendas: entrada.vendas.map((v) => ({
        id: v.id,
        data_venda: v.data_venda,
        status: v.status,
        cliente_id: v.cliente_id,
        cliente_nome: v.cliente_nome,
        lucro: lucroDaVenda(v),
      })),
      aparelhos: entrada.aparelhos.filter((a) => a.status === 'em_estoque').map((a) => ({ id: a.id, modelo: a.modelo, nome: a.nome, imei: a.imei })),
      clientes: clientes.error ? [] : ((clientes.data ?? []) as { id: string; nome: string; contato: string | null }[]),
      despesas: entrada.contasPagar.map((c) => ({
        id: c.id,
        descricao: c.descricao,
        valor: Number(c.valor),
        data_vencimento: c.data_vencimento,
        status: c.status,
        repetida: !!c.recorrente || !!c.serie_id || !!c.parcela_grupo,
      })),
      // Sem a leitura dos toques não dá para dizer que ninguém chamou: nenhum anúncio entra.
      anuncios: toques.error
        ? []
        : anuncios.filter((a) => a.status === 'disponivel').map((a) => ({ ...a, toquesRecentes: tocados.get(a.id) ?? 0 })),
      oportunidade,
    }
  } catch {
    return null
  }
}
