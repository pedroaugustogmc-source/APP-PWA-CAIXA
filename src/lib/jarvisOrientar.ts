import { caixaAtual, dinheiroParado, divisaoDoLucro, resumoDoMes } from './resumoFinanceiro'
import { periodoMesAtual } from './dashboard'
import { acharMercado, DIAS_LEITURA_ANTIGA } from './precoInteligente'
import { custoTotalAparelho, diasEntre } from './calculations'
import { nomeDoModelo, seriesDeMercado } from './mercadoHistorico'
import { retornoPorModelo } from './jarvisInvest'
import { entradaComprar, previsao, type AcaoJarvis, type DadosJarvis } from './jarvisRespostas'

// O JARVIS orienta como um consultor (pedido do Pedro, 25/12/2026: "me oriente baseado no mercado, nas tarefas
// agendadas, sincronizado com a plataforma, com a atualidade"). A regra do projeto: no máximo 3 ações por
// dia, na ordem do que mais mexe no lucro, cada uma com o porquê e o botão para a tela certa. A ordem segue
// a prioridade do Pedro: 1) proteger o capital, 2) a verdade com o cliente, 3) lucro e giro.

export interface PassoJarvis {
  id: string
  /** O que fazer, começando por verbo. */
  titulo: string
  /** Por quê, com o número que essa ação mexe. */
  porque: string
  /** Peso para ordenar (maior primeiro). */
  impacto: number
  /** Leva para a tela certa. */
  acao?: AcaoJarvis
  /** Ou pergunta isto ao JARVIS (ele monta a mensagem, a conta ou o "Confirmar"). */
  pergunta?: string
}

export interface Orientacao {
  passos: PassoJarvis[]
  /** Quantas ações ficaram para depois (para não passar de 3 por dia). */
  depois: number
  /** Mercado (Tabela Semanal) e época do ano. */
  contexto: string[]
}

export const MAXIMO_PASSOS = 3
const DIAS_PARADO = 15
const reais0 = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0, minimumFractionDigits: 0 }).replace(/\u00a0/g, ' ')
const dataBr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
const gb = (n: number) => (n >= 1024 ? `${n / 1024} TB` : `${n} GB`)
const pct = (f: number) => `${(Math.round(f * 1000) / 10).toLocaleString('pt-BR')}%`
const primeiroNome = (s: string) => s.trim().split(/\s+/)[0] ?? s
const arred50 = (v: number) => Math.round(v / 50) * 50
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

/** Datas do comércio no Brasil que mexem na procura por celular (calendário fixo, sem previsão de número). */
export function epocaDoAno(hoje: string): string | null {
  const m = Number(hoje.slice(5, 7))
  const d = Number(hoje.slice(8, 10))
  const md = m * 100 + d
  if (md >= 1220) return 'Fim de ano: o 13º e o dinheiro de presente ainda circulam até a primeira semana de janeiro. Bom momento para girar o que está parado.'
  if (md <= 120) return 'Começo de ano: IPVA, IPTU e material escolar apertam o bolso de muita gente. Prefira aparelhos de entrada (iPhone 13 e 14): menos capital por aparelho e giro mais rápido.'
  if (md >= 301 && md <= 315) return 'Dia do Consumidor em 15/03: muita loja anuncia oferta. Mostre o preço à vista e o parcelamento real, sem promoção falsa.'
  if (md >= 420 && md <= 510) return 'Dia das Mães (2º domingo de maio): a procura por presente sobe nas duas semanas antes. Tenha estoque pronto.'
  if (md >= 525 && md <= 612) return 'Dia dos Namorados em 12/06: a procura por presente sobe nas semanas antes. Tenha estoque e fotos prontos.'
  if (md >= 725 && md <= 809) return 'Dia dos Pais (2º domingo de agosto): a procura por presente sobe nas semanas antes.'
  if (md >= 815 && md <= 920) return 'Época de iPhone novo: os modelos mais novos costumam cair de preço depois do lançamento. Venda antes e compre depois.'
  if (md >= 921 && md <= 1012) return 'Dia das Crianças em 12/10: a procura por presente sobe nas semanas antes.'
  if (m === 11) return 'Black Friday (última sexta de novembro) e 13º: procura alta. Preço real e parcelamento claro, sem desconto que coma a margem.'
  if (m === 12) return 'Natal e 13º: a melhor época do ano para vender. Tenha estoque de 13 e 14 e responda rápido no WhatsApp.'
  return null
}

