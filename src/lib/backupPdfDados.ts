// Organiza os registros do backup em seções legíveis para o PDF (pedido do Pedro, 30/12/2026).
// Separado do desenho do PDF para poder testar sem gerar o arquivo.
import type { DadosBackup } from './backup'

type Linha = Record<string, unknown>
const n = (v: unknown) => (v === null || v === undefined || v === '' ? 0 : Number(v) || 0)
const t = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const lista = (d: DadosBackup, tabela: string) => (Array.isArray(d.tabelas[tabela]) ? (d.tabelas[tabela] as Linha[]) : [])
const dia = (v: unknown) => t(v).slice(0, 10)

export function dataBr(iso: string): string {
  const [a, m, dd] = iso.slice(0, 10).split('-')
  return a && m && dd ? `${dd}/${m}/${a}` : ''
}

const STATUS: Record<string, string> = {
  em_estoque: 'Em estoque',
  reservado: 'Reservado',
  vendido: 'Vendido',
  defeito: 'Com defeito',
  devolvido: 'Devolvido',
  baixado: 'Baixado',
  consignado: 'Consignado',
  concluida: 'Concluída',
  cancelada: 'Cancelada',
  devolvida: 'Devolvida',
  pendente: 'Pendente',
  quitada: 'Paga',
  pago: 'Paga',
  recebida: 'Recebida',
  atrasada: 'Atrasada',
  ativa: 'Com você',
  vendida: 'Vendida',
  repassado: 'Repassado',
}
export const rotuloStatus = (s: unknown) => STATUS[t(s)] ?? t(s).replace(/_/g, ' ')

export interface ColunaPdf {
  titulo: string
  largura: number | 'flex'
  direita?: boolean
}
export interface SecaoPdf {
  id: string
  titulo: string
  resumo: string
  colunas: ColunaPdf[]
  linhas: string[][]
  total?: string[]
}
export interface ResumoPdf {
  rotulo: string
  valor: string
  nota: string
}

