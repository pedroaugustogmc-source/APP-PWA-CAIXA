// Busca universal do painel (pedido do Pedro, 24/12/2026: sugestão 1).
// Uma lupa no topo: digita IMEI (inteiro ou só o final), nome de cliente, modelo, código da Loja (A05)
// ou um valor (2.100) e acha o aparelho, a venda, o cliente ou a conta na hora.
// Tudo aqui é puro (sem banco e sem tela) para ser testado com precisão.
// Só o painel logado usa; o banco já limita cada leitura à loja de quem está logado.

import { custoTotalAparelho } from './calculations'
import type { CustoExtra } from '../types/domain'

export type TipoBusca = 'tela' | 'aparelho' | 'venda' | 'cliente' | 'pagar' | 'receber'

export const GRUPOS: { tipo: TipoBusca; titulo: string }[] = [
  { tipo: 'aparelho', titulo: 'Aparelhos' },
  { tipo: 'venda', titulo: 'Vendas' },
  { tipo: 'cliente', titulo: 'Clientes' },
  { tipo: 'pagar', titulo: 'Contas a pagar' },
  { tipo: 'receber', titulo: 'Contas a receber' },
  // Por último: um nome de cliente ou modelo continua abrindo o dado com Enter; a tela aparece embaixo.
  { tipo: 'tela', titulo: 'Telas e ferramentas' },
]

export interface Destino {
  para: string
  estado?: Record<string, string>
}

export interface ItemBusca {
  tipo: TipoBusca
  id: string
  titulo: string
  detalhe: string
  /** Valor mostrado à direita (R$). */
  valor: number | null
  /** Valores que a busca por número encontra (custo, preço, total, valor da conta). */
  valores: number[]
  /** Texto já normalizado onde as palavras são procuradas. */
  texto: string
  /** Só os dígitos de IMEI, telefone e CPF. */
  digitos: string[]
  /** Códigos da Loja (a05), já em minúsculas. */
  codigos: string[]
  /** Data para desempatar (mais recente primeiro). */
  data: string
  destino: Destino
  /** Atalho extra: abrir o aparelho na Loja. */
  destinoLoja?: Destino
}

export interface Consulta {
  palavras: string[]
  digitos: string | null
  valor: number | null
  codigo: string | null
}

export interface Resultado {
  item: ItemBusca
  pontos: number
  /** Por que achou (mostrado em letra pequena): "IMEI termina em 3817", "valor R$ 2.100,00". */
  motivo: string | null
}

export const LIMITE_POR_GRUPO = 5