/** O que a Tabela Semanal mostra de novo: quem subiu ou caiu R$ 100 ou mais na última leitura. */
export function linhasDeMercado(d: DadosJarvis, maximo = 3): string[] {
  const series = [...seriesDeMercado(d.historico ?? []).values()]
  const linhas: string[] = []
  // As medianas do histórico estão em centavos.
  const recentes = series.filter((s) => s.delta !== null && Math.abs(s.delta) >= 10_000 && diasEntre(s.lidoEm, d.hoje) <= DIAS_LEITURA_ANTIGA)
  recentes.sort((a, b) => Math.abs(b.delta!) - Math.abs(a.delta!))
  for (const s of recentes.slice(0, maximo)) {
    linhas.push(`${s.nome} ${s.delta! > 0 ? 'subiu' : 'caiu'} ${reais0(Math.abs(s.delta!) / 100)} na Tabela Semanal de ${dataBr(s.lidoEm)} (${reais0(s.anterior! / 100)} → ${reais0(s.atual / 100)}).`)
  }
  return linhas
}

/** Data da leitura mais nova da Tabela Semanal (null sem tabela). */
export function ultimaLeitura(d: DadosJarvis): string | null {
  const datas = [...d.precos.map((p) => p.lido_em), ...(d.historico ?? []).map((h) => h.lido_em)].filter(Boolean).sort()
  return datas.at(-1) ?? null
}

