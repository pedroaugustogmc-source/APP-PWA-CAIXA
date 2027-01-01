import { kpiLucro, kpiReceitaTotal, periodoMesAnterior, periodoMesAtual, periodoSemanaAtual, vendasNoPeriodo, type PeriodoFiltro } from './dashboard'
import { caixaAtual, dinheiroParado, LIMITE_POR_APARELHO_PCT, reservaGarantia, type EntradaFinanceiro } from './resumoFinanceiro'
import { previsaoCaixa, somarDias, type AparelhoPrevisto, type RepassePendente } from './previsaoCaixa'
import { acharMercado, DIAS_LEITURA_ANTIGA, type PrecoMercado } from './precoInteligente'
import { buscar, type ItemBusca } from './buscaUniversal'
import { modeloDoCatalogo } from './imeiCamera'
import { custoTotalAparelho, diasEntre } from './calculations'
import { ABAS_JARVIS, EXEMPLOS_JARVIS, resolverData, resolverDataPassada, type Comando, type Periodo, type QuandoConta, type RascunhoCadastro } from './jarvisFala'
import { normalizar } from './buscaUniversal'
import { semanasDoMes } from './dashboard'
import { divisaoDoLucro, resumoDoMes, salarioSugerido } from './resumoFinanceiro'
import { AVISO_INVESTIMENTO, decidirCompra, retornoPorModelo, simularInvestimento } from './jarvisInvest'
import { linkWhatsapp, mensagemAnuncio, mensagemCobranca, nomeDoAnuncio, type AnuncioJarvis } from './jarvisMensagens'
import type { AcaoGravar } from './jarvisAcoes'
import type { EntradaComprar } from './oQueComprar'
import type { PontoHistorico } from './mercadoHistorico'
import { orientar, type PassoJarvis } from './jarvisOrientar'
import { MODELOS_APPLE } from '../loja/lib/catalogo-apple'
import { custoDeSegurar, idadeDoEstoque } from './saudeEstoque'
import { descontoDaVenda, situacaoMei } from './vendaExtras'
import { totalDaVenda } from './vendaNumeros'
import type { Entrega, VendaExtra } from './vendaExtrasApi'
import type { ModeloApple } from '../loja/lib/catalogo-apple'
import { mesSaudavel } from './mesSaudavel'
import { categoriaDoGasto, chaveMes, gastosDoMes, mesAnterior, mesDe, mesFalado, naoEGasto, nomeMes, pareceConserto, pareceRepetido, resumoGastos, rotuloForma, type CategoriaGasto, type MesRef } from './gastos'
import type { Aparelho } from '../types/domain'
import { faltaDoParcelado, ondeMaisGasta, planejarGasto, proximasCobrancas, proximoDia, totalPlanejado } from './gastosPlano'

// As respostas do JARVIS, feitas com os mesmos cálculos das telas (Início, Resumo, Previsão,
// Estoque): o número que ele fala é o mesmo que aparece na tela. Nada aqui grava no banco:
// o que muda dado (cadastrar, vender) abre a tela certa já preenchida, e você confere e salva.

export interface DadosJarvis {
  hoje: string
  entrada: EntradaFinanceiro
  estoquePrevisto: AparelhoPrevisto[]
  repasses: RepassePendente[]
  precos: PrecoMercado[]
  avisos: { titulo: string; nivel: 'urgente' | 'atencao' | 'info'; link?: string }[]
  itensBusca: ItemBusca[]
  /** Lucro mínimo por aparelho, em reais (Ajustes da Loja). */
  lucroMinimo?: number
  /** Anúncios da Loja (para preço e mensagens). */
  anuncios?: (AnuncioJarvis & { aparelho_id?: string | null })[]
  /** Leituras da Tabela Semanal (precos_mercado_historico), da mais nova para a mais antiga. */
  historico?: PontoHistorico[]
  /** Fila de entregas (0060). */
  entregas?: Entrega[]
  /** Checklist, desconto e venda casada de cada venda (0060). */
  extrasVendas?: VendaExtra[]
  /** Orçamento do mês por categoria de gasto (0061, só o dono). */
  orcamentos?: Partial<Record<CategoriaGasto, number>>
  /** Taxas da maquininha da Loja (1x a 12x), para os textos do cliente. */
  taxasBp?: (number | null)[]
}

export interface CartaoJarvis {
  rotulo: string
  valor: string
  detalhe?: string
  tom?: 'bom' | 'ruim' | 'alerta' | 'neutro'
}

export interface GraficoJarvis {
  titulo: string
  barras: { rotulo: string; valor: number; destaque?: boolean }[]
  /** true: valores em reais (o olho esconde); false: porcentagem ou contagem. */
  dinheiro: boolean
  /** Sufixo para valores que não são dinheiro ("%", " vendas"). */
  sufixo?: string
}

export interface ConfirmacaoJarvis {
  titulo: string
  campos: [string, string][]
  acao: AcaoGravar
  botao: string
}

export interface AcaoJarvis {
  rotulo: string
  para: string
  estado?: Record<string, unknown>
}

export interface RespostaJarvis {
  texto: string
  linhas?: string[]
  acoes?: AcaoJarvis[]
  /** Abre a tela sozinho (pedidos de "abre ..."). */
  ir?: AcaoJarvis
  /** O que ele fala em voz alta (curto). Sem isso, fala o texto. */
  falar?: string
  /** Números grandes em cartões (lucro, caixa, quanto dá para gastar). */
  cartoes?: CartaoJarvis[]
  /** Mini gráfico de barras. */
  grafico?: GraficoJarvis
  /** Ação que só grava depois do "Confirmar". */
  confirmar?: ConfirmacaoJarvis
  /** Texto pronto para mandar (copiar ou abrir no WhatsApp). */
  mensagem?: { texto: string; whatsapp: string }
  /** Avisos urgentes, mostrados antes de tudo, em vermelho. */
  urgentes?: string[]
  /** O que fazer agora: até 3 ações, na ordem do que mais mexe no lucro (com o porquê e o botão). */
  passos?: PassoJarvis[]
  /** Quantas ações ficaram para depois. */
  depois?: number
  /** Mercado atual (Tabela Semanal) e época do ano. */
  contexto?: string[]
  /** Próximo passo: perguntas que fazem sentido depois desta resposta (botões). */
  proximos?: string[]
}