/** Minúsculas, sem acento e com espaços simples. */
export function normalizar(s: string | null | undefined): string {
  return (s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

const soDigitos = (s: string | null | undefined) => (s ?? '').replace(/\D/g, '')

/** Lê um valor em reais do jeito que se digita no Brasil: 2100, 2.100, 2.100,50, R$ 2100, 2100,5. */
export function lerValor(bruto: string): number | null {
  const s = bruto.replace(/r\$/gi, '').replace(/\s/g, '')
  if (!s) return null
  let n: number | null = null
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) n = Number(s.replace(/\./g, '').replace(',', '.'))
  else if (/^\d+,\d{1,2}$/.test(s)) n = Number(s.replace(',', '.'))
  else if (/^\d+\.\d{1,2}$/.test(s)) n = Number(s)
  else if (/^\d+$/.test(s)) n = Number(s)
  return n !== null && Number.isFinite(n) && n > 0 ? n : null
}

export function interpretar(bruto: string): Consulta {
  const limpa = normalizar(bruto)
  const semPontuacao = limpa.replace(/[\s.\-()/]/g, '')
  const digitos = /^\d{4,20}$/.test(semPontuacao) ? semPontuacao : null
  const codigo = /^[a-z]\d{2,4}$/.test(limpa) ? limpa : null
  const valor = lerValor(limpa)
  const palavras = limpa.split(' ').filter((p) => p.length > 0)
  return { palavras, digitos, valor, codigo }
}

const real = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

/** 0 = não achou. Quanto maior, mais em cima. */
export function pontuar(item: ItemBusca, c: Consulta): { pontos: number; motivo: string | null } {
  let pontos = 0
  let motivo: string | null = null
  const marcar = (p: number, m: string | null) => {
    if (p > pontos) {
      pontos = p
      motivo = m
    }
  }
  if (item.tipo === 'tela') {
    // Tela: cada palavra digitada tem que ser o começo de uma palavra da tela ("prev" acha "previsão").
    const palavrasTela = item.texto.split(' ')
    if (c.palavras.length > 0 && c.palavras.every((p) => palavrasTela.some((w) => w.startsWith(p)))) {
      marcar(normalizar(item.titulo).startsWith(c.palavras.join(' ')) ? 60 : 40, null)
    }
    return { pontos, motivo }
  }
  if (c.codigo && item.codigos.includes(c.codigo)) marcar(100, `código ${c.codigo.toUpperCase()}`)
  if (c.digitos) {
    const d = c.digitos
    if (item.digitos.some((x) => x === d)) marcar(95, null)
    else if (item.digitos.some((x) => x.length > d.length && x.endsWith(d))) marcar(90, `termina em ${d}`)
    else if (d.length >= 6 && item.digitos.some((x) => x.includes(d))) marcar(80, `contém ${d}`)
  }
  if (c.valor !== null && item.valores.some((v) => Math.abs(v - c.valor!) < 0.005)) marcar(70, `valor ${real(c.valor)}`)
  if (c.palavras.length > 0 && c.palavras.every((p) => item.texto.includes(p))) {
    const titulo = normalizar(item.titulo)
    const comeca = titulo.startsWith(c.palavras.join(' '))
    marcar(comeca ? 60 : 40, null)
  }
  return { pontos, motivo }
}

/** Resultados por grupo, no máximo `limite` por grupo, do mais certeiro ao menos. */
export function buscar(itens: ItemBusca[], bruto: string, limite = LIMITE_POR_GRUPO): { tipo: TipoBusca; titulo: string; total: number; resultados: Resultado[] }[] {
  const c = interpretar(bruto)
  if (c.palavras.length === 0) return []
  const achados: Resultado[] = []
  for (const item of itens) {
    const { pontos, motivo } = pontuar(item, c)
    if (pontos > 0) achados.push({ item, pontos, motivo })
  }
  achados.sort((a, b) => b.pontos - a.pontos || b.item.data.localeCompare(a.item.data) || a.item.titulo.localeCompare(b.item.titulo))
  return GRUPOS.map((g) => {
    const doGrupo = achados.filter((r) => r.item.tipo === g.tipo)
    return { ...g, total: doGrupo.length, resultados: doGrupo.slice(0, limite) }
  }).filter((g) => g.total > 0)
}

// ---------- Montagem do índice a partir das linhas do banco ----------

export interface LinhaAparelho {
  id: string
  nome: string
  modelo: string | null
  cor: string | null
  capacidade_gb: number | null
  imei: string | null
  imei2: string | null
  identificador: string | null
  status: string
  condicao: string
  custo_compra: number | string
  custos_extras: CustoExtra[] | null
  preco_sugerido: number | string | null
  data_compra: string | null
}
export interface LinhaVitrine {
  id: string
  aparelho_id: string | null
  codigo: string | null
  status: string
  preco_centavos: number | null
}
export interface LinhaVenda {
  id: string
  cliente_nome: string | null
  cliente_contato: string | null
  data_venda: string
  status: string
  itens: { preco_unitario: number | string; quantidade: number; aparelho: { nome: string; imei: string | null; imei2: string | null } | null; acessorio: { nome: string } | null }[] | null
}
export interface LinhaCliente {
  id: string
  nome: string
  contato: string | null
  cpf: string | null
  email: string | null
  created_at?: string | null
}
export interface LinhaConta {
  id: string
  descricao: string
  valor: number | string
  data_vencimento: string
  status: string
  categoria?: string | null
  cliente_nome?: string | null
  cliente_contato?: string | null
}

export interface DadosBusca {
  aparelhos: LinhaAparelho[]
  vitrine: LinhaVitrine[]
  vendas: LinhaVenda[]
  clientes: LinhaCliente[]
  pagar: LinhaConta[]
  receber: LinhaConta[]
}

const STATUS_APARELHO: Record<string, string> = {
  em_estoque: 'Em estoque',
  reservado: 'Reservado',
  vendido: 'Vendido',
  devolvido: 'Devolvido',
  baixado: 'Baixado',
  perdido_danificado: 'Perdido ou danificado',
}
const CONDICAO: Record<string, string> = { novo: 'Lacrado', seminovo: 'Seminovo', vitrine: 'Vitrine', defeito: 'Com defeito' }
const STATUS_LOJA: Record<string, string> = { rascunho: 'rascunho na Loja', disponivel: 'à venda na Loja', reservado: 'reservado na Loja', vendido: 'vendido na Loja' }
const STATUS_CONTA: Record<string, string> = { pendente: 'Pendente', quitada: 'Paga', cancelada: 'Cancelada' }

const num = (v: number | string | null | undefined): number | null => {
  if (v === null || v === undefined || v === '') return null
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : null
}
const dataBr = (iso: string | null | undefined) => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '')
const finalImei = (imei: string | null) => {
  const d = soDigitos(imei)
  return d.length >= 4 ? `IMEI ···${d.slice(-4)}` : ''
}
/** Esconde o miolo do CPF no resultado (a busca ainda acha pelo número inteiro). */
export function cpfMascarado(cpf: string | null): string {
  const d = soDigitos(cpf)
  return d.length === 11 ? `CPF ···.${d.slice(3, 6)}.${d.slice(6, 9)}-··` : ''
}
const juntar = (...partes: (string | null | undefined | false)[]) => partes.filter((p) => p && String(p).trim()).join(' · ')
const indice = (...partes: (string | number | null | undefined)[]) => normalizar(partes.filter((p) => p !== null && p !== undefined && p !== '').join(' '))