export function montarBackupPdf(d: DadosBackup, brl: (v: number) => string) {
  const aparelhos = lista(d, 'aparelhos')
  const porAparelho = new Map(aparelhos.map((a) => [t(a.id), a]))
  const vendas = lista(d, 'vendas')
  const itens = lista(d, 'venda_itens')
  const pagamentos = lista(d, 'venda_pagamentos')
  const clientes = lista(d, 'clientes')
  const pagar = lista(d, 'contas_pagar')
  const receber = lista(d, 'contas_receber')
  const consignados = lista(d, 'consignacoes')
  const acessorios = lista(d, 'acessorios')
  const retiradas = lista(d, 'retiradas')
  const fornecedores = lista(d, 'fornecedores')
  const porAcessorio = new Map(acessorios.map((a) => [t(a.id), a]))

  const custoAparelho = (a: Linha) => n(a.custo_compra) + (Array.isArray(a.custos_extras) ? (a.custos_extras as Linha[]).reduce((s, e) => s + n(e.valor), 0) : 0)
  const nomeAparelho = (a: Linha | undefined) => (a ? t(a.nome) || [t(a.modelo), a.capacidade_gb ? `${t(a.capacidade_gb)} GB` : '', t(a.cor)].filter(Boolean).join(' ') : '—')

  // Estoque
  const ordemStatus = ['em_estoque', 'reservado', 'consignado', 'defeito', 'vendido', 'devolvido', 'baixado']
  const ap = [...aparelhos].sort((a, b) => ordemStatus.indexOf(t(a.status)) - ordemStatus.indexOf(t(b.status)) || dia(b.data_compra ?? b.created_at).localeCompare(dia(a.data_compra ?? a.created_at)))
  const naLoja = aparelhos.filter((a) => ['em_estoque', 'reservado'].includes(t(a.status)))
  const capitalParado = naLoja.reduce((s, a) => s + custoAparelho(a), 0)

  // Vendas
  const ativas = vendas.filter((v) => t(v.status) !== 'cancelada')
  const linhasVenda = [...vendas]
    .sort((a, b) => dia(b.data_venda ?? b.created_at).localeCompare(dia(a.data_venda ?? a.created_at)))
    .map((v) => {
      const its = itens.filter((i) => i.venda_id === v.id)
      const valor = its.reduce((s, i) => s + n(i.preco_unitario) * (n(i.quantidade) || 1), 0)
      const custo = its.reduce((s, i) => s + n(i.custo_unitario_snapshot) * (n(i.quantidade) || 1), 0)
      const pags = pagamentos.filter((p) => p.venda_id === v.id)
      const taxas = pags.reduce((s, p) => s + n(p.taxa_valor), 0)
      const formas = [...new Set(pags.map((p) => (t(p.forma) === 'cartao' || t(p.forma) === 'credito' ? `cartão${n(p.parcelas) > 1 ? ` ${n(p.parcelas)}x` : ''}` : t(p.forma).replace(/_/g, ' '))))].join(' + ')
      const oque = its.map((i) => (i.aparelho_id ? nomeAparelho(porAparelho.get(t(i.aparelho_id))) : t(porAcessorio.get(t(i.acessorio_id))?.nome) || 'Acessório')).join(', ')
      return { v, valor, lucro: valor - custo - taxas, formas, oque }
    })
  const faturado = linhasVenda.filter((l) => t(l.v.status) !== 'cancelada').reduce((s, l) => s + l.valor, 0)
  const lucroTotal = linhasVenda.filter((l) => t(l.v.status) !== 'cancelada').reduce((s, l) => s + l.lucro, 0)

  // Contas
  const gastosPagos = pagar.filter((c) => ['quitada', 'pago'].includes(t(c.status)))
  const aPagar = pagar.filter((c) => !['quitada', 'pago', 'cancelada'].includes(t(c.status)))
  const aReceber = receber.filter((c) => !['recebida', 'quitada', 'cancelada'].includes(t(c.status)))

  const resumo: ResumoPdf[] = [
    { rotulo: 'Aparelhos na loja', valor: String(naLoja.length), nota: `${brl(capitalParado)} de custo parado` },
    { rotulo: 'Vendas', valor: String(ativas.length), nota: `${brl(faturado)} vendidos · lucro ${brl(lucroTotal)}` },
    { rotulo: 'Clientes', valor: String(clientes.length), nota: `${fornecedores.length} fornecedores` },
    { rotulo: 'A pagar', valor: brl(aPagar.reduce((s, c) => s + n(c.valor), 0)), nota: `${aPagar.length} em aberto` },
    { rotulo: 'A receber', valor: brl(aReceber.reduce((s, c) => s + n(c.valor), 0)), nota: `${aReceber.length} em aberto` },
    { rotulo: 'Gastos pagos', valor: brl(gastosPagos.reduce((s, c) => s + n(c.valor), 0)), nota: `${gastosPagos.length} lançamentos` },
  ]

  const todas: SecaoPdf[] = [
    {
      id: 'estoque',
      titulo: 'Estoque de aparelhos',
      resumo: `${aparelhos.length} aparelhos cadastrados, ${naLoja.length} na loja agora.`,
      colunas: [
        { titulo: 'Aparelho', largura: 'flex' as const },
        { titulo: 'IMEI', largura: 92 },
        { titulo: 'Bateria', largura: 46, direita: true },
        { titulo: 'Compra', largura: 62 },
        { titulo: 'Situação', largura: 70 },
        { titulo: 'Custo', largura: 70, direita: true },
      ],
      linhas: ap.map((a) => [nomeAparelho(a), t(a.imei) || '—', a.bateria_saude ? `${t(a.bateria_saude)}%` : '—', a.data_compra ? dataBr(t(a.data_compra)) : '—', rotuloStatus(a.status), brl(custoAparelho(a))]),
      total: ['Custo dos aparelhos na loja', '', '', '', '', brl(capitalParado)],
    },
    {
      id: 'vendas',
      titulo: 'Vendas',
      resumo: `${ativas.length} vendas, ${brl(faturado)} vendidos, lucro de ${brl(lucroTotal)} depois de custo e taxas.`,
      colunas: [
        { titulo: 'Data', largura: 60 },
        { titulo: 'Cliente', largura: 96 },
        { titulo: 'O que vendeu', largura: 'flex' as const },
        { titulo: 'Pagamento', largura: 70 },
        { titulo: 'Valor', largura: 62, direita: true },
        { titulo: 'Lucro', largura: 58, direita: true },
      ],
      linhas: linhasVenda.map((l) => [
        dataBr(t(l.v.data_venda ?? l.v.created_at)),
        t(l.v.cliente_nome) || '—',
        `${l.oque || '—'}${t(l.v.status) === 'cancelada' ? ' (cancelada)' : t(l.v.status) === 'devolvida' ? ' (devolvida)' : ''}`,
        l.formas || '—',
        brl(l.valor),
        t(l.v.status) === 'cancelada' ? '—' : brl(l.lucro),
      ]),
      total: ['Total', '', '', '', brl(faturado), brl(lucroTotal)],
    },
    {
      id: 'clientes',
      titulo: 'Clientes',
      resumo: `${clientes.length} clientes cadastrados.`,
      colunas: [
        { titulo: 'Nome', largura: 'flex' as const },
        { titulo: 'Contato', largura: 110 },
        { titulo: 'CPF', largura: 86 },
        { titulo: 'Desde', largura: 60 },
      ],
      linhas: [...clientes].sort((a, b) => t(a.nome).localeCompare(t(b.nome), 'pt-BR')).map((c) => [t(c.nome), t(c.contato) || t(c.email) || '—', t(c.cpf) || '—', c.created_at ? dataBr(t(c.created_at)) : '—']),
    },
    {
      id: 'pagar',
      titulo: 'Gastos e contas a pagar',
      resumo: `${gastosPagos.length} pagos e ${aPagar.length} em aberto.`,
      colunas: [
        { titulo: 'Vence/pago', largura: 62 },
        { titulo: 'Descrição', largura: 'flex' as const },
        { titulo: 'Categoria', largura: 86 },
        { titulo: 'Situação', largura: 62 },
        { titulo: 'Valor', largura: 64, direita: true },
      ],
      linhas: [...pagar]
        .sort((a, b) => dia(b.data_pagamento ?? b.data_vencimento).localeCompare(dia(a.data_pagamento ?? a.data_vencimento)))
        .map((c) => [dataBr(t(c.data_pagamento ?? c.data_vencimento)), `${t(c.descricao)}${c.parcela_total ? ` (${t(c.parcela_numero)}/${t(c.parcela_total)})` : ''}`, t(c.categoria) || '—', rotuloStatus(c.status), brl(n(c.valor))]),
    },
    {
      id: 'receber',
      titulo: 'Contas a receber',
      resumo: `${receber.length} lançamentos, ${aReceber.length} em aberto.`,
      colunas: [
        { titulo: 'Vence', largura: 60 },
        { titulo: 'Descrição', largura: 'flex' as const },
        { titulo: 'Cliente', largura: 100 },
        { titulo: 'Situação', largura: 58 },
        { titulo: 'Valor', largura: 64, direita: true },
      ],
      linhas: [...receber]
        .sort((a, b) => dia(a.data_vencimento).localeCompare(dia(b.data_vencimento)))
        .map((c) => [dataBr(t(c.data_vencimento)), t(c.descricao), t(c.cliente_nome) || '—', rotuloStatus(c.status), brl(n(c.valor))]),
    },
    {
      id: 'consignados',
      titulo: 'Consignados',
      resumo: `${consignados.length} aparelhos de terceiros.`,
      colunas: [
        { titulo: 'Nº', largura: 28 },
        { titulo: 'Dono', largura: 'flex' as const },
        { titulo: 'Entrada', largura: 60 },
        { titulo: 'Situação', largura: 62 },
        { titulo: 'Anúncio', largura: 62, direita: true },
        { titulo: 'Mínimo', largura: 62, direita: true },
      ],
      linhas: consignados.map((c) => [t(c.numero), t(c.dono_nome), c.entrada_em ? dataBr(t(c.entrada_em)) : '—', rotuloStatus(c.status), brl(n(c.preco_anuncio)), brl(n(c.preco_minimo))]),
    },
    {
      id: 'acessorios',
      titulo: 'Acessórios',
      resumo: `${acessorios.length} itens cadastrados.`,
      colunas: [
        { titulo: 'Item', largura: 'flex' as const },
        { titulo: 'Estoque', largura: 46, direita: true },
        { titulo: 'Custo', largura: 62, direita: true },
        { titulo: 'Venda', largura: 62, direita: true },
      ],
      linhas: acessorios.map((a) => [t(a.nome), t(a.quantidade_estoque ?? 0), brl(n(a.custo_unitario)), brl(n(a.preco_venda))]),
    },
    {
      id: 'retiradas',
      titulo: 'Retiradas',
      resumo: `${retiradas.length} retiradas.`,
      colunas: [
        { titulo: 'Data', largura: 60 },
        { titulo: 'Descrição', largura: 'flex' as const },
        { titulo: 'Valor', largura: 64, direita: true },
      ],
      linhas: [...retiradas].sort((a, b) => dia(b.data).localeCompare(dia(a.data))).map((r) => [dataBr(t(r.data)), t(r.descricao) || '—', brl(n(r.valor))]),
    },
  ]
  const secoes = todas.filter((s) => s.linhas.length > 0 || ['estoque', 'vendas'].includes(s.id))

  const outras = Object.entries(d.tabelas)
    .filter(([k, v]) => Array.isArray(v) && v.length > 0 && !['aparelhos', 'vendas', 'venda_itens', 'venda_pagamentos', 'clientes', 'contas_pagar', 'contas_receber', 'consignacoes', 'acessorios', 'retiradas', 'fornecedores'].includes(k))
    .map(([k, v]) => ({ tabela: k, quantidade: (v as unknown[]).length }))

  return { resumo, secoes, outras, totalRegistros: Object.values(d.tabelas).reduce((s, v) => s + (Array.isArray(v) ? v.length : 0), 0) }
}