export function orientar(d: DadosJarvis): Orientacao {
  const passos: PassoJarvis[] = []
  const caixa = caixaAtual(d.entrada, d.hoje)
  const prev = previsao(d)
  const pagarAtrasadas = d.entrada.contasPagar.filter((c) => c.status === 'pendente' && c.data_vencimento < d.hoje).sort((a, b) => a.data_vencimento.localeCompare(b.data_vencimento))
  const pagarHoje = d.entrada.contasPagar.filter((c) => c.status === 'pendente' && c.data_vencimento === d.hoje)
  const receberAtrasadas = d.entrada.contasReceber.filter((c) => c.status === 'pendente' && c.data_vencimento < d.hoje).sort((a, b) => a.data_vencimento.localeCompare(b.data_vencimento))

  // 1) Capital: sem caixa informado não há conta de compra; caixa que fica negativo segura as compras.
  if (!caixa) {
    passos.push({
      id: 'caixa',
      titulo: 'Informe o caixa de hoje no Resumo',
      porque: 'Sem o caixa eu não consigo dizer quanto dá para gastar nem aplicar a sua regra dos 30% por aparelho.',
      impacto: 95,
      acao: { rotulo: 'Abrir o Resumo', para: '/financeiro/resumo' },
    })
  } else if (prev && prev.p.menorSemVender.saldo < 0) {
    passos.push({
      id: 'caixa-negativo',
      titulo: 'Segure as compras por enquanto',
      porque: `Sem vender nada, o caixa fica em ${reais0(prev.p.menorSemVender.saldo)} no dia ${dataBr(prev.p.menorSemVender.dia)}. Venda antes de comprar.`,
      impacto: 100,
      acao: { rotulo: 'Ver previsão', para: '/financeiro/resumo#previsao' },
    })
  }

  for (const r of d.repasses.slice(0, 1)) {
    passos.push({
      id: `repasse-${r.codigo}`,
      titulo: `Repasse ${reais0(r.valor)} a ${primeiroNome(r.dono)} (${r.codigo})`,
      porque: `O prazo é ${dataBr(r.ate)}. Repasse em dia é o que faz o dono voltar e indicar a consignação.`,
      impacto: r.ate <= d.hoje ? 97 : 92,
      acao: { rotulo: 'Abrir Consignados', para: '/estoque/consignados' },
    })
  }

  // Prazo de consignado vencendo (o aviso de 3 dias antes): renovar, baixar o preço ou devolver.
  const prazoConsignado = d.avisos.find((a) => a.link === '/estoque/consignados' && /prazo da consigna/i.test(a.titulo))
  if (prazoConsignado) {
    passos.push({
      id: 'consignado-prazo',
      titulo: 'Resolva o prazo do consignado: renove, baixe o preço ou devolva',
      porque: `${prazoConsignado.titulo}. Combine com o dono antes do prazo para não ficar com o aparelho parado.`,
      impacto: prazoConsignado.nivel === 'urgente' ? 86 : 74,
      acao: { rotulo: 'Abrir Consignados', para: '/estoque/consignados' },
    })
  }

  if (pagarAtrasadas.length) {
    const total = pagarAtrasadas.reduce((t, c) => t + Number(c.valor), 0)
    const a = pagarAtrasadas[0]!
    passos.push({
      id: 'pagar-atrasadas',
      titulo: pagarAtrasadas.length === 1 ? `Pague ${a.descricao} (${reais0(total)})` : `Pague as ${pagarAtrasadas.length} contas atrasadas (${reais0(total)})`,
      porque: `A mais antiga venceu em ${dataBr(a.data_vencimento)}. Conta atrasada vira juros e tira do lucro.`,
      impacto: 90,
      acao: { rotulo: 'Abrir A pagar', para: '/financeiro/pagar' },
    })
  } else if (pagarHoje.length) {
    const total = pagarHoje.reduce((t, c) => t + Number(c.valor), 0)
    passos.push({
      id: 'pagar-hoje',
      titulo: pagarHoje.length === 1 ? `Pague hoje: ${pagarHoje[0]!.descricao} (${reais0(total)})` : `Pague hoje ${pagarHoje.length} contas (${reais0(total)})`,
      porque: 'Vence hoje. Pagando no dia, não entra juros.',
      impacto: 80,
      acao: { rotulo: 'Abrir A pagar', para: '/financeiro/pagar' },
    })
  }

  if (receberAtrasadas.length) {
    const c = receberAtrasadas[0]!
    const quem = (c.cliente_nome || c.descricao || 'o cliente').trim()
    const total = receberAtrasadas.reduce((t, x) => t + Number(x.valor), 0)
    passos.push({
      id: 'receber-atrasado',
      titulo: `Cobre ${primeiroNome(quem)}: ${reais0(Number(c.valor))} desde ${dataBr(c.data_vencimento)}`,
      porque: receberAtrasadas.length > 1 ? `São ${reais0(total)} atrasados fora do caixa em ${plural(receberAtrasadas.length, 'conta', 'contas')}. Eu escrevo a mensagem.` : 'Dinheiro atrasado está fora do caixa. Eu escrevo a mensagem para você mandar.',
      impacto: 88,
      pergunta: `cobra o ${primeiroNome(quem)}`,
    })
  }

  // 2) Mercado atual (Tabela Semanal) x anúncios: acima do mercado não vende; abaixo do lucro mínimo não baixa.
  const lucroMinimo = d.lucroMinimo ?? 250
  const series = seriesDeMercado(d.historico ?? [])
  const custoPorAparelho = new Map(d.entrada.aparelhos.map((a) => [a.id, custoTotalAparelho(a).toNumber()]))
  const avaliados = new Set<string>()
  const acimaDoMercado: PassoJarvis[] = []
  for (const an of d.anuncios ?? []) {
    if (an.status !== 'disponivel' || an.condicao === 'lacrado' || !an.preco_centavos) continue
    const m = acharMercado(d.precos, an.modelo_slug, an.capacidade_gb)
    if (!m || diasEntre(m.lido_em, d.hoje) > DIAS_LEITURA_ANTIGA) continue
    const preco = an.preco_centavos / 100
    const mercado = m.mediana_centavos / 100
    const diferenca = preco - mercado
    if (diferenca < 150 || preco < mercado * 1.06) continue
    const custo = an.aparelho_id ? custoPorAparelho.get(an.aparelho_id) ?? 0 : 0
    const nome = nomeDoModelo(an.modelo_slug, an.capacidade_gb)
    const serie = series.get(`${an.modelo_slug}|${an.capacidade_gb}`)
    const mudou = serie?.delta && serie.delta < 0 && serie.lidoAntes ? `, caiu ${reais0(Math.abs(serie.delta) / 100)} desde ${dataBr(serie.lidoAntes)}` : ''
    const piso = custo > 0 ? custo / 0.97 + lucroMinimo : 0
    const sugerido = Math.max(arred50(mercado), Math.ceil(piso / 50) * 50)
    if (an.aparelho_id) avaliados.add(an.aparelho_id)
    if (sugerido < preco - 50) {
      acimaDoMercado.push({
        id: `preco-${an.codigo}`,
        titulo: `Baixe o ${an.codigo} para ${reais0(sugerido)}`,
        porque: `${nome}: mercado de Imperatriz em ${reais0(mercado)} (Tabela Semanal de ${dataBr(m.lido_em)}${mudou}). O seu está ${reais0(diferenca)} acima e ainda fica com o lucro mínimo de ${reais0(lucroMinimo)}.`,
        impacto: 70 + Math.min(10, diferenca / 100),
        pergunta: `muda o preço do ${an.codigo} para ${sugerido}`,
      })
    } else {
      acimaDoMercado.push({
        id: `mostrar-${an.codigo}`,
        titulo: `Mostre o ${an.codigo} em story e vídeo hoje`,
        porque: `${nome} está ${reais0(diferenca)} acima do mercado (${reais0(mercado)}), mas baixar mais come o seu lucro mínimo. Ganhe pela prova: IMEI, bateria e Face ID em vídeo.`,
        impacto: 55,
        acao: { rotulo: 'Abrir o anúncio', para: `/estoque/vitrine/${an.id}` },
      })
    }
  }
  passos.push(...acimaDoMercado.sort((a, b) => b.impacto - a.impacto).slice(0, 2))

  // 3) Giro: aparelho parado prende capital.
  const parado = dinheiroParado(d.entrada.aparelhos, caixa, d.hoje)
  const anuncioDoAparelho = new Map((d.anuncios ?? []).filter((a) => a.aparelho_id).map((a) => [a.aparelho_id!, a]))
  const parados = parado.itens.filter((i) => i.dias >= DIAS_PARADO && !avaliados.has(i.id)).sort((a, b) => b.dias - a.dias)
  if (parados.length) {
    const p = parados[0]!
    const an = anuncioDoAparelho.get(p.id)
    passos.push({
      id: `parado-${p.id}`,
      titulo: `Gire ${an ? `o ${an.codigo}` : p.nome}: ${p.dias} dias parado`,
      porque: `${reais0(p.custo.toNumber())} presos nele${parados.length > 1 ? ` (e mais ${plural(parados.length - 1, 'aparelho', 'aparelhos')} com ${DIAS_PARADO}+ dias)` : ''}. Giro rápido rende mais que margem alta: story hoje e, se não sair na semana, revise o preço.`,
      impacto: 60 + Math.min(12, p.dias / 3),
      acao: an ? { rotulo: 'Abrir o anúncio', para: `/estoque/vitrine/${an.id}` } : { rotulo: 'Abrir o estoque', para: '/estoque' },
    })
  }

  // 4) Loja: rascunho não aparece para o cliente.
  const rascunhos = (d.anuncios ?? []).filter((a) => a.status === 'rascunho')
  if (rascunhos.length) {
    const semPreco = rascunhos.filter((a) => !a.preco_centavos).length
    passos.push({
      id: 'rascunhos',
      titulo: `Termine ${plural(rascunhos.length, 'rascunho', 'rascunhos')} da Loja`,
      porque: `Aparelho que não aparece não vende.${semPreco ? ` ${plural(semPreco, 'está', 'estão')} sem preço.` : ''} Fotos e preço, e ele entra na vitrine.`,
      impacto: 50,
      acao: { rotulo: 'Abrir a Loja', para: '/estoque/vitrine' },
    })
  }

  // 5) Compra: só com o capital protegido (sem conta atrasada e sem caixa negativo).
  const tabela = ultimaLeitura(d)
  const tabelaVelha = !tabela || diasEntre(tabela, d.hoje) > 8
  if (caixa && prev && prev.p.menorSemVender.saldo >= 0 && !pagarAtrasadas.length) {
    const melhor = retornoPorModelo(entradaComprar(d)).find((s) => !s.foraDoCaixa && s.nivel !== 'alto')
    if (melhor && prev.p.podeGastar >= melhor.compra) {
      passos.push({
        id: `comprar-${melhor.chave}`,
        titulo: `Procure um ${melhor.modelo.nome} ${gb(melhor.capacidadeGb)} até ${reais0(melhor.teto)}`,
        porque: `Melhor retorno agora: ${pct(melhor.retornoMes)} ao mês, gira em ${melhor.dias} dias. Dá para gastar ${reais0(prev.p.podeGastar)} hoje.${tabelaVelha ? ' Confira 2 ou 3 anúncios reais antes de fechar.' : ''}`,
        impacto: 58,
        acao: { rotulo: 'Ver Investimentos', para: '/financeiro/investimentos#comprar' },
      })
    }
  }

  // 6) Tarefas agendadas: Tabela Semanal em dia e a prestação de contas de domingo.
  if (tabelaVelha) {
    passos.push({
      id: 'tabela',
      titulo: 'Atualize a Tabela Semanal de preços',
      porque: tabela ? `A última leitura é de ${dataBr(tabela)}. Com preço velho, a conta de compra e de venda pode errar.` : 'Ainda não tem leitura de preço. Sem ela eu calculo só pelas suas vendas.',
      impacto: 45,
      acao: { rotulo: 'Preços de mercado', para: '/estoque/vitrine/ajustes#precos-mercado' },
    })
  }
  if (new Date(`${d.hoje}T12:00:00Z`).getUTCDay() === 0) {
    passos.push({
      id: 'domingo',
      titulo: 'Faça a prestação de contas da semana',
      porque: 'Domingo é o dia: o lembrete das 20h45 pede os números na conversa Dinheiro. Leva 2 minutos e mostra o lucro real.',
      impacto: 48,
    })
  }

  // 7) Divisão do lucro: sem ela o lucro do mês não tem destino definido.
  const mes = resumoDoMes(d.entrada, periodoMesAtual(d.hoje))
  if (mes.lucroLiquido.greaterThan(0) && !divisaoDoLucro(mes.lucroLiquido, d.entrada.config)) {
    passos.push({
      id: 'divisao',
      titulo: 'Defina a divisão do lucro do mês',
      porque: `Já são ${reais0(mes.lucroLiquido.toNumber())} de lucro líquido. Veja quanto é o seu salário e quanto volta para a loja.`,
      impacto: 30,
      acao: { rotulo: 'Abrir o Resumo', para: '/financeiro/resumo' },
    })
  }

  passos.sort((a, b) => b.impacto - a.impacto)
  const contexto: string[] = []
  const epoca = epocaDoAno(d.hoje)
  if (epoca) contexto.push(epoca)
  contexto.push(...linhasDeMercado(d, 2))
  if (tabela && !tabelaVelha && contexto.length < 3) contexto.push(`Preços pela Tabela Semanal de ${dataBr(tabela)}.`)
  return { passos: passos.slice(0, MAXIMO_PASSOS), depois: Math.max(0, passos.length - MAXIMO_PASSOS), contexto }
}