const reais = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const reais0 = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0, minimumFractionDigits: 0 })
const dataBr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`
const gb = (n: number) => (n >= 1024 ? `${n / 1024} TB` : `${n} GB`)
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

export function periodoDe(p: Periodo, hoje: string): { filtro: PeriodoFiltro; nome: string } {
  const mes = (iso: string) => MESES[Number(iso.slice(5, 7)) - 1]
  switch (p) {
    case 'hoje':
      return { filtro: { inicio: hoje, fim: hoje }, nome: 'hoje' }
    case 'ontem': {
      const d = somarDias(hoje, -1)
      return { filtro: { inicio: d, fim: d }, nome: 'ontem' }
    }
    case 'semana':
      return { filtro: periodoSemanaAtual(hoje), nome: 'nesta semana' }
    case 'semana_passada':
      return { filtro: periodoSemanaAtual(somarDias(hoje, -7)), nome: 'na semana passada' }
    case 'mes_passado': {
      const f = periodoMesAnterior(hoje)
      return { filtro: f, nome: `em ${mes(f.inicio)}` }
    }
    case 'ano':
      return { filtro: { inicio: `${hoje.slice(0, 4)}-01-01`, fim: `${hoje.slice(0, 4)}-12-31` }, nome: `em ${hoje.slice(0, 4)}` }
    default:
      return { filtro: periodoMesAtual(hoje), nome: `em ${mes(hoje)}` }
  }
}

function emEstoque(a: Aparelho) {
  return a.status === 'em_estoque' || a.status === 'reservado'
}

function nomeAparelho(a: Aparelho) {
  return (a.nome || a.modelo || 'Aparelho').trim()
}

/** Caixa, previsão de 30 dias e limite por aparelho, com as mesmas contas da Previsão de caixa. */
export function previsao(d: DadosJarvis) {
  const caixa = caixaAtual(d.entrada, d.hoje)
  if (!caixa) return null
  const garantia = reservaGarantia(d.entrada, { inicio: `${d.hoje.slice(0, 7)}-01`, fim: d.hoje }, d.hoje)
  const p = previsaoCaixa({
    hoje: d.hoje,
    saldoHoje: caixa.saldo.toNumber(),
    contasPagar: d.entrada.contasPagar,
    contasReceber: d.entrada.contasReceber,
    repasses: d.repasses,
    reserva: garantia && garantia.saldo.greaterThan(0) ? garantia.saldo.toNumber() : 0,
    vendas: d.entrada.vendas,
    estoque: d.estoquePrevisto,
  })
  const capital = dinheiroParado(d.entrada.aparelhos, caixa, d.hoje).capital
  const limite = capital && capital.greaterThan(0) ? Math.floor((capital.toNumber() * LIMITE_POR_APARELHO_PCT) / 100 / 50) * 50 : null
  return { caixa, p, limite }
}

function linhaMercado(d: DadosJarvis, modelo: ModeloApple, cap: number | null): { linha: string | null; mediana: number | null } {
  const caps = cap ? [cap] : modelo.capacidades
  for (const c of caps) {
    const m = acharMercado(d.precos, modelo.slug, c)
    if (!m) continue
    const dias = diasEntre(m.lido_em, d.hoje)
    const antiga = dias > DIAS_LEITURA_ANTIGA ? ' (leitura antiga: confira 2 ou 3 anúncios)' : ''
    const amostras = m.amostras ? `, ${plural(m.amostras, 'anúncio', 'anúncios')}` : ''
    return { linha: `Mercado do ${modelo.nome} ${gb(c)}: ${reais0(m.mediana_centavos / 100)} (mediana${amostras}, lida em ${dataBr(m.lido_em)})${antiga}.`, mediana: m.mediana_centavos / 100 }
  }
  return { linha: null, mediana: null }
}

export function preenchimentoDoCadastro(r: RascunhoCadastro) {
  const partes = [r.modelo.nome, r.capacidadeGb ? gb(r.capacidadeGb).replace(' ', '') : null, r.cor].filter(Boolean)
  return {
    nome: partes.join(' ').toUpperCase(),
    modelo: r.modelo.nome,
    cor: r.cor,
    capacidade_gb: r.capacidadeGb,
    bateria_saude: r.bateria,
    condicao: r.condicao,
    custo_compra: r.custo,
    preco_sugerido: r.preco,
  }
}

function contas(d: DadosJarvis, tipo: 'pagar' | 'receber', quando: QuandoConta): RespostaJarvis {
  const lista = (tipo === 'pagar' ? d.entrada.contasPagar : d.entrada.contasReceber).filter((c) => c.status === 'pendente')
  const atrasadas = lista.filter((c) => c.data_vencimento < d.hoje).sort((a, b) => a.data_vencimento.localeCompare(b.data_vencimento))
  const ate = quando === 'hoje' ? d.hoje : quando === 'mes' ? periodoMesAtual(d.hoje).fim : somarDias(d.hoje, 7)
  const proximas = lista.filter((c) => c.data_vencimento >= d.hoje && c.data_vencimento <= ate).sort((a, b) => a.data_vencimento.localeCompare(b.data_vencimento))
  const soma = (xs: typeof lista) => xs.reduce((t, c) => t + Number(c.valor), 0)
  const verbo = tipo === 'pagar' ? 'pagar' : 'receber'
  const quandoTexto = quando === 'hoje' ? 'hoje' : quando === 'mes' ? 'até o fim do mês' : `até ${dataBr(ate)}`
  const linha = (c: (typeof lista)[number]) => `${dataBr(c.data_vencimento)} · ${c.descricao}${'cliente_nome' in c && c.cliente_nome ? ` (${c.cliente_nome})` : ''} · ${reais(Number(c.valor))}`
  const acoes = [{ rotulo: tipo === 'pagar' ? 'Abrir contas a pagar' : 'Abrir contas a receber', para: tipo === 'pagar' ? '/financeiro/pagar' : '/financeiro/receber' }]
  if (quando === 'atrasadas') {
    if (!atrasadas.length) return { texto: `Nada em atraso para ${verbo}.`, acoes }
    return { texto: `Em atraso para ${verbo}: ${plural(atrasadas.length, 'conta', 'contas')}, ${reais(soma(atrasadas))}.`, linhas: atrasadas.slice(0, 6).map(linha), acoes }
  }
  const texto = proximas.length
    ? `Para ${verbo} ${quandoTexto}: ${plural(proximas.length, 'conta', 'contas')}, ${reais(soma(proximas))}.`
    : `Nada para ${verbo} ${quandoTexto}.`
  const linhas = proximas.slice(0, 6).map(linha)
  if (atrasadas.length) linhas.push(`E em atraso: ${plural(atrasadas.length, 'conta', 'contas')}, ${reais(soma(atrasadas))}.`)
  return { texto, linhas, acoes }
}

function resultadosDaBusca(d: DadosJarvis, termo: string) {
  return buscar(d.itensBusca, termo, 4).flatMap((g) => g.resultados.map((r) => r.item))
}

export function entradaComprar(d: DadosJarvis): EntradaComprar {
  const caixa = caixaAtual(d.entrada, d.hoje)
  return {
    hoje: d.hoje,
    vendas: d.entrada.vendas as unknown as EntradaComprar['vendas'],
    aparelhos: d.entrada.aparelhos as unknown as EntradaComprar['aparelhos'],
    precos: d.precos,
    lucroMinimo: d.lucroMinimo ?? 250,
    caixa: caixa ? caixa.saldo.toNumber() : null,
  }
}

const pct = (v: number) => `${(Math.round(v * 1000) / 10).toLocaleString('pt-BR')}%`
const DIAS_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

/** Barras de lucro (ou de quantidade de vendas) do período: dias da semana, semanas do mês ou meses do ano. */
function graficoDoPeriodo(d: DadosJarvis, periodo: Periodo, tipo: 'lucro' | 'vendas'): GraficoJarvis | undefined {
  const valor = (f: PeriodoFiltro) => (tipo === 'lucro' ? kpiLucro(d.entrada.vendas, f).toNumber() : vendasNoPeriodo(d.entrada.vendas, f).length)
  const titulo = tipo === 'lucro' ? 'Lucro bruto' : 'Vendas'
  const base = { dinheiro: tipo === 'lucro', sufixo: tipo === 'vendas' ? '' : undefined }
  if (periodo === 'mes' || periodo === 'mes_passado') {
    const ref = periodo === 'mes' ? d.hoje : periodoMesAnterior(d.hoje).fim
    const semanas = semanasDoMes(d.entrada.vendas, ref)
    if (semanas.length < 2) return undefined
    return { ...base, titulo: `${titulo} semana a semana`, barras: semanas.map((w) => ({ rotulo: `${w.inicio.slice(8)}–${w.fim.slice(8)}`, valor: tipo === 'lucro' ? w.lucro : w.vendas, destaque: w.atual })) }
  }
  if (periodo === 'semana' || periodo === 'semana_passada') {
    const filtro = periodoDe(periodo, d.hoje).filtro
    const barras = Array.from({ length: 7 }, (_, i) => {
      const dia = somarDias(filtro.inicio, i)
      return { rotulo: DIAS_SEMANA[i]!, valor: valor({ inicio: dia, fim: dia }), destaque: dia === d.hoje }
    })
    return { ...base, titulo: `${titulo} dia a dia`, barras }
  }
  if (periodo === 'ano') {
    const ano = d.hoje.slice(0, 4)
    const ate = Number(d.hoje.slice(5, 7))
    const barras = Array.from({ length: ate }, (_, i) => {
      const inicio = `${ano}-${String(i + 1).padStart(2, '0')}-01`
      const fim = periodoMesAtual(inicio).fim
      return { rotulo: MESES_CURTOS[i]!, valor: valor({ inicio, fim }), destaque: i + 1 === ate }
    })
    return { ...base, titulo: `${titulo} mês a mês`, barras }
  }
  return undefined
}

/** Vendas concluídas no mês (para o custo por venda dos gastos). */
function vendasNoMes(d: DadosJarvis, m: MesRef): number {
  return d.entrada.vendas.filter((v) => v.status === 'concluida' && chaveMes(mesDe(v.data_venda)) === chaveMes(m)).length
}

function acharContas<T extends { descricao: string; status: string; data_vencimento: string; cliente_nome?: string | null }>(lista: T[], termo: string): T[] {
  const palavras = normalizar(termo).split(' ').filter((p) => p.length >= 2)
  if (!palavras.length) return []
  return lista
    .filter((c) => c.status === 'pendente')
    .filter((c) => {
      const texto = normalizar(`${c.descricao} ${c.cliente_nome ?? ''}`)
      return palavras.every((p) => texto.includes(p))
    })
    .sort((a, b) => a.data_vencimento.localeCompare(b.data_vencimento))
}

function acharAnuncio(d: DadosJarvis, termo: string) {
  const lista = (d.anuncios ?? []).filter((a) => a.status !== 'vendido')
  if (!termo) return { anuncio: lista.length === 1 ? lista[0]! : null, varios: lista.length > 1 }
  if (/^[A-Z]\d{2,3}$/.test(termo)) return { anuncio: lista.find((a) => a.codigo === termo) ?? null, varios: false }
  const [slug, cap] = termo.split('|')
  const iguais = lista.filter((a) => a.modelo_slug === slug && (!cap || a.capacidade_gb === Number(cap)))
  const disponivel = iguais.find((a) => a.status === 'disponivel') ?? iguais[0] ?? null
  return { anuncio: disponivel, varios: false }
}

/** O resumo do dia: urgente primeiro, depois os números e o que vence. */
function resumoDoDia(d: DadosJarvis): RespostaJarvis {
  const urgentes = d.avisos.filter((a) => a.nivel === 'urgente').map((a) => a.titulo)
  const atencao = d.avisos.filter((a) => a.nivel === 'atencao')
  const hoje = periodoDe('hoje', d.hoje).filtro
  const semana = periodoDe('semana', d.hoje).filtro
  const nHoje = vendasNoPeriodo(d.entrada.vendas, hoje).length
  const lucroHoje = kpiLucro(d.entrada.vendas, hoje).toNumber()
  const lucroSemana = kpiLucro(d.entrada.vendas, semana).toNumber()
  const r = previsao(d)
  const cartoes: CartaoJarvis[] = [
    { rotulo: 'Lucro hoje', valor: reais(lucroHoje), detalhe: plural(nHoje, 'venda', 'vendas'), tom: lucroHoje > 0 ? 'bom' : 'neutro' },
    { rotulo: 'Lucro na semana', valor: reais(lucroSemana), detalhe: `desde ${dataBr(semana.inicio)}`, tom: lucroSemana > 0 ? 'bom' : 'neutro' },
  ]
  if (r) {
    cartoes.push({ rotulo: 'Caixa', valor: reais(r.caixa.saldo.toNumber()), tom: r.caixa.saldo.isNegative() ? 'ruim' : 'neutro' })
    cartoes.push({ rotulo: 'Dá para gastar', valor: reais0(r.p.podeGastar), detalhe: 'sem faltar em 30 dias', tom: r.p.podeGastar > 0 ? 'bom' : 'alerta' })
  }
  const linhas: string[] = []
  const pend = <T extends { status: string; data_vencimento: string; valor: number }>(xs: T[]) => xs.filter((c) => c.status === 'pendente')
  const soma = (xs: { valor: number }[]) => xs.reduce((t, c) => t + Number(c.valor), 0)
  const pagarHoje = pend(d.entrada.contasPagar).filter((c) => c.data_vencimento === d.hoje)
  const pagarAtras = pend(d.entrada.contasPagar).filter((c) => c.data_vencimento < d.hoje)
  const receberHoje = pend(d.entrada.contasReceber).filter((c) => c.data_vencimento === d.hoje)
  const receberAtras = pend(d.entrada.contasReceber).filter((c) => c.data_vencimento < d.hoje)
  if (pagarHoje.length) linhas.push(`Pagar hoje: ${plural(pagarHoje.length, 'conta', 'contas')}, ${reais(soma(pagarHoje))}.`)
  if (pagarAtras.length) linhas.push(`Em atraso para pagar: ${plural(pagarAtras.length, 'conta', 'contas')}, ${reais(soma(pagarAtras))}.`)
  if (receberHoje.length) linhas.push(`Receber hoje: ${plural(receberHoje.length, 'entrada', 'entradas')}, ${reais(soma(receberHoje))}.`)
  if (receberAtras.length) linhas.push(`Atrasado para receber: ${plural(receberAtras.length, 'entrada', 'entradas')}, ${reais(soma(receberAtras))}.`)
  const parado = dinheiroParado(d.entrada.aparelhos, r?.caixa ?? null, d.hoje)
  const velhos = parado.itens.filter((i) => i.dias >= 15)
  if (velhos.length) linhas.push(`${plural(velhos.length, 'aparelho parado', 'aparelhos parados')} há 15 dias ou mais.`)
  if (atencao.length) linhas.push(...atencao.slice(0, 3).map((a) => a.titulo))
  if (!r) linhas.push('Informe o caixa no Resumo do financeiro para eu dizer quanto dá para gastar.')
  const tudoEmDia = !urgentes.length && !linhas.length
  const texto = urgentes.length
    ? `Pedro, ${plural(urgentes.length, 'coisa urgente', 'coisas urgentes')} primeiro.`
    : tudoEmDia
      ? 'Pedro, tudo em dia por aqui.'
      : `Pedro, o resumo de hoje: ${plural(linhas.length, 'ponto', 'pontos')} para olhar.`
  const o = orientar(d)
  const falarPassos = o.passos.length ? ` O que eu faria primeiro: ${o.passos[0]!.titulo}.` : ''
  const falar = (urgentes.length ? `${plural(urgentes.length, 'coisa urgente', 'coisas urgentes')}: ${urgentes.slice(0, 2).join('. ')}.` : texto) + falarPassos
  return {
    texto,
    urgentes: urgentes.length ? urgentes : undefined,
    cartoes,
    linhas: linhas.length ? linhas : undefined,
    passos: o.passos.length ? o.passos : undefined,
    depois: o.depois || undefined,
    contexto: o.contexto.length ? o.contexto : undefined,
    acoes: [{ rotulo: 'Abrir avisos', para: '/avisos' }],
    falar,
  }
}

/** "O que eu faço agora?": até 3 ações na ordem do lucro, com o mercado e a época do ano. */
function respostaOrientar(d: DadosJarvis): RespostaJarvis {
  const o = orientar(d)
  if (!o.passos.length) {
    return {
      texto: 'Pedro, está tudo em dia. Nada urgente para fazer agora.',
      contexto: o.contexto.length ? o.contexto : undefined,
      falar: 'Está tudo em dia. Nada urgente para fazer agora.',
    }
  }
  const ordem = ['Primeiro', 'Depois', 'E por último']
  return {
    texto: o.passos.length === 1 ? 'Pedro, uma coisa para fazer agora:' : `Pedro, o que eu faria agora, na ordem do que mais mexe no seu lucro:`,
    passos: o.passos,
    depois: o.depois || undefined,
    contexto: o.contexto.length ? o.contexto : undefined,
    falar: o.passos.map((p, i) => `${ordem[i] ?? 'Depois'}: ${p.titulo}.`).join(' '),
  }
}

/** Botões de próximo passo, para cada tipo de resposta (o JARVIS direciona como um consultor). */
export const PROXIMOS_POR_TIPO: Partial<Record<Comando['tipo'], string[]>> = {
  resumo_dia: ['O que eu faço agora?', 'Quanto dá para gastar hoje?', 'Quais aparelhos estão parados?'],
  orientar: ['Qual modelo dá mais retorno?', 'Quais aparelhos estão parados?', 'Quanto dá para gastar hoje?'],
  lucro: ['E no mês passado?', 'Qual modelo dá mais retorno?', 'O que eu faço agora?'],
  vendas: ['Quanto lucrei esse mês?', 'Quais aparelhos estão parados?'],
  caixa: ['Quanto dá para gastar hoje?', 'O que tenho para pagar essa semana?', 'O que eu faço agora?'],
  pode_gastar: ['Qual modelo dá mais retorno?', 'Se eu investir 5 mil, quanto volta?'],
  estoque: ['Quais aparelhos estão parados?', 'Qual modelo dá mais retorno?'],
  parados: ['O que eu faço agora?', 'Qual modelo dá mais retorno?'],
  pagar: ['Quanto tenho no caixa?', 'Quem está me devendo?'],
  receber: ['O que tenho para pagar essa semana?', 'O que eu faço agora?'],
  mercado: ['Qual modelo dá mais retorno?', 'Vale a pena comprar iPhone 13 128 por 2.000?'],
  decidir_compra: ['Quanto dá para gastar hoje?', 'Qual modelo dá mais retorno?'],
  retorno_modelos: ['Se eu investir 5 mil, quanto volta?', 'Quanto dá para gastar hoje?'],
  investir: ['Qual modelo dá mais retorno?', 'Divide o lucro do mês'],
  avisos: ['O que eu faço agora?', 'Resumo do dia'],
}

const PALAVRAS_VAZIAS = new Set(['o', 'a', 'os', 'as', 'de', 'do', 'da', 'dos', 'das', 'e', 'eu', 'me', 'um', 'uma', 'que', 'para', 'pra', 'pro', 'no', 'na', 'em', 'tem', 'quanto', 'qual', 'quais', 'esse', 'essa', 'este', 'esta'])

/** Quando ele não entende: os exemplos mais parecidos com o que foi dito (para tocar). */
export function exemplosParecidos(texto: string, quantos = 3): string[] {
  const palavras = new Set(normalizar(texto).split(/\s+/).filter((w) => w.length > 2 && !PALAVRAS_VAZIAS.has(w)))
  const todos = [...new Set([...EXEMPLOS_JARVIS, ...ABAS_JARVIS.flatMap((a) => a.exemplos)])]
  const pontos = todos.map((ex) => {
    const ws = normalizar(ex).split(/\s+/)
    let n = 0
    for (const w of ws) for (const p of palavras) if (w === p || (p.length > 4 && w.startsWith(p.slice(0, 4)))) n++
    return { ex, n }
  })
  const bons = pontos.filter((x) => x.n > 0).sort((a, b) => b.n - a.n).map((x) => x.ex)
  const base = ['O que eu faço agora?', 'Quanto lucrei esse mês?', 'Quanto dá para gastar hoje?']
  return [...new Set([...bons, ...base])].slice(0, quantos)
}

/** A resposta para cada comando. */
export function responder(cmd: Comando, d: DadosJarvis): RespostaJarvis {
  const r = responderBase(cmd, d)
  if (!r.proximos && !r.confirmar && !r.ir) {
    const proximos = PROXIMOS_POR_TIPO[cmd.tipo]
    if (proximos) r.proximos = proximos
  }
  return r
}

function responderBase(cmd: Comando, d: DadosJarvis): RespostaJarvis {
  switch (cmd.tipo) {
    case 'orientar':
      return respostaOrientar(d)
    case 'ajuda':
      return {
        texto: 'Pode falar ou digitar do seu jeito. Alguns exemplos:',
        linhas: EXEMPLOS_JARVIS,
        falar: 'Pode me pedir lucro, caixa, estoque, contas, preço de mercado, cadastro e venda.',
      }

    case 'saudacao': {
      const { filtro } = periodoDe('hoje', d.hoje)
      const n = vendasNoPeriodo(d.entrada.vendas, filtro).length
      const lucro = kpiLucro(d.entrada.vendas, filtro).toNumber()
      const importantes = d.avisos.filter((a) => a.nivel !== 'info').length
      const hojeTexto = n ? `Hoje: ${plural(n, 'venda', 'vendas')}, lucro bruto de ${reais(lucro)}.` : 'Nenhuma venda hoje ainda.'
      const avisos = importantes ? ` ${plural(importantes, 'aviso pede', 'avisos pedem')} atenção.` : ' Nenhum aviso pedindo atenção.'
      return { texto: `Oi, Pedro. ${hojeTexto}${avisos}`, acoes: importantes ? [{ rotulo: 'Ver avisos', para: '/avisos' }] : undefined }
    }

    case 'lucro':
    case 'vendas': {
      const { filtro, nome } = periodoDe(cmd.periodo, d.hoje)
      const vendas = vendasNoPeriodo(d.entrada.vendas, filtro)
      const lucro = kpiLucro(d.entrada.vendas, filtro).toNumber()
      const receita = kpiReceitaTotal(d.entrada.vendas, filtro).toNumber()
      const acoes = [{ rotulo: 'Ver vendas', para: '/vendas' }]
      if (!vendas.length) return { texto: `Nenhuma venda ${nome}${cmd.periodo === 'hoje' ? ' ainda' : ''}.`, acoes }
      const linhas = [`Vendeu ${reais(receita)} no total, ticket médio de ${reais(receita / vendas.length)}.`]
      if (cmd.periodo === 'mes') {
        const ant = periodoMesAnterior(d.hoje)
        const lucroAnt = kpiLucro(d.entrada.vendas, ant).toNumber()
        if (lucroAnt > 0) linhas.push(`Em ${MESES[Number(ant.inicio.slice(5, 7)) - 1]} inteiro foram ${reais(lucroAnt)} de lucro bruto.`)
      }
      linhas.push('Lucro bruto é a venda menos o custo do aparelho, as taxas e a comissão.')
      const texto =
        cmd.tipo === 'lucro'
          ? `Lucro bruto ${nome}: ${reais(lucro)}, em ${plural(vendas.length, 'venda', 'vendas')}.`
          : `${nome.charAt(0).toUpperCase()}${nome.slice(1)}: ${plural(vendas.length, 'venda', 'vendas')}, ${reais(receita)} vendidos e ${reais(lucro)} de lucro bruto.`
      const cartoes: CartaoJarvis[] = [
        { rotulo: 'Lucro bruto', valor: reais(lucro), detalhe: nome, tom: lucro > 0 ? 'bom' : lucro < 0 ? 'ruim' : 'neutro' },
        { rotulo: 'Vendas', valor: String(vendas.length), detalhe: reais(receita) },
        { rotulo: 'Ticket médio', valor: reais(receita / vendas.length) },
      ]
      return { texto, linhas, acoes, cartoes, grafico: graficoDoPeriodo(d, cmd.periodo, cmd.tipo) }
    }

    case 'caixa': {
      const caixa = caixaAtual(d.entrada, d.hoje)
      if (!caixa) {
        return {
          texto: 'Você ainda não informou quanto tinha no caixa. Informe no Resumo do financeiro e eu passo a responder.',
          acoes: [{ rotulo: 'Abrir o Resumo', para: '/financeiro/resumo' }],
        }
      }
      return {
        cartoes: [{ rotulo: 'Caixa hoje', valor: reais(caixa.saldo.toNumber()), detalhe: `desde ${dataBr(caixa.desde)}`, tom: caixa.saldo.isNegative() ? 'ruim' : 'neutro' }],
        texto: `Caixa hoje: ${reais(caixa.saldo.toNumber())}.`,
        linhas: [
          `Desde ${dataBr(caixa.desde)}: começou com ${reais(caixa.inicial.toNumber())}, entrou ${reais(caixa.entrou.toNumber())}, saiu ${reais(caixa.saiu.toNumber())}${caixa.retiradas.greaterThan(0) ? ` e você retirou ${reais(caixa.retiradas.toNumber())}` : ''}.`,
        ],
        acoes: [
          { rotulo: 'Quanto dá para gastar', para: '/financeiro/resumo#previsao' },
          { rotulo: 'Abrir o Resumo', para: '/financeiro/resumo' },
        ],
      }
    }

    case 'pode_gastar': {
      const r = previsao(d)
      const acoes = [{ rotulo: 'Ver previsão', para: '/financeiro/resumo#previsao' }, { rotulo: 'O que comprar agora', para: '/financeiro/investimentos' }]
      if (!r) return { texto: 'Para eu calcular, informe quanto você tinha no caixa no Resumo do financeiro.', acoes: [{ rotulo: 'Abrir o Resumo', para: '/financeiro/resumo' }] }
      const { p, limite } = r
      const linhas: string[] = []
      if (limite !== null && p.podeGastar > limite) linhas.push(`Num aparelho só, sua regra dos ${LIMITE_POR_APARELHO_PCT}% deixa até ${reais0(limite)}.`)
      if (p.reserva > 0) linhas.push(`Já deixei de fora ${reais0(p.reserva)} da reserva de garantia.`)
      if (p.menorSemVender.saldo < 0) linhas.push(`Atenção: sem vender nada, o caixa fica negativo em ${dataBr(p.menorSemVender.dia)} (${reais0(p.menorSemVender.saldo)}).`)
      else linhas.push(`Sem vender nada, o caixa termina ${dataBr(p.ate)} com ${reais0(p.fimSemVender)}.`)
      const texto = p.podeGastar > 0 ? `Dá para comprar hoje até ${reais0(p.podeGastar)} sem faltar para as contas dos próximos 30 dias.` : 'Hoje não dá para comprar sem apertar as contas dos próximos 30 dias.'
      const cartoes: CartaoJarvis[] = [
        { rotulo: 'Dá para gastar', valor: reais0(p.podeGastar), tom: p.podeGastar > 0 ? 'bom' : 'alerta' },
        { rotulo: 'Por aparelho (30%)', valor: limite !== null ? reais0(limite) : '—' },
        { rotulo: `Caixa em ${dataBr(p.ate)}`, valor: reais0(p.fimSemVender), detalhe: 'sem vender nada', tom: p.fimSemVender < 0 ? 'ruim' : 'neutro' },
      ]
      return { texto, linhas, acoes, cartoes }
    }

    case 'estoque': {
      const caixa = caixaAtual(d.entrada, d.hoje)
      const parado = dinheiroParado(d.entrada.aparelhos, caixa, d.hoje)
      const consignados = d.entrada.aparelhos.filter((a) => emEstoque(a) && custoTotalAparelho(a).isZero()).length
      const acoes = [{ rotulo: 'Abrir estoque', para: '/estoque/aparelhos' }]
      if (!parado.quantidade && !consignados) return { texto: 'O estoque está vazio.', acoes: [...acoes, { rotulo: 'O que comprar agora', para: '/financeiro/investimentos' }] }
      const linhas = parado.itens.slice(0, 3).map((i) => `${i.nome} · ${plural(i.dias, 'dia', 'dias')} · ${reais0(i.custo.toNumber())}`)
      if (consignados) linhas.push(`Mais ${plural(consignados, 'consignado', 'consignados')} (de terceiros, sem custo seu).`)
      return {
        texto: `Você tem ${plural(parado.quantidade, 'aparelho', 'aparelhos')} seus no estoque, ${reais0(parado.total.toNumber())} de custo, em média ${plural(parado.mediaDias, 'dia', 'dias')} parados.`,
        linhas,
        acoes,
      }
    }

    case 'custo_parado': {
      // Mesma conta da tela Saúde do estoque (capital rendendo a taxa da loja, juros compostos por dia).
      const taxa = d.entrada.config.taxa_capital_anual ?? null
      const seg = custoDeSegurar(d.entrada.aparelhos, { hoje: d.hoje, taxaAnual: taxa })
      const idade = idadeDoEstoque(d.entrada.aparelhos, d.hoje)
      const acoes = [{ rotulo: 'Abrir Saúde do estoque', para: '/estoque/saude' }]
      if (!seg.itens.length) return { texto: 'Nenhum aparelho seu no estoque agora: nada parado custando.', acoes }
      const caros = [...seg.itens].sort((a, b) => b.total - a.total).slice(0, 3)
      const faixas = idade.faixas.filter((f) => f.qtd > 0).map((f) => `${f.titulo}: ${plural(f.qtd, 'aparelho', 'aparelhos')} · ${reais0(f.capital)}`)
      return {
        texto: `Segurar o estoque já custou ${reais(seg.total)} de rendimento que o dinheiro teria dado. Cada dia a mais custa ${reais(seg.porDia)}.`,
        cartoes: [
          { rotulo: 'Já custou', valor: reais(seg.total), tom: 'alerta' },
          { rotulo: 'Por dia', valor: reais(seg.porDia), tom: 'neutro' },
          { rotulo: 'Capital parado', valor: reais0(idade.capital), detalhe: plural(idade.total, 'aparelho', 'aparelhos'), tom: 'neutro' },
        ],
        linhas: [...caros.map((c) => `${c.nome} · ${plural(c.dias, 'dia', 'dias')} · já custou ${reais(c.total)}`), ...faixas],
        contexto: [`A conta: capital de cada aparelho rendendo ${seg.taxaAnual.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}% ao ano, dia a dia, desde a compra. Mude a taxa em Saúde do estoque.`],
        acoes,
        proximos: ['Quais aparelhos estão parados?', 'O que eu faço agora?'],
      }
    }

    case 'entregas': {
      const acoes = [{ rotulo: 'Abrir entregas', para: '/vendas#entregas' }]
      const lista = (d.entregas ?? []).filter((e) => e.status === 'agendada').sort((a, b) => a.quando.localeCompare(b.quando))
      if (!lista.length) return { texto: 'Nenhuma entrega agendada. Combinou com um cliente? Agende em Vendas e eu te lembro antes.', acoes }
      const fmt = (iso: string) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Fortaleza', weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)).replace('.', '')
      const diaDe = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Fortaleza' }).format(new Date(iso))
      const hoje = lista.filter((e) => diaDe(e.quando) === d.hoje)
      const atrasadas = lista.filter((e) => Date.parse(e.quando) < Date.now())
      return {
        texto: hoje.length
          ? `Hoje ${hoje.length === 1 ? 'tem 1 entrega' : `tem ${hoje.length} entregas`}${atrasadas.length ? `, ${plural(atrasadas.length, 'atrasada', 'atrasadas')}` : ''}. Ao todo, ${plural(lista.length, 'na fila', 'na fila')}.`
          : `Nenhuma entrega hoje. A próxima: ${lista[0]!.descricao}, ${fmt(lista[0]!.quando)}.`,
        urgentes: atrasadas.length ? atrasadas.map((e) => `Atrasada: ${e.descricao} para ${e.cliente_nome} (${fmt(e.quando)}, ${e.local}).`) : undefined,
        linhas: lista.slice(0, 5).map((e) => `${fmt(e.quando)} · ${e.descricao} · ${e.cliente_nome} · ${e.local}`),
        acoes,
      }
    }

    case 'mei': {
      const s = situacaoMei({
        hoje: d.hoje,
        meiAbertoEm: d.entrada.config.mei_aberto_em ?? null,
        vendas: d.entrada.vendas.filter((v) => v.status === 'concluida').map((v) => ({ data_venda: v.data_venda, total: totalDaVenda(v) })),
      })
      return {
        texto: `${s.temMei ? '' : 'Você ainda não tem MEI; a conta mostra o limite que valeria. '}Faturamento de ${s.ano}: ${reais(s.faturado)} de ${reais(s.limite)}. ${s.texto}`,
        cartoes: [
          { rotulo: `Faturado em ${s.ano}`, valor: reais0(s.faturado), tom: s.nivel === 'ok' ? 'bom' : s.nivel === 'atencao' ? 'neutro' : 'ruim' },
          { rotulo: 'Limite', valor: reais0(s.limite), detalhe: s.proporcional ? `proporcional: ${plural(s.meses, 'mês', 'meses')}` : undefined, tom: 'neutro' },
          { rotulo: 'Falta', valor: reais0(s.falta), tom: s.falta > 0 ? 'neutro' : 'ruim' },
        ],
        contexto: ['Limites da LC 238/2026: R$ 81 mil até 2026, R$ 110 mil em 2027 e R$ 140 mil a partir de 2028. Conta o total vendido; venda devolvida não entra. Confirme os detalhes com o contador.'],
        acoes: [{ rotulo: 'Abrir o limite do MEI', para: '/financeiro/resumo#mei' }],
      }
    }

    case 'descontos': {
      const { filtro, nome } = periodoDe(cmd.periodo, d.hoje)
      const doPeriodo = vendasNoPeriodo(d.entrada.vendas, filtro)
      const porVenda = new Map((d.extrasVendas ?? []).map((x) => [x.venda_id, x]))
      let total = 0
      let comDesconto = 0
      const linhas: string[] = []
      for (const v of doPeriodo) {
        const ex = porVenda.get(v.id)
        if (!ex) continue
        const desc = descontoDaVenda(ex.itens.map((i) => ({ nome: i.nome, quantidade: i.quantidade, precoTabela: i.preco_tabela, precoVendido: i.preco_vendido, custo: i.custo })))
        if (desc.total > 0) {
          total += desc.total
          comDesconto++
          linhas.push(`${dataBr(v.data_venda)} · ${v.cliente_nome?.trim() || 'Sem nome'} · ${reais(desc.total)}`)
        }
      }
      const semRegistro = doPeriodo.filter((v) => !porVenda.has(v.id)).length
      return {
        texto: comDesconto
          ? `${nome.charAt(0).toUpperCase()}${nome.slice(1)} você deu ${reais(total)} de desconto em ${plural(comDesconto, 'venda', 'vendas')}. Esse valor saiu inteiro do lucro.`
          : `${nome.charAt(0).toUpperCase()}${nome.slice(1)} nenhuma venda saiu com desconto sobre o preço anunciado.`,
        linhas: [...linhas.slice(0, 6), ...(semRegistro ? [`${plural(semRegistro, 'venda é', 'vendas são')} de antes do registro de desconto (25/12/2026) e não entram na conta.`] : [])],
        contexto: ['A conta: preço anunciado na Loja (ou de catálogo) menos o preço vendido, item por item.'],
        acoes: [{ rotulo: 'Abrir vendas', para: '/vendas' }],
      }
    }

    case 'parados': {
      const parado = dinheiroParado(d.entrada.aparelhos, caixaAtual(d.entrada, d.hoje), d.hoje)
      const acoes = [{ rotulo: 'Abrir estoque', para: '/estoque/aparelhos' }]
      if (!parado.quantidade) return { texto: 'Nenhum aparelho seu no estoque agora.', acoes }
      const mais = parado.itens[0]!
      if (mais.dias < 15) return { texto: `Nenhum está parado há muito tempo: o mais antigo tem ${plural(mais.dias, 'dia', 'dias')} (${mais.nome}).`, acoes }
      const velhos = parado.itens.filter((i) => i.dias >= 15)
      const linhas = velhos.slice(0, 5).map((i) => `${i.nome} · ${plural(i.dias, 'dia', 'dias')} · ${reais0(i.custo.toNumber())}`)
      if (parado.acimaDe30.length) linhas.push(`${plural(parado.acimaDe30.length, 'aparelho passa', 'aparelhos passam')} de ${LIMITE_POR_APARELHO_PCT}% do seu capital.`)
      return {
        texto: `${plural(velhos.length, 'aparelho está parado', 'aparelhos estão parados')} há 15 dias ou mais, somando ${reais0(velhos.reduce((t, i) => t + i.custo.toNumber(), 0))}.`,
        linhas,
        acoes: [...acoes, { rotulo: 'Ver no Resumo', para: '/financeiro/resumo' }],
      }
    }

    case 'tem_modelo': {
      const nome = `${cmd.modelo.nome}${cmd.capacidadeGb ? ` ${gb(cmd.capacidadeGb)}` : ''}`
      const achados = d.entrada.aparelhos.filter(
        (a) => emEstoque(a) && modeloDoCatalogo(a)?.slug === cmd.modelo.slug && (!cmd.capacidadeGb || a.capacidade_gb === cmd.capacidadeGb),
      )
      const mercado = linhaMercado(d, cmd.modelo, cmd.capacidadeGb)
      if (!achados.length) {
        return {
          texto: `Não tem ${nome} no estoque agora.`,
          linhas: mercado.linha ? [mercado.linha] : undefined,
          acoes: [{ rotulo: 'O que comprar agora', para: '/financeiro/investimentos' }],
        }
      }
      const linhas = achados.slice(0, 6).map((a) => {
        const bits = [nomeAparelho(a), a.bateria_saude ? `bateria ${a.bateria_saude}%` : null, a.status === 'reservado' ? 'reservado' : null, plural(diasEntre(a.data_compra, d.hoje), 'dia', 'dias')]
        return bits.filter(Boolean).join(' · ')
      })
      if (mercado.linha) linhas.push(mercado.linha)
      return {
        texto: `Tem ${achados.length} ${nome} no estoque.`,
        linhas,
        acoes: achados.slice(0, 3).map((a) => ({ rotulo: `Abrir ${nomeAparelho(a)}`, para: '/estoque/aparelhos', estado: { editar: a.id } })),
      }
    }

    case 'mercado': {
      const m = linhaMercado(d, cmd.modelo, cmd.capacidadeGb)
      const nome = `${cmd.modelo.nome}${cmd.capacidadeGb ? ` ${gb(cmd.capacidadeGb)}` : ''}`
      const acoes = [{ rotulo: 'Preços de mercado', para: '/estoque/vitrine/ajustes#precos-mercado' }]
      if (!m.linha) return { texto: `Ainda não tenho preço de mercado do ${nome} na Tabela Semanal.`, acoes }
      return { texto: m.linha, acoes: [...acoes, { rotulo: 'O que comprar agora', para: '/financeiro/investimentos' }] }
    }

    case 'cadastrar': {
      const r = cmd.rascunho
      const linhas: string[] = []
      const resumo = [
        r.modelo.nome,
        r.capacidadeGb ? gb(r.capacidadeGb) : 'capacidade a escolher',
        r.cor ?? 'cor a escolher',
        r.condicao === 'novo' ? 'lacrado' : r.condicao === 'defeito' ? 'com defeito' : r.bateria ? `bateria ${r.bateria}%` : 'bateria a informar',
        r.custo ? `custo ${reais(r.custo)}` : 'custo a informar',
      ]
      if (r.preco) resumo.push(`vender por ${reais(r.preco)}`)
      if (r.capacidadeGb && !r.modelo.capacidades.includes(r.capacidadeGb)) linhas.push(`O ${r.modelo.nome} não existe com ${gb(r.capacidadeGb)}. Confira no formulário.`)
      const mercado = linhaMercado(d, r.modelo, r.capacidadeGb)
      if (mercado.linha) linhas.push(mercado.linha)
      if (mercado.mediana && r.custo) linhas.push(`Vendendo na mediana, sobram ${reais0(mercado.mediana - r.custo)} antes das taxas.`)
      linhas.push('Falta o IMEI: o formulário abre preenchido e você confere e salva.')
      return {
        texto: `Entendi: ${resumo.join(', ')}.`,
        linhas,
        acoes: [{ rotulo: 'Abrir cadastro preenchido', para: '/estoque/aparelhos', estado: { novo: true, preenchimento: preenchimentoDoCadastro(r) } }],
        falar: `Entendi ${resumo.join(', ')}. Abra o cadastro para conferir e salvar.`,
      }
    }

    case 'cadastrar_sem_modelo':
      return {
        texto: 'Qual modelo? Fale assim: cadastra iPhone 13 128 azul bateria 89 por 2.100.',
        acoes: [{ rotulo: 'Abrir cadastro em branco', para: '/estoque/aparelhos', estado: { novo: true } }],
      }

    case 'vender': {
      const abrirNova = { rotulo: 'Abrir nova venda', para: '/vendas/nova' }
      if (!cmd.termo) return { texto: 'Abrindo uma nova venda.', ir: abrirNova }
      const disponiveis = new Set(d.entrada.aparelhos.filter(emEstoque).map((a) => a.id))
      const achados = resultadosDaBusca(d, cmd.termo).filter((i) => i.tipo === 'aparelho' && disponiveis.has(i.id))
      if (achados.length === 1) {
        const a = achados[0]!
        return { texto: `Abrindo a venda do ${a.titulo}.`, ir: { rotulo: `Vender ${a.titulo}`, para: '/vendas/nova', estado: { aparelhoId: a.id } } }
      }
      if (achados.length > 1) {
        return {
          texto: `Achei ${plural(achados.length, 'aparelho', 'aparelhos')} com "${cmd.termo}". Qual deles?`,
          acoes: achados.slice(0, 5).map((a) => ({ rotulo: `Vender ${a.titulo}`, para: '/vendas/nova', estado: { aparelhoId: a.id } })),
        }
      }
      return { texto: `Não achei "${cmd.termo}" no estoque.`, acoes: [abrirNova] }
    }

    case 'pagar':
    case 'receber':
      return contas(d, cmd.tipo, cmd.quando)

    case 'avisos': {
      const importantes = d.avisos.filter((a) => a.nivel !== 'info')
      const acoes = [{ rotulo: 'Abrir avisos', para: '/avisos' }]
      if (!d.avisos.length) return { texto: 'Nenhum aviso agora. Tudo em dia.', acoes }
      const urgentes = d.avisos.filter((a) => a.nivel === 'urgente').map((a) => a.titulo)
      const lista = (importantes.length ? importantes : d.avisos).filter((a) => a.nivel !== 'urgente').slice(0, 5)
      return {
        texto: importantes.length ? `${plural(importantes.length, 'aviso pede', 'avisos pedem')} atenção.` : `${plural(d.avisos.length, 'aviso', 'avisos')}, nenhum urgente.`,
        urgentes: urgentes.length ? urgentes : undefined,
        linhas: lista.length ? lista.map((a) => a.titulo) : undefined,
        acoes,
      }
    }

    case 'o_que_comprar':
      return { texto: 'Abrindo O que comprar agora: os modelos de melhor retorno, com o risco e até quanto pagar.', ir: { rotulo: 'O que comprar agora', para: '/financeiro/investimentos' } }

    case 'abrir':
      return { texto: `Abrindo ${cmd.tela.titulo}.`, ir: { rotulo: cmd.tela.titulo, para: cmd.tela.para } }

    case 'buscar': {
      const achados = resultadosDaBusca(d, cmd.termo)
      if (!achados.length) return { texto: `Não achei nada com "${cmd.termo}".` }
      return {
        texto: `Achei ${plural(achados.length, 'resultado', 'resultados')} com "${cmd.termo}".`,
        acoes: achados.slice(0, 6).map((i) => ({ rotulo: i.detalhe ? `${i.titulo} · ${i.detalhe}` : i.titulo, para: i.destino.para, estado: i.destino.estado })),
      }
    }

    case 'resumo_dia':
      return resumoDoDia(d)

    case 'decidir_compra': {
      const nome = `${cmd.modelo.nome}${cmd.capacidadeGb ? ` ${gb(cmd.capacidadeGb)}` : ''}`
      const dc = decidirCompra(entradaComprar(d), { slug: cmd.modelo.slug, capacidadeGb: cmd.capacidadeGb, preco: cmd.preco, bateria: cmd.bateria })
      const acoes = [{ rotulo: 'O que comprar agora', para: '/financeiro/investimentos' }]
      if (dc.veredito === 'sem_dados') return { texto: `Não consigo decidir o ${nome}.`, linhas: dc.motivos, acoes }
      const cartoes: CartaoJarvis[] = [
        { rotulo: 'Decisão', valor: dc.veredito === 'compra' ? 'Compra' : dc.veredito === 'negocia' ? `Negocia até ${reais0(dc.teto!)}` : 'Não compra', tom: dc.veredito === 'compra' ? 'bom' : dc.veredito === 'negocia' ? 'alerta' : 'ruim' },
        { rotulo: 'Pague no máximo', valor: reais0(dc.teto!), detalhe: `para sobrar ${reais0(d.lucroMinimo ?? 250)}` },
        { rotulo: 'Vende por', valor: reais0(dc.venda!), detalhe: dc.fonteVenda ?? undefined },
      ]
      if (dc.lucro !== null) cartoes.push({ rotulo: 'Lucro líquido', valor: reais(dc.lucro), detalhe: `pagando ${reais0(cmd.preco!)}`, tom: dc.lucro > 0 ? 'bom' : 'ruim' })
      const linhas = [...dc.motivos]
      if (cmd.preco !== null && dc.lucro !== null && dc.sugestao) {
        linhas.push(`Conta: ${reais0(dc.venda!)} − 3% de taxa − ${reais0(dc.sugestao.extras)} de extras − ${reais0(cmd.preco)} = ${reais(dc.lucro)}.`)
      }
      if (dc.dias) linhas.push(`Gira em uns ${plural(dc.dias, 'dia', 'dias')} (${dc.sugestao?.fonteDias}).`)
      linhas.push('Antes de pagar: teste pessoalmente, IMEI na Anatel e iCloud desligado.')
      const texto =
        dc.veredito === 'compra'
          ? `Compra o ${nome}. Pagando ${reais0(cmd.preco!)}, sobram ${reais(dc.lucro!)} de lucro líquido.`
          : dc.veredito === 'negocia'
            ? `Negocia o ${nome} até ${reais0(dc.teto!)}.${dc.lucro !== null && cmd.preco !== null ? ` Pagando ${reais0(cmd.preco)}, sobram ${reais(dc.lucro)}.` : ''}`
            : `Não compra o ${nome}${cmd.preco !== null ? ` por ${reais0(cmd.preco)}` : ''}.`
      return { texto, cartoes, linhas, acoes, falar: texto }
    }

    case 'retorno_modelos': {
      const lista = retornoPorModelo(entradaComprar(d)).slice(0, 5)
      const acoes = [{ rotulo: 'O que comprar agora', para: '/financeiro/investimentos' }]
      if (!lista.length) return { texto: 'Ainda não tenho conta de retorno: falta venda sua ou preço na Tabela Semanal.', acoes }
      const top = lista[0]!
      return {
        texto: `O que mais devolve por real investido é o ${top.modelo.nome} ${gb(top.capacidadeGb)}: cerca de ${pct(top.retornoMes)} ao mês.`,
        grafico: { titulo: 'Retorno ao mês (já com o risco)', barras: lista.map((x, i) => ({ rotulo: `${x.modelo.nome.replace('iPhone ', '')} ${x.capacidadeGb}`, valor: Math.round(x.retornoAjustado * 1000) / 10, destaque: i === 0 })), dinheiro: false, sufixo: '%' },
        linhas: [
          ...lista.map((x) => `${x.modelo.nome} ${gb(x.capacidadeGb)} · pague até ${reais0(x.teto)} · lucro ${reais0(x.lucro)} · gira em ${x.dias} dias · ${pct(x.retornoMes)} ao mês`),
          AVISO_INVESTIMENTO,
        ],
        acoes,
      }
    }

    case 'investir': {
      const e = entradaComprar(d)
      const alvo = cmd.modelo ? { slug: cmd.modelo.slug, capacidadeGb: cmd.capacidadeGb } : undefined
      const sim = simularInvestimento(e, cmd.valor ?? 0, alvo)
      const acoes = [{ rotulo: 'O que comprar agora', para: '/financeiro/investimentos' }, { rotulo: 'Quanto dá para gastar', para: '/financeiro/resumo#previsao' }]
      if (!sim.linhas.length) {
        const nome = cmd.modelo ? `${cmd.modelo.nome}${cmd.capacidadeGb ? ` ${gb(cmd.capacidadeGb)}` : ''}` : null
        return { texto: nome ? `Com ${reais0(cmd.valor ?? 0)} não dá para comprar o ${nome} com lucro pela conta.` : `Com ${reais0(cmd.valor ?? 0)} não dá para comprar nenhum modelo com conta de lucro.`, linhas: [AVISO_INVESTIMENTO], acoes }
      }
      const partes = sim.linhas.map((l) => `${l.unidades}× ${l.sugestao.modelo.nome} ${gb(l.sugestao.capacidadeGb)}`)
      const linhas = sim.linhas.map((l) => `${l.unidades}× ${l.sugestao.modelo.nome} ${gb(l.sugestao.capacidadeGb)} · ${reais0(l.investido)} · lucro ${reais0(l.lucroPorGiro)} · gira em ${l.sugestao.dias} dias`)
      if (sim.limitePorAparelho !== null) linhas.push(`Sua regra: no máximo ${reais0(sim.limitePorAparelho)} num aparelho só (30% do caixa).`)
      const caixa = e.caixa
      if (caixa !== null && (cmd.valor ?? 0) > caixa) linhas.push(`Atenção: o caixa hoje é ${reais0(caixa)}, menos que isso.`)
      linhas.push(AVISO_INVESTIMENTO)
      return {
        texto: `Com ${reais0(cmd.valor ?? 0)}: ${partes.join(' e ')}. Lucro esperado de ${reais0(sim.lucroPorGiro)} por giro${sim.dias ? `, em uns ${sim.dias} dias` : ''}.`,
        cartoes: [
          { rotulo: 'Investido', valor: reais0(sim.investido) },
          { rotulo: 'Lucro por giro', valor: reais0(sim.lucroPorGiro), tom: 'bom' },
          { rotulo: 'Giro', valor: sim.dias ? `${sim.dias} dias` : '—' },
          { rotulo: 'Sobra', valor: reais0(sim.sobra) },
        ],
        linhas,
        acoes,
      }
    }

    case 'dividir_lucro': {
      const { filtro, nome } = periodoDe(cmd.periodo === 'hoje' || cmd.periodo === 'ontem' || cmd.periodo === 'semana' || cmd.periodo === 'semana_passada' ? 'mes' : cmd.periodo, d.hoje)
      const resumo = resumoDoMes(d.entrada, filtro)
      const div = divisaoDoLucro(resumo.lucroLiquido, d.entrada.config)
      const acoes = [{ rotulo: 'Abrir o Resumo', para: '/financeiro/resumo' }]
      // Salário sugerido (30/12/2026): responde primeiro quanto o Pedro pode tirar.
      {
        const sal = salarioSugerido(d.entrada, d.hoje)
        if (cmd.salario || !div) {
          return {
            texto:
              sal.mesesUsados > 0
                ? `Seu salário: ${reais(sal.salario.toNumber())} por mês (${sal.pct}% do lucro líquido médio de ${reais(sal.lucroMedio.toNumber())}). O resto, ${reais(sal.reinvestir.toNumber())}, volta para a loja.`
                : 'Ainda não há mês fechado para calcular o seu salário. Por enquanto, deixe o lucro na loja.',
            linhas: [
              sal.podeTirarAgora.greaterThan(0) ? `Este mês já dá para tirar ${reais(sal.podeTirarAgora.toNumber())}.` : sal.lucroMes.greaterThan(0) ? 'Você já tirou a sua parte deste mês.' : 'Este mês ainda não tem lucro para tirar.',
              `Lucro líquido ${nome}: ${reais(resumo.lucroLiquido.toNumber())}.`,
            ],
            acoes,
          }
        }
      }
      if (!div) return { texto: `Lucro líquido ${nome}: ${reais(resumo.lucroLiquido.toNumber())}. Veja o seu salário sugerido no Resumo do financeiro.`, acoes }
      if (resumo.lucroLiquido.lessThanOrEqualTo(0)) return { texto: `Lucro líquido ${nome}: ${reais(resumo.lucroLiquido.toNumber())}. Sem lucro para dividir.`, acoes }
      const cartoes: CartaoJarvis[] = [
        { rotulo: 'Reinvestir na loja', valor: reais(div.reinvestir.toNumber()), detalhe: `${div.pcts.reinvestir}%` },
        { rotulo: 'Seu salário', valor: reais(div.pessoal.toNumber()), detalhe: `${div.pcts.pessoal}%` },
      ]
      return { texto: `Lucro líquido ${nome}: ${reais(resumo.lucroLiquido.toNumber())}. A divisão fica assim:`, cartoes, linhas: ['Lucro líquido é o lucro das vendas menos as despesas do mês.'], acoes }
    }

    case 'lancar_pagar': {
      if (cmd.valor === null) return { texto: `Qual o valor de ${cmd.descricao.toLowerCase()}? Fale assim: lança conta de luz de 150 pra dia 10.` }
      const venc = cmd.vencimento ? resolverData(cmd.vencimento, d.hoje) : d.hoje
      const linhas = cmd.vencimento ? undefined : ['Sem data: coloquei para hoje. Se não for, cancele e fale o dia.']
      return {
        texto: `Confere antes de lançar em A pagar:`,
        linhas,
        confirmar: { titulo: 'Lançar conta a pagar', campos: [['Conta', cmd.descricao], ['Valor', reais(cmd.valor)], ['Vence', `${dataBr(venc)}/${venc.slice(0, 4)}`]], acao: { tipo: 'conta_pagar', descricao: cmd.descricao, valor: cmd.valor, vencimento: venc }, botao: 'Confirmar e lançar' },
      }
    }

    case 'lancar_receber': {
      if (!cmd.quem) return { texto: 'Quem vai pagar? Fale assim: o João vai me pagar 300 dia 15.' }
      if (cmd.valor === null) return { texto: `Quanto ${cmd.quem} vai pagar? Fale assim: o ${cmd.quem} vai me pagar 300 dia 15.` }
      const venc = cmd.vencimento ? resolverData(cmd.vencimento, d.hoje) : d.hoje
      const descricao = cmd.descricao ?? 'Entrada avulsa'
      return {
        texto: 'Confere antes de lançar em A receber:',
        linhas: cmd.vencimento ? undefined : ['Sem data: coloquei para hoje. Se não for, cancele e fale o dia.'],
        confirmar: { titulo: 'Lançar a receber', campos: [['Quem paga', cmd.quem], ['Do quê', descricao], ['Valor', reais(cmd.valor)], ['Quando', `${dataBr(venc)}/${venc.slice(0, 4)}`]], acao: { tipo: 'conta_receber', quem: cmd.quem, descricao, valor: cmd.valor, vencimento: venc }, botao: 'Confirmar e lançar' },
      }
    }

    case 'marcar_paga':
    case 'marcar_recebida': {
      const pagar = cmd.tipo === 'marcar_paga'
      const achadas = pagar ? acharContas(d.entrada.contasPagar, cmd.termo) : acharContas(d.entrada.contasReceber, cmd.termo)
      const abrir = { rotulo: pagar ? 'Abrir contas a pagar' : 'Abrir contas a receber', para: pagar ? '/financeiro/pagar' : '/financeiro/receber' }
      if (!achadas.length) return { texto: `Não achei ${pagar ? 'conta pendente' : 'entrada pendente'} com "${cmd.termo}".`, acoes: [abrir] }
      const c = achadas[0]!
      const nomeConta = `${c.descricao}${'cliente_nome' in c && c.cliente_nome ? ` (${c.cliente_nome})` : ''}`
      return {
        texto: `Confere antes de marcar como ${pagar ? 'paga' : 'recebida'}:`,
        linhas: achadas.length > 1 ? [`Tem mais ${plural(achadas.length - 1, 'pendente', 'pendentes')} com esse nome; esta é a que vence primeiro.`] : undefined,
        confirmar: {
          titulo: pagar ? 'Marcar como paga' : 'Marcar como recebida',
          campos: [[pagar ? 'Conta' : 'Entrada', nomeConta], ['Valor', reais(Number(c.valor))], ['Vencimento', dataBr(c.data_vencimento)], [pagar ? 'Pago em' : 'Recebido em', dataBr(d.hoje)]],
          acao: pagar ? { tipo: 'marcar_paga', id: (c as { id: string }).id, descricao: c.descricao } : { tipo: 'marcar_recebida', id: (c as { id: string }).id, descricao: nomeConta },
          botao: pagar ? 'Confirmar: paguei' : 'Confirmar: recebi',
        },
        acoes: [abrir],
      }
    }

    case 'gasto': {
      const abrirGastos = { rotulo: 'Abrir Gastos', para: '/financeiro/gastos' }
      if (cmd.valor === null) return { texto: 'Quanto foi o gasto? Fale assim: gastei 60 de gasolina.', acoes: [abrirGastos] }
      // O que não é gasto vai para o lugar certo (para o lucro sair certo).
      if (/\biphone\b/.test(cmd.texto) && !pareceConserto(cmd.texto) && !/\b(capa|capinha|pelicula|carregador|cabo|fonte)\b/.test(cmd.texto)) {
        return { texto: 'Compra de aparelho não é gasto: cadastre no Estoque com o custo dele. Assim o lucro da venda sai certo e o caixa bate.', acoes: [{ rotulo: 'Ir para o Estoque', para: '/estoque/aparelhos' }] }
      }
      const nao = naoEGasto(`${cmd.texto}`)
      if (nao && nao.tipo !== 'taxa_venda' && nao.tipo !== 'aparelho') return { texto: `${nao.titulo}. ${nao.texto}`, acoes: nao.para ? [{ rotulo: nao.rotulo ?? 'Abrir', para: nao.para }] : [abrirGastos] }
      // Parcelado ou fixo (30/12/2026): vira as parcelas (ou a 1ª do fixo), com a 1ª cobrança no dia falado.
      if (cmd.parcelas || cmd.fixo) {
        const passado = /\b(gastei|gastamos|gastou|paguei|pagamos)\b/.test(cmd.texto)
        const dataPlano = !cmd.quando ? d.hoje : cmd.quando.tipo === 'dia' && !cmd.quando.mes && !passado ? proximoDia(cmd.quando.dia, d.hoje) : passado ? resolverDataPassada(cmd.quando, d.hoje) : resolverData(cmd.quando, d.hoje)
        const cat: CategoriaGasto = cmd.categoria ?? 'Outros'
        const desc = cmd.descricao ?? cat
        const config = d.entrada.config
        const cartao = config.cartao_fecha_dia && config.cartao_vence_dia ? { fecha: config.cartao_fecha_dia, vence: config.cartao_vence_dia } : null
        const linhasPlano = planejarGasto({ valor: cmd.valor, categoria: cat, descricao: desc, forma: cmd.forma, data: dataPlano, tipo: cmd.parcelas ? 'parcelado' : 'fixo', parcelas: cmd.parcelas ?? undefined, automatico: cmd.forma === 'credito' || /\b(automatic|debito automatico)\w*/.test(cmd.texto) }, d.hoje, cartao)
        const dia = Number(dataPlano.slice(8, 10))
        const resumo = cmd.parcelas
          ? `Lancei ${desc} em ${linhasPlano.length}x de ${reais(linhasPlano[linhasPlano.length - 1]!.valor)} (${reais(totalPlanejado(linhasPlano))} no total), todo dia ${dia}.`
          : `Lancei ${desc}: ${reais(cmd.valor)} todo mês, no dia ${dia}.`
        return {
          texto: cmd.parcelas ? 'Confere o parcelado antes de lançar:' : 'Confere o gasto fixo antes de lançar:',
          linhas: cmd.categoria ? undefined : ['Não reconheci a categoria: coloquei em Outros.'],
          confirmar: {
            titulo: cmd.parcelas ? 'Lançar parcelado' : 'Lançar gasto fixo',
            campos: [
              ['Valor', cmd.parcelas ? `${linhasPlano.length}x de ${reais(linhasPlano[linhasPlano.length - 1]!.valor)} · total ${reais(totalPlanejado(linhasPlano))}` : `${reais(cmd.valor)} por mês`],
              ['Em quê', cat],
              ['O que foi', desc],
              ['Como paga', rotuloForma(cmd.forma) ?? 'Não informado'],
              [cmd.parcelas ? '1ª parcela' : '1ª cobrança', `${dataBr(dataPlano)}/${dataPlano.slice(0, 4)} (todo dia ${dia})`],
              ['Cobrado sozinho', linhasPlano[0]!.cobranca_automatica ? 'Sim, no dia' : 'Não, fica em A pagar'],
            ],
            acao: { tipo: 'gasto_planejado', linhas: linhasPlano, resumo },
            botao: cmd.parcelas ? 'Confirmar parcelado' : 'Confirmar gasto fixo',
          },
          acoes: [abrirGastos],
        }
      }
      const data = cmd.quando ? resolverDataPassada(cmd.quando, d.hoje) : d.hoje
      if (data > d.hoje) return { texto: 'Gasto é o que já foi pago. Conta para pagar depois vai em A pagar: fale "lança conta de ... pra dia ...".' }
      const categoria: CategoriaGasto = cmd.categoria ?? 'Outros'
      const descricao = cmd.descricao ?? categoria
      // Conta pendente com o mesmo valor: é pagar essa conta, não lançar outro gasto.
      const pendente = d.entrada.contasPagar
        .filter((c) => c.status === 'pendente' && Math.round(Number(c.valor) * 100) === Math.round(cmd.valor! * 100))
        .find((c) => categoriaDoGasto(c) === categoria || (cmd.descricao && normalizar(c.descricao).split(' ').some((p) => p.length >= 4 && normalizar(cmd.descricao!).includes(p))))
      if (pendente) {
        return {
          texto: `Você tem a conta "${pendente.descricao}" de ${reais(Number(pendente.valor))} em A pagar. Se foi ela que você pagou, é só marcar como paga (ela entra nos gastos sozinha):`,
          confirmar: { titulo: 'Marcar como paga', campos: [['Conta', pendente.descricao], ['Valor', reais(Number(pendente.valor))], ['Vencimento', dataBr(pendente.data_vencimento)], ['Pago em', dataBr(d.hoje)]], acao: { tipo: 'marcar_paga', id: pendente.id, descricao: pendente.descricao }, botao: 'Confirmar: paguei essa conta' },
          acoes: [abrirGastos],
        }
      }
      const linhas: string[] = []
      if (!cmd.categoria) linhas.push(cmd.descricao ? `Não reconheci a categoria: coloquei em Outros.` : 'Sem descrição: coloquei em Outros. Da próxima, fale o que foi, como "gastei 60 de gasolina".')
      if (pareceConserto(cmd.texto)) linhas.push('Se for conserto de um aparelho do estoque, some no custo dele em Gastos › Lançar gasto: assim o lucro da venda sai certo.')
      if (nao?.tipo === 'taxa_venda') linhas.push(nao.texto)
      const repetido = pareceRepetido({ valor: cmd.valor, categoria, descricao, data }, d.entrada.contasPagar)
      if (repetido) linhas.push(`Atenção: já tem ${reais(Number(repetido.valor))} em ${categoriaDoGasto(repetido)} no dia ${dataBr(repetido.data_pagamento!)} (${repetido.descricao}). Confere se não é o mesmo.`)
      const orc = d.orcamentos?.[categoria]
      if (orc) {
        const m = mesDe(data)
        const jaFoi = gastosDoMes(d.entrada.contasPagar, m).filter((g) => categoriaDoGasto(g) === categoria).reduce((t, g) => t + Math.round(Number(g.valor) * 100), 0) / 100
        const depois = jaFoi + cmd.valor
        if (depois > orc) linhas.push(`Com este, ${categoria} passa do orçamento de ${nomeMes(m, false)}: ${reais(depois)} de ${reais(orc)}.`)
      }
      return {
        texto: 'Confere antes de lançar o gasto (entra como já pago):',
        linhas: linhas.length ? linhas : undefined,
        confirmar: {
          titulo: 'Lançar gasto',
          campos: [['Valor', reais(cmd.valor)], ['Em quê', categoria], ['O que foi', descricao], ['Como pagou', rotuloForma(cmd.forma) ?? 'Não informado'], ['Data', `${dataBr(data)}/${data.slice(0, 4)}`]],
          acao: { tipo: 'gasto', valor: cmd.valor, categoria, descricao, forma: cmd.forma, data },
          botao: 'Confirmar gasto',
        },
        acoes: [abrirGastos],
      }
    }

    case 'proximas_cobrancas': {
      const lista = proximasCobrancas(d.entrada.contasPagar, d.hoje, 60)
      const acoes = [{ rotulo: 'Abrir Gastos', para: '/financeiro/gastos' }]
      if (lista.length === 0) return { texto: 'Nada para ser cobrado nos próximos 60 dias: nenhuma parcela, fixo ou gasto agendado em aberto.', acoes }
      const total = lista.reduce((t, c) => t + Math.round(Number(c.valor) * 100), 0) / 100
      const grupos = new Set(lista.map((c) => c.parcela_grupo).filter(Boolean) as string[])
      const linhas = lista.slice(0, 8).map((c) => `${dataBr(c.data_vencimento)} · ${c.descricao}: ${reais(Number(c.valor))}${c.cobranca_automatica ? ' (cobrado sozinho)' : ''}${c.data_vencimento < d.hoje ? ' (atrasada)' : ''}`)
      if (lista.length > 8) linhas.push(`E mais ${lista.length - 8}.`)
      for (const g of grupos) {
        const f = faltaDoParcelado(d.entrada.contasPagar, g)
        const nome = d.entrada.contasPagar.find((c) => c.parcela_grupo === g)?.descricao.replace(/\s*\(\d+\/\d+\)$/, '')
        if (nome && f.parcelas > 0) linhas.push(`${nome}: faltam ${f.parcelas} ${f.parcelas === 1 ? 'parcela' : 'parcelas'}, ${reais(f.valor)}.`)
      }
      return { texto: `Nos próximos 60 dias vão ser cobrados ${reais(total)} em ${lista.length} ${lista.length === 1 ? 'conta' : 'contas'}:`, linhas, acoes }
    }

    case 'onde_gasto': {
      const m = mesFalado(cmd.texto, d.hoje) ?? mesDe(d.hoje)
      const ranking = ondeMaisGasta(d.entrada.contasPagar, m)
      const acoes = [{ rotulo: 'Abrir Gastos', para: '/financeiro/gastos' }]
      if (ranking.length === 0) return { texto: `Nenhum gasto em ${nomeMes(m, false)} ainda.`, acoes }
      return {
        texto: `Onde mais foi dinheiro em ${nomeMes(m, false)}:`,
        linhas: ranking.map((l, i) => `${i + 1}. ${l.nome}: ${reais(l.total)} (${l.vezes} ${l.vezes === 1 ? 'vez' : 'vezes'})`),
        acoes,
      }
    }

    case 'quanto_gastei': {
      const m = mesFalado(cmd.texto, d.hoje) ?? mesDe(d.hoje)
      const r = resumoGastos(d.entrada.contasPagar, m, d.orcamentos ?? {}, vendasNoMes(d, m))
      const ant = resumoGastos(d.entrada.contasPagar, mesAnterior(m), d.orcamentos ?? {}, 0)
      const nome = nomeMes(m, false)
      const nomeAnt = nomeMes(mesAnterior(m), false)
      const acoes = [{ rotulo: 'Abrir Gastos', para: '/financeiro/gastos' }]
      if (cmd.categoria) {
        const l = r.categorias.find((x) => x.categoria === cmd.categoria)
        const la = ant.categorias.find((x) => x.categoria === cmd.categoria)
        const total = l?.total ?? 0
        const itens = gastosDoMes(d.entrada.contasPagar, m).filter((g) => categoriaDoGasto(g) === cmd.categoria)
        const linhas = itens.slice(0, 6).map((g) => `${dataBr(g.data_pagamento!)} · ${g.descricao} · ${reais(Number(g.valor))}`)
        if (itens.length > 6) linhas.push(`e mais ${plural(itens.length - 6, 'lançamento', 'lançamentos')}.`)
        const partes = [`Em ${nome} você gastou ${reais(total)} com ${cmd.categoria}${itens.length ? ` (${plural(itens.length, 'lançamento', 'lançamentos')})` : ''}.`]
        if (l?.orcamento) partes.push(`É ${Math.round((l.uso ?? 0) * 100)}% do orçamento de ${reais(l.orcamento)}${l.nivel === 'passou' ? ': passou' : ''}.`)
        partes.push(`Em ${nomeAnt}: ${reais(la?.total ?? 0)}.`)
        return {
          texto: partes.join(' '),
          cartoes: [
            { rotulo: `${cmd.categoria} em ${nome}`, valor: reais(total), tom: l?.nivel === 'passou' ? 'ruim' : l?.nivel === 'perto' ? 'alerta' : 'neutro' },
            { rotulo: nomeAnt.charAt(0).toUpperCase() + nomeAnt.slice(1), valor: reais(la?.total ?? 0), tom: 'neutro' },
          ],
          linhas: linhas.length ? linhas : undefined,
          acoes,
        }
      }
      if (!r.quantidade) return { texto: `Nenhum gasto lançado em ${nome}.${ant.total ? ` Em ${nomeAnt} foram ${reais(ant.total)}.` : ''}`, acoes }
      const comp = ant.total === 0 ? `Em ${nomeAnt} não teve gasto lançado.` : r.diferenca === 0 ? `Igual a ${nomeAnt}.` : `${reais(Math.abs(r.diferenca))} a ${r.diferenca > 0 ? 'mais' : 'menos'} que ${nomeAnt}.`
      const conta = r.custoPorVenda !== null ? ` Custo por venda: ${reais(r.custoPorVenda)} (${reais(r.total)} ÷ ${plural(r.vendas, 'venda', 'vendas')}).` : ''
      const passou = r.categorias.filter((l) => l.nivel === 'passou')
      return {
        texto: `Em ${nome} os gastos somam ${reais(r.total)} em ${plural(r.quantidade, 'lançamento', 'lançamentos')}. ${comp}${conta}`,
        urgentes: passou.length ? passou.map((l) => `${l.categoria} passou do orçamento: ${reais(l.total)} de ${reais(l.orcamento ?? 0)}.`) : undefined,
        cartoes: [
          { rotulo: `Gastos de ${nome}`, valor: reais(r.total), tom: r.diferenca > 0 && ant.total > 0 ? 'alerta' : 'neutro' },
          { rotulo: 'Custo por venda', valor: r.custoPorVenda !== null ? reais(r.custoPorVenda) : '—', detalhe: r.custoPorVenda !== null ? `${plural(r.vendas, 'venda', 'vendas')}` : 'sem venda no mês', tom: 'neutro' },
        ],
        grafico: { titulo: `Gastos de ${nome} por categoria`, barras: r.categorias.filter((l) => l.total > 0).map((l, i) => ({ rotulo: l.categoria, valor: l.total, destaque: i === 0 })), dinheiro: true },
        acoes,
      }
    }

    case 'mes_saudavel': {
      const s = mesSaudavel(d.entrada, mesDe(d.hoje), d.hoje, d.lucroMinimo ?? null)
      const nome = nomeMes(s.mes, false)
      const aps = (n: number | null) => (n === null ? '' : plural(n, 'aparelho', 'aparelhos'))
      const precisa = `Para ${nome} fechar saudável você precisa tirar ${reais(s.precisaLucrar)} de lucro nas vendas: ${reais(s.gastoDoMes)} de gastos + ${reais(s.lucroDesejado)} de lucro para você${s.usouMeta ? ' (sua meta)' : ''}.`
      const feito = s.falta > 0
        ? `Já tirou ${reais(s.lucroFeito)} (${aps(s.aparelhosVendidos)}): falta ${reais(s.falta)}${s.faltaAparelhos ? `, cerca de ${aps(s.faltaAparelhos)}` : ''}${s.diasRestantes > 0 ? ` em ${plural(s.diasRestantes, 'dia', 'dias')}` : ''}.`
        : `Já tirou ${reais(s.lucroFeito)} (${aps(s.aparelhosVendidos)}): meta batida.`
      const tirar = `Dá para tirar para você agora: ${reais(s.podeTirar)}${s.pctPessoal !== null ? ` (${s.pctPessoal}% do lucro que sobrou depois dos gastos)` : ''}${s.retiradasDoMes > 0 ? `, já descontados ${reais(s.retiradasDoMes)} que você tirou no mês` : ''}.`
      const linhas = [
        s.usouMedia ? `Gastos: usei a média dos 3 meses anteriores (${reais(s.mediaAnterior ?? 0)}), maior que o lançado até agora.` : `Gastos: ${reais(s.gastosPagos)} pagos + ${reais(s.aPagar)} que ainda vencem no mês.`,
        s.lucroPorAparelho !== null ? `Lucro por aparelho: ${reais(s.lucroPorAparelho)}${s.fonteMargem === 'vendas' ? ' (margem média dos últimos 90 dias' : ' (lucro mínimo dos Ajustes'}${s.reservaPorAparelho > 0 ? `, menos ${reais(s.reservaPorAparelho)} da reserva de garantia)` : ')'}. Empate: ${aps(s.aparelhosEmpate)}.` : 'Sem venda nos últimos 90 dias e sem lucro mínimo nos Ajustes: não dá para contar aparelhos ainda.',
      ]
      if (!s.usouMeta) linhas.push('Sem meta de lucro em Ajustes: usei a regra de loja saudável (sobrar pelo menos o mesmo valor dos gastos).')
      if (s.projecao !== null) linhas.push(`No ritmo de hoje o mês fecha com ${reais(s.projecao)} de lucro nas vendas: ${s.projecao >= s.precisaLucrar ? 'na meta' : 'abaixo da meta'}.`)
      if (s.pesoDosGastos !== null && s.pesoDosGastos > 0.5) linhas.push(`Os gastos levam ${Math.round(s.pesoDosGastos * 100)}% do lucro das vendas: acima do saudável (até 50%).`)
      return {
        texto: cmd.pessoal ? `${tirar} ${precisa}` : `${precisa} ${feito} ${tirar}`,
        cartoes: [
          { rotulo: 'Precisa tirar', valor: reais(s.precisaLucrar), detalhe: s.aparelhosParaMeta !== null ? aps(s.aparelhosParaMeta) : undefined, tom: 'neutro' },
          { rotulo: 'Já tirou', valor: reais(s.lucroFeito), detalhe: aps(s.aparelhosVendidos), tom: s.situacao === 'saudavel' ? 'bom' : s.situacao === 'contas_pagas' ? 'alerta' : 'ruim' },
          { rotulo: 'Pode tirar pra você', valor: reais(s.podeTirar), tom: 'neutro' },
        ],
        linhas,
        acoes: [{ rotulo: 'Abrir Gastos', para: '/financeiro/gastos' }],
      }
    }

    case 'retirada': {
      if (cmd.valor === null) return { texto: 'Quanto vai tirar? Fale assim: tira 500 pra mim.' }
      const caixa = caixaAtual(d.entrada, d.hoje)
      const linhas: string[] = []
      if (caixa) {
        const depois = caixa.saldo.toNumber() - cmd.valor
        linhas.push(`O caixa fica em ${reais(depois)}.`)
        if (depois < 0) linhas.push('Atenção: o caixa fica negativo.')
      }
      return {
        texto: 'Confere antes de registrar a retirada (sai do caixa, não é despesa da loja):',
        linhas: linhas.length ? linhas : undefined,
        confirmar: { titulo: 'Registrar retirada', campos: [['Valor', reais(cmd.valor)], ['Motivo', cmd.motivo ?? 'Retirada'], ['Data', dataBr(d.hoje)]], acao: { tipo: 'retirada', valor: cmd.valor, descricao: cmd.motivo }, botao: 'Confirmar retirada' },
      }
    }

    case 'mudar_preco': {
      const a = (d.anuncios ?? []).find((x) => x.codigo === cmd.codigo && x.status !== 'vendido')
      const acoes = [{ rotulo: 'Abrir a Loja', para: '/estoque/vitrine' }]
      if (!a) return { texto: `Não achei o anúncio ${cmd.codigo} à venda.`, acoes }
      if (cmd.preco === null) return { texto: `Por quanto? Fale assim: muda o preço do ${cmd.codigo} para 5.290.`, acoes }
      const aparelho = d.entrada.aparelhos.find((x) => x.id === a.aparelho_id)
      const linhas: string[] = []
      const campos: [string, string][] = [['Anúncio', `${a.codigo} · ${nomeDoAnuncio(a)}`], ['Preço atual', a.preco_centavos ? reais(a.preco_centavos / 100) : 'sem preço'], ['Preço novo', reais(cmd.preco)]]
      if (aparelho && !custoTotalAparelho(aparelho).isZero()) {
        const lucro = cmd.preco * 0.97 - custoTotalAparelho(aparelho).toNumber()
        campos.push(['Lucro no preço novo', reais(Math.round(lucro * 100) / 100)])
        if (lucro < (d.lucroMinimo ?? 250)) linhas.push(`Fica abaixo do seu lucro mínimo de ${reais0(d.lucroMinimo ?? 250)}.`)
      }
      return { texto: 'Confere antes de mudar o preço na Loja:', linhas: linhas.length ? linhas : undefined, confirmar: { titulo: 'Mudar o preço do anúncio', campos, acao: { tipo: 'preco', id: a.id, codigo: a.codigo, centavos: Math.round(cmd.preco * 100) }, botao: 'Confirmar preço' }, acoes }
    }

    case 'mensagem_anuncio': {
      const { anuncio, varios } = acharAnuncio(d, cmd.termo)
      if (!anuncio) {
        if (varios || !cmd.termo) return { texto: 'De qual anúncio? Fale o código, por exemplo: escreve uma mensagem do A10.', acoes: [{ rotulo: 'Abrir a Loja', para: '/estoque/vitrine' }] }
        const [slug, cap] = cmd.termo.split('|')
        const nome = /^[A-Z]\d/.test(cmd.termo) ? cmd.termo : `${MODELOS_APPLE.find((m) => m.slug === slug)?.nome ?? slug}${cap ? ` ${gb(Number(cap))}` : ''}`
        return { texto: `Não achei anúncio do ${nome} na Loja.`, acoes: [{ rotulo: 'Abrir a Loja', para: '/estoque/vitrine' }] }
      }
      const texto = mensagemAnuncio(anuncio, cmd.variacao ?? 0)
      return {
        texto: `Mensagem do ${anuncio.codigo}, no seu jeito:`,
        mensagem: { texto, whatsapp: linkWhatsapp(texto) },
        linhas: [anuncio.preco_centavos ? 'Se quiser outra versão, fale "outra".' : 'Esse anúncio ainda está sem preço.'],
        falar: 'Mensagem pronta. Toque em copiar ou abrir no WhatsApp.',
      }
    }

    case 'mensagem_cobranca': {
      const achadas = acharContas(d.entrada.contasReceber, cmd.termo)
      if (!achadas.length) return { texto: `Não achei nada pendente de "${cmd.termo}" em A receber.`, acoes: [{ rotulo: 'Abrir contas a receber', para: '/financeiro/receber' }] }
      const atrasada = achadas.find((c) => c.data_vencimento < d.hoje) ?? achadas[0]!
      const texto = mensagemCobranca(atrasada, d.hoje, cmd.variacao ?? 0)
      return {
        texto: `Lembrete para ${atrasada.cliente_nome ?? 'o cliente'}:`,
        mensagem: { texto, whatsapp: linkWhatsapp(texto, atrasada.cliente_contato) },
        linhas: ['Se quiser outra versão, fale "outra".'],
        falar: 'Lembrete pronto. Toque em copiar ou abrir no WhatsApp.',
      }
    }

    default: {
      const dito = 'texto' in cmd && typeof (cmd as { texto?: unknown }).texto === 'string' ? (cmd as { texto: string }).texto : ''
      const parecidos = exemplosParecidos(dito)
      return {
        texto: 'Não entendi essa. Toque num destes ou fale do mesmo jeito:',
        linhas: ['Dica: diga o assunto e o detalhe. "Lucro do mês", "Tem iPhone 13 de 128?", "Muda o preço do A10 para 5.290", "Cobra o Carlos".'],
        proximos: parecidos,
        falar: `Não entendi. Tente assim: ${parecidos[0] ?? 'quanto lucrei esse mês'}`,
      }
    }
  }
}
