import { supabase } from './supabase'
import { lerLojaAtual } from './vitrineApi'
import { itensDeTelas, montarItens, type DadosBusca, type ItemBusca } from './buscaUniversal'

// Leitura dos dados da busca universal. Cada leitura é só da loja de quem está logado
// (o banco também confere, pela regra de cada tabela). Nada disso existe na loja dos clientes.

// O que já foi lido fica guardado por 1 minuto: abrir e fechar a busca várias vezes não lê o banco de novo.
let cache: { quando: number; lojaId: string; itens: ItemBusca[]; falhas: string[] } | null = null
const VALIDADE_MS = 60_000

/** Esquece o que foi lido (ao sair da conta). */
export function limparCacheDaBusca() {
  cache = null
}

type Lista<T> = { data: T[] | null; error: { message: string } | null }

export async function lerDadosDaBusca(): Promise<{ itens: ItemBusca[]; falhas: string[] }> {
  const { lojaId, dono } = await lerLojaAtual()
  if (!lojaId) throw new Error('sem loja')
  if (cache && cache.lojaId === lojaId && Date.now() - cache.quando < VALIDADE_MS) return cache
  // Cada leitura é só da loja de quem está logado (o banco também confere, pela regra de cada tabela).
  const pedidos = {
    aparelhos: supabase
      .from('aparelhos')
      .select('id, nome, modelo, cor, capacidade_gb, imei, imei2, identificador, status, condicao, custo_compra, custos_extras, preco_sugerido, data_compra')
      .eq('loja_id', lojaId),
    vitrine: supabase.from('vitrine_aparelhos').select('id, aparelho_id, codigo, status, preco_centavos').eq('loja_id', lojaId).is('excluido_em', null),
    vendas: supabase
      .from('vendas')
      .select('id, cliente_nome, cliente_contato, data_venda, status, itens:venda_itens(preco_unitario, quantidade, aparelho:aparelhos(nome, imei, imei2), acessorio:acessorios(nome))')
      .eq('loja_id', lojaId)
      .order('data_venda', { ascending: false })
      .limit(1000),
    clientes: supabase.from('clientes').select('id, nome, contato, cpf, email, created_at').eq('loja_id', lojaId),
    pagar: supabase.from('contas_pagar').select('id, descricao, categoria, valor, data_vencimento, status').eq('loja_id', lojaId).not('data_vencimento', 'is', null),
    receber: supabase.from('contas_receber').select('id, descricao, cliente_nome, cliente_contato, valor, data_vencimento, status').eq('loja_id', lojaId).not('data_vencimento', 'is', null),
  }
  const nomes = Object.keys(pedidos) as (keyof typeof pedidos)[]
  const respostas = await Promise.allSettled(nomes.map((n) => pedidos[n] as unknown as Promise<Lista<unknown>>))
  const dados = { aparelhos: [], vitrine: [], vendas: [], clientes: [], pagar: [], receber: [] } as unknown as Record<keyof DadosBusca, unknown[]>
  const falhas: string[] = []
  const rotulo: Record<keyof DadosBusca, string> = { aparelhos: 'aparelhos', vitrine: 'Loja', vendas: 'vendas', clientes: 'clientes', pagar: 'contas a pagar', receber: 'contas a receber' }
  respostas.forEach((r, i) => {
    const nome = nomes[i]!
    if (r.status === 'fulfilled' && !r.value.error) dados[nome] = r.value.data ?? []
    else falhas.push(rotulo[nome])
  })
  // Telas primeiro: digitar "pix" ou "previsão" leva direto à tela (as do dono só para o dono).
  const itens = [...itensDeTelas(dono), ...montarItens(dados as unknown as DadosBusca)]
  const guardado = { quando: Date.now(), lojaId, itens, falhas }
  if (falhas.length === 0) cache = guardado
  return guardado
}
