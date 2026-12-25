import { kpiLucro, kpiReceitaTotal, periodoMesAnterior, periodoMesAtual, periodoSemanaAtual, vendasNoPeriodo, type PeriodoFiltro } from './dashboard'
import { caixaAtual, dinheiroParado, LIMITE_POR_APARELHO_PCT, reservaGarantia, type EntradaFinanceiro } from './resumoFinanceiro'
import { previsaoCaixa, somarDias, type AparelhoPrevisto, type RepassePendente } from './previsaoCaixa'
import { acharMercado, DIAS_LEITURA_ANTIGA, type PrecoMercado } from './precoInteligente'
import { buscar, type ItemBusca } from './buscaUniversal'
import { modeloDoCatalogo } from './imeiCamera'
import { custoTotalAparelho, diasEntre } from './calculations'
import { EXEMPLOS_JARVIS, type Comando, type Periodo, type QuandoConta, type RascunhoCadastro } from './jarvisFala'
import type { ModeloApple } from '../loja/lib/catalogo-apple'
import type { Aparelho } from '../types/domain'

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

function previsao(d: DadosJarvis) {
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

/** A resposta para cada comando. */
export function responder(cmd: Comando, d: DadosJarvis): RespostaJarvis {
  switch (cmd.tipo) {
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
      return { texto, linhas, acoes }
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
      const acoes = [{ rotulo: 'Ver previsão', para: '/financeiro/resumo#previsao' }, { rotulo: 'O que comprar agora', para: '/estoque/o-que-comprar' }]
      if (!r) return { texto: 'Para eu calcular, informe quanto você tinha no caixa no Resumo do financeiro.', acoes: [{ rotulo: 'Abrir o Resumo', para: '/financeiro/resumo' }] }
      const { p, limite } = r
      const linhas: string[] = []
      if (limite !== null && p.podeGastar > limite) linhas.push(`Num aparelho só, sua regra dos ${LIMITE_POR_APARELHO_PCT}% deixa até ${reais0(limite)}.`)
      if (p.reserva > 0) linhas.push(`Já deixei de fora ${reais0(p.reserva)} da reserva de garantia.`)
      if (p.menorSemVender.saldo < 0) linhas.push(`Atenção: sem vender nada, o caixa fica negativo em ${dataBr(p.menorSemVender.dia)} (${reais0(p.menorSemVender.saldo)}).`)
      else linhas.push(`Sem vender nada, o caixa termina ${dataBr(p.ate)} com ${reais0(p.fimSemVender)}.`)
      const texto = p.podeGastar > 0 ? `Dá para comprar hoje até ${reais0(p.podeGastar)} sem faltar para as contas dos próximos 30 dias.` : 'Hoje não dá para comprar sem apertar as contas dos próximos 30 dias.'
      return { texto, linhas, acoes }
    }

    case 'estoque': {
      const caixa = caixaAtual(d.entrada, d.hoje)
      const parado = dinheiroParado(d.entrada.aparelhos, caixa, d.hoje)
      const consignados = d.entrada.aparelhos.filter((a) => emEstoque(a) && custoTotalAparelho(a).isZero()).length
      const acoes = [{ rotulo: 'Abrir estoque', para: '/estoque/aparelhos' }]
      if (!parado.quantidade && !consignados) return { texto: 'O estoque está vazio.', acoes: [...acoes, { rotulo: 'O que comprar agora', para: '/estoque/o-que-comprar' }] }
      const linhas = parado.itens.slice(0, 3).map((i) => `${i.nome} · ${plural(i.dias, 'dia', 'dias')} · ${reais0(i.custo.toNumber())}`)
      if (consignados) linhas.push(`Mais ${plural(consignados, 'consignado', 'consignados')} (de terceiros, sem custo seu).`)
      return {
        texto: `Você tem ${plural(parado.quantidade, 'aparelho', 'aparelhos')} seus no estoque, ${reais0(parado.total.toNumber())} de custo, em média ${plural(parado.mediaDias, 'dia', 'dias')} parados.`,
        linhas,
        acoes,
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
          acoes: [{ rotulo: 'O que comprar agora', para: '/estoque/o-que-comprar' }],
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
      return { texto: m.linha, acoes: [...acoes, { rotulo: 'O que comprar agora', para: '/estoque/o-que-comprar' }] }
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
      const lista = (importantes.length ? importantes : d.avisos).slice(0, 5)
      return {
        texto: importantes.length ? `${plural(importantes.length, 'aviso pede', 'avisos pedem')} atenção.` : `${plural(d.avisos.length, 'aviso', 'avisos')}, nenhum urgente.`,
        linhas: lista.map((a) => `${a.nivel === 'urgente' ? 'Urgente: ' : ''}${a.titulo}`),
        acoes,
      }
    }

    case 'o_que_comprar':
      return { texto: 'Abrindo O que comprar agora: os modelos de melhor retorno, com o risco e até quanto pagar.', ir: { rotulo: 'O que comprar agora', para: '/estoque/o-que-comprar' } }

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

    default:
      return {
        texto: 'Não entendi. Tente assim:',
        linhas: EXEMPLOS_JARVIS.slice(0, 5),
        falar: 'Não entendi. Tente de outro jeito, por exemplo: quanto lucrei esse mês.',
      }
  }
}