/**
 * Telas e ferramentas do painel, achadas pelo nome ou pelo que fazem (pedido do Pedro, 25/12/2026:
 * "redirecione bem na plataforma"). Digitar "pix", "previsão" ou "o que comprar" leva direto à tela.
 * soDono: só aparece para o dono (o mesmo que a própria tela já exige).
 */
export const TELAS: { id: string; titulo: string; detalhe: string; para: string; palavras: string; soDono?: boolean }[] = [
  { id: 'inicio', titulo: 'Início', detalhe: 'Metas do mês e da semana e os números da loja', para: '/', palavras: 'inicio painel meta lucro do mes semana' },
  { id: 'avisos', titulo: 'Avisos', detalhe: 'Contas, aparelhos parados, mercado e caixa', para: '/avisos', palavras: 'avisos alertas notificacoes lembretes' },
  { id: 'estoque', titulo: 'Estoque', detalhe: 'Aparelhos em estoque, custo e dias parado', para: '/estoque/aparelhos', palavras: 'estoque aparelhos celulares cadastrar novo aparelho parado' },
  { id: 'lacrados', titulo: 'Lacrados', detalhe: 'Estoque de aparelhos lacrados', para: '/estoque/lacrados', palavras: 'lacrados lacrado novo' },
  { id: 'seminovos', titulo: 'Seminovos', detalhe: 'Estoque de seminovos', para: '/estoque/seminovos', palavras: 'seminovos seminovo usado' },
  { id: 'saude', titulo: 'Saúde do estoque', detalhe: 'Idade do estoque, custo de segurar parado e nota de liquidez', para: '/estoque/saude', palavras: 'saude do estoque idade do estoque custo de segurar parado capital parado liquidez nota de liquidez faixas', soDono: true },
  { id: 'inventario', titulo: 'Inventário', detalhe: 'Conferir o estoque lendo o IMEI pela câmera', para: '/estoque/inventario', palavras: 'inventario contagem conferir estoque camera leitura de imei' },
  { id: 'vendedores', titulo: 'Quem vendeu para mim', detalhe: 'Ficha de cada vendedor, com a nota de confiança', para: '/estoque/vendedores', palavras: 'quem vendeu vendedores fornecedores ficha nota de confianca procedencia', soDono: true },
  { id: 'lote', titulo: 'Cadastro em lote', detalhe: 'Vários aparelhos de uma vez, pelos prints', para: '/estoque/aparelhos/lote', palavras: 'cadastro em lote varios prints varios aparelhos de uma vez' },
  { id: 'acessorios', titulo: 'Acessórios', detalhe: 'Capas, películas, carregadores', para: '/estoque/acessorios', palavras: 'acessorios capa capinha pelicula carregador cabo fonte' },
  { id: 'comprar', titulo: 'Investimentos · O que comprar agora', detalhe: 'Modelos com o melhor retorno, simulação e divisão do lucro', para: '/financeiro/investimentos', palavras: 'investimentos investir o que comprar agora compra retorno risco teto quanto pagar qual modelo simular aplicar render', soDono: true },
  { id: 'consignados', titulo: 'Consignados', detalhe: 'Aparelhos de terceiros, comissão e repasse ao dono', para: '/estoque/consignados', palavras: 'consignacao consignados consignado terceiro dono comissao repasse contrato', soDono: true },
  { id: 'consignar', titulo: 'Nova consignação', detalhe: 'Receber o aparelho de um dono, com contrato', para: '/estoque/consignados/nova', palavras: 'nova consignacao receber aparelho de terceiro contrato consignar', soDono: true },
  { id: 'vendas', titulo: 'Vendas', detalhe: 'Histórico de vendas e lucro de cada uma', para: '/vendas', palavras: 'vendas vendidos historico de vendas' },
  { id: 'entregas', titulo: 'Entregas agendadas', detalhe: 'Fila de entregas com hora, local e lembrete', para: '/vendas#entregas', palavras: 'entregas agendadas entrega fila de entregas encontro lembrete agendar entrega' },
  { id: 'devolvidas', titulo: 'Vendas devolvidas', detalhe: 'Devoluções, que ficam no histórico e fora das contas', para: '/vendas#devolvidas', palavras: 'devolvidas devolucao devolveu cliente devolveu' },
  { id: 'nova-venda', titulo: 'Nova venda', detalhe: 'Registrar uma venda', para: '/vendas/nova', palavras: 'nova venda vender registrar venda' },
  { id: 'origem', titulo: 'De onde vem a venda', detalhe: 'Valor médio, margem e prazo por canal e por modelo', para: '/vendas/origem', palavras: 'de onde vem a venda origem canal instagram bio story google marketing lista de espera valor medio ticket medio margem por modelo prazo por modelo por canal', soDono: true },
  { id: 'loja', titulo: 'Loja', detalhe: 'Anúncios do site, rascunhos e clientes esperando', para: '/estoque/vitrine', palavras: 'loja site vitrine anuncios rascunhos publicados clientes esperando' },
  { id: 'novo-anuncio', titulo: 'Novo anúncio', detalhe: 'Colocar um aparelho na Loja', para: '/estoque/vitrine/novo', palavras: 'novo anuncio anunciar publicar na loja' },
  { id: 'precos', titulo: 'Preços de mercado', detalhe: 'Tabela Semanal, semana a semana', para: '/estoque/vitrine/ajustes#precos-mercado', palavras: 'precos de mercado tabela semanal historico de preco mediana quanto vale preco medio' },
  { id: 'ajustes-loja', titulo: 'Ajustes da Loja', detalhe: 'WhatsApp, taxas e lucro mínimo', para: '/estoque/vitrine/ajustes', palavras: 'ajustes da loja whatsapp taxas maquininha lucro minimo' },
  { id: 'numeros', titulo: 'Números da Loja', detalhe: 'Visitas e toques no WhatsApp, por origem', para: '/estoque/vitrine/numeros', palavras: 'numeros da loja visitas cliques toques whatsapp origem bio story' },
  { id: 'parcelas', titulo: 'Simulador de parcelas', detalhe: 'De 1x a 12x com a taxa embutida', para: '/estoque/vitrine/parcelas', palavras: 'parcelas parcelamento simulador cartao credito juros' },
  { id: 'imei', titulo: 'Restrição de IMEI', detalhe: 'Consulta da Anatel antes de comprar', para: '/estoque/vitrine/imei', palavras: 'imei anatel restricao roubado bloqueado consulta' },
  { id: 'nota', titulo: 'Nota fiscal', detalhe: 'Comprovante de venda em PDF', para: '/estoque/vitrine/nota-fiscal', palavras: 'nota fiscal comprovante de venda recibo pdf' },
  { id: 'depreciacao', titulo: 'Depreciação de modelos', detalhe: 'Quanto cada modelo perde por mês', para: '/estoque/vitrine/depreciacao', palavras: 'depreciacao desvalorizacao troca valor na troca' },
  { id: 'membros', titulo: 'Membros da loja', detalhe: 'Vendedores da loja', para: '/estoque/vitrine/membros', palavras: 'membros equipe vendedores funcionarios acesso', soDono: true },
  { id: 'lixeira', titulo: 'Lixeira da Loja', detalhe: 'Anúncios apagados, para restaurar', para: '/estoque/vitrine/lixeira', palavras: 'lixeira apagados excluidos restaurar' },
  { id: 'resumo', titulo: 'Resumo do financeiro', detalhe: 'Caixa, lucro líquido, reserva de garantia e retiradas', para: '/financeiro/resumo', palavras: 'financeiro resumo caixa lucro liquido reserva de garantia retirada divisao', soDono: true },
  { id: 'mei', titulo: 'Limite do MEI', detalhe: 'Faturamento do ano contra o limite permitido', para: '/financeiro/resumo#mei', palavras: 'mei limite do mei faturamento do ano limite de faturamento microempreendedor', soDono: true },
  { id: 'previsao', titulo: 'Previsão de caixa', detalhe: 'Quanto dá para comprar e o caixa dos próximos 30 dias', para: '/financeiro/resumo#previsao', palavras: 'previsao de caixa quanto posso gastar fluxo de caixa futuro proximos 30 dias negativo', soDono: true },
  { id: 'gastos', titulo: 'Gastos', detalhe: 'O que a loja gastou no mês, por categoria, orçamento e custo por venda', para: '/financeiro/gastos', palavras: 'gastos gasto gastei despesas despesa quanto gastei categoria orcamento custo por venda comprovante lancar gasto', soDono: true },
  { id: 'pagar', titulo: 'Contas a pagar', detalhe: 'Contas para pagar, fornecedores e contas fixas', para: '/financeiro/pagar', palavras: 'contas a pagar boleto fornecedor conta fixa vencimento', soDono: true },
  { id: 'receber', titulo: 'Contas a receber', detalhe: 'Parcelas e valores que clientes devem', para: '/financeiro/receber', palavras: 'contas a receber parcelas cliente devendo fiado', soDono: true },
  { id: 'clientes', titulo: 'Clientes', detalhe: 'Cadastro de clientes', para: '/financeiro/clientes', palavras: 'clientes cadastro contatos' },
  { id: 'ajustes', titulo: 'Ajustes', detalhe: 'Conta, metas, notificações e identidade da loja', para: '/config', palavras: 'ajustes configuracoes conta senha metas notificacoes logo identidade' },
]

export function itensDeTelas(dono: boolean): ItemBusca[] {
  return TELAS.filter((t) => dono || !t.soDono).map((t) => ({
    tipo: 'tela',
    id: t.id,
    titulo: t.titulo,
    detalhe: t.detalhe,
    valor: null,
    valores: [],
    texto: normalizar(`${t.titulo} ${t.detalhe} ${t.palavras}`),
    digitos: [],
    codigos: [],
    data: '',
    destino: { para: t.para },
  }))
}

export function montarItens(d: DadosBusca): ItemBusca[] {
  const itens: ItemBusca[] = []
  const vitrinePorAparelho = new Map<string, LinhaVitrine>()
  for (const v of d.vitrine) if (v.aparelho_id) vitrinePorAparelho.set(v.aparelho_id, v)

  for (const a of d.aparelhos) {
    const v = vitrinePorAparelho.get(a.id)
    const custo = custoTotalAparelho({ custo_compra: a.custo_compra ?? 0, custos_extras: a.custos_extras ?? [] }).toNumber()
    const sugerido = num(a.preco_sugerido)
    const precoLoja = v?.preco_centavos != null ? v.preco_centavos / 100 : null
    const gb = a.capacidade_gb ? (a.capacidade_gb >= 1024 ? `${a.capacidade_gb / 1024} TB` : `${a.capacidade_gb} GB`) : ''
    itens.push({
      tipo: 'aparelho',
      id: a.id,
      titulo: a.nome,
      detalhe: juntar(v?.codigo, finalImei(a.imei), CONDICAO[a.condicao] ?? null, STATUS_APARELHO[a.status] ?? a.status, v ? STATUS_LOJA[v.status] : null),
      valor: custo > 0 ? custo : null,
      valores: [custo, a.custo_compra != null ? Number(a.custo_compra) : null, sugerido, precoLoja].filter((x): x is number => x !== null && x > 0),
      texto: indice(a.nome, a.modelo, a.cor, gb, a.identificador, v?.codigo, CONDICAO[a.condicao], STATUS_APARELHO[a.status]),
      digitos: [soDigitos(a.imei), soDigitos(a.imei2)].filter((x) => x.length >= 4),
      codigos: [v?.codigo, a.identificador].map((x) => normalizar(x)).filter((x) => /^[a-z]\d{2,4}$/.test(x)),
      data: a.data_compra ?? '',
      destino: { para: '/estoque/aparelhos', estado: { editar: a.id } },
      destinoLoja: v ? { para: `/estoque/vitrine/${v.id}` } : undefined,
    })
  }

  for (const v of d.vendas) {
    const itensVenda = v.itens ?? []
    const total = itensVenda.reduce((t, i) => t + (num(i.preco_unitario) ?? 0) * (i.quantidade || 1), 0)
    const nomes = itensVenda.map((i) => i.aparelho?.nome ?? i.acessorio?.nome).filter(Boolean) as string[]
    const cancelada = v.status === 'cancelada'
    itens.push({
      tipo: 'venda',
      id: v.id,
      titulo: v.cliente_nome?.trim() || 'Venda sem nome de cliente',
      detalhe: juntar(dataBr(v.data_venda), nomes.slice(0, 2).join(', ') + (nomes.length > 2 ? ` e mais ${nomes.length - 2}` : ''), cancelada && 'Devolvida'),
      valor: total > 0 ? total : null,
      valores: total > 0 ? [total] : [],
      texto: indice(v.cliente_nome, v.cliente_contato, ...nomes, dataBr(v.data_venda), cancelada ? 'devolvida devolucao cancelada' : 'venda'),
      digitos: [soDigitos(v.cliente_contato), ...itensVenda.flatMap((i) => [soDigitos(i.aparelho?.imei), soDigitos(i.aparelho?.imei2)])].filter((x) => x.length >= 4),
      codigos: [],
      data: v.data_venda ?? '',
      destino: { para: '/vendas', estado: { destacar: v.id } },
    })
  }

  for (const c of d.clientes) {
    itens.push({
      tipo: 'cliente',
      id: c.id,
      titulo: c.nome,
      detalhe: juntar(c.contato, cpfMascarado(c.cpf), c.email),
      valor: null,
      valores: [],
      texto: indice(c.nome, c.contato, c.email),
      digitos: [soDigitos(c.contato), soDigitos(c.cpf)].filter((x) => x.length >= 4),
      codigos: [],
      data: c.created_at ?? '',
      destino: { para: '/financeiro/clientes', estado: { editar: c.id } },
    })
  }

  for (const [tipo, lista, para] of [
    ['pagar', d.pagar, '/financeiro/pagar'],
    ['receber', d.receber, '/financeiro/receber'],
  ] as const) {
    for (const c of lista) {
      const valor = num(c.valor)
      itens.push({
        tipo,
        id: c.id,
        titulo: c.descricao,
        detalhe: juntar(c.cliente_nome, `vence ${dataBr(c.data_vencimento)}`, STATUS_CONTA[c.status] ?? c.status),
        valor,
        valores: valor !== null && valor > 0 ? [valor] : [],
        texto: indice(c.descricao, c.categoria, c.cliente_nome, c.cliente_contato, dataBr(c.data_vencimento), STATUS_CONTA[c.status]),
        digitos: [soDigitos(c.cliente_contato)].filter((x) => x.length >= 4),
        codigos: [],
        data: c.data_vencimento ?? '',
        destino: { para, estado: { editar: c.id } },
      })
    }
  }
  return itens
}
