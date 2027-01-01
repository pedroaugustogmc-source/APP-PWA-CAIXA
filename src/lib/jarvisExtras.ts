// As 13 melhorias do JARVIS que o Pedro aprovou (25/12/2026). Roda antes dos comandos antigos:
// quando a pergunta não é daqui, devolve null e o resto do JARVIS responde como sempre.
import type { DadosJarvis, RespostaJarvis } from './jarvisRespostas'
import { entradaComprar } from './jarvisRespostas'
import { todasAsSugestoes, type Sugestao } from './oQueComprar'
import { caixaAtual } from './resumoFinanceiro'
import { margemDaVenda } from './dashboard'
import { tabelaParcelas } from '../loja/lib/dinheiro'
import type { Aparelho } from '../types/domain'

const reais = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\u00a0/g, ' ')
const reais0 = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0, minimumFractionDigits: 0 }).replace(/\u00a0/g, ' ')
const dataBr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
const utc = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10))
const dias = (de: string, ate: string) => Math.round((utc(ate.slice(0, 10)) - utc(de.slice(0, 10))) / 86_400_000)
const arred50 = (v: number) => Math.round(v / 50) * 50
const teto50 = (v: number) => Math.ceil(v / 50) * 50
const paraWhatsApp = (texto: string) => `https://wa.me/?text=${encodeURIComponent(texto)}`
const MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

export const limpar = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[?!]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(ei |oi |ok )?jarvis[ ,]*/, '')

/* ---------- Memória deste aparelho ---------- */

export interface Recomendacao {
  dia: string
  nome: string
  lucroEsperado: number
}

export interface Memoria {
  regras: string[]
  recomendacoes: Recomendacao[]
  /** Assinatura dos urgentes da última vez que o JARVIS foi aberto. */
  vistos: string[]
}

const CHAVE = 'phoneitz-jarvis-memoria'
export const memoriaVazia = (): Memoria => ({ regras: [], recomendacoes: [], vistos: [] })

export function lerMemoria(): Memoria {
  try {
    return { ...memoriaVazia(), ...(JSON.parse(localStorage.getItem(CHAVE) ?? '{}') as Partial<Memoria>) }
  } catch {
    return memoriaVazia()
  }
}

export function guardarMemoria(m: Memoria) {
  try {
    localStorage.setItem(CHAVE, JSON.stringify({ ...m, recomendacoes: m.recomendacoes.slice(-60) }))
  } catch {
    /* sem espaço: segue sem lembrar */
  }
}

/** "nunca sugira iPhone 16" bloqueia "iPhone 16", "16 Pro"... */
export function termoDaRegra(regra: string): string {
  return limpar(regra)
    .replace(/^(nunca|nao)\s+(me\s+)?(sugira|sugerir|sugere|recomende|recomendar|recomenda|indique|indicar|compre|comprar)\s+/, '')
    .replace(/^(o |a |um |uma )/, '')
    .trim()
}

export function bloqueado(texto: string, regras: string[]): boolean {
  const t = ` ${limpar(texto)} `
  return regras.some((r) => {
    const k = termoDaRegra(r)
    if (k.length < 2) return false
    return t.includes(` ${k} `) || t.includes(` ${k.replace(/^iphone /, 'iphone ')}`)
  })
}

/* ---------- Aparelhos e anúncios ---------- */

const custoDe = (a: Aparelho) => Number(a.custo_compra || 0) + (a.custos_extras ?? []).reduce((t, x) => t + Number(x.valor || 0), 0)
const nomeDe = (a: Aparelho) => (a.nome || a.modelo || 'Aparelho').trim()
const nomeDoSlug = (slug: string) =>
  slug
    .split('-')
    .map((p) => (p === 'iphone' ? 'iPhone' : p === 'se' ? 'SE' : p === 'pro' ? 'Pro' : p === 'max' ? 'Max' : p === 'plus' ? 'Plus' : p === 'mini' ? 'mini' : p.toUpperCase()))
    .join(' ')
const rotuloGb = (n: number) => (n >= 1024 ? `${n / 1024} TB` : `${n} GB`)

export interface Alvo {
  codigo: string | null
  nome: string
  custo: number | null
  preco: number | null
  status: string
  anuncio: NonNullable<DadosJarvis['anuncios']>[number] | null
}

/** Acha pelo código (A10) ou pelo nome do modelo. */
export function acharAlvo(d: DadosJarvis, pergunta: string): Alvo | null {
  const t = limpar(pergunta)
  const anuncios = (d.anuncios ?? []).filter((a) => a.status !== 'vendido')
  const aparelhos = d.entrada.aparelhos.filter((a) => a.status === 'em_estoque' || a.status === 'reservado')
  const codigo = /\ba ?(\d{2,3})\b/.exec(t)?.[1]
  let anuncio = codigo ? anuncios.find((a) => limpar(a.codigo) === `a${codigo}`) : undefined
  if (codigo && !anuncio) return null
  if (!anuncio) {
    const candidatos = anuncios.filter((a) => t.includes(limpar(nomeDoSlug(a.modelo_slug))))
    anuncio = candidatos.sort((a, b) => b.modelo_slug.length - a.modelo_slug.length)[0]
  }
  if (anuncio) {
    const ap = d.entrada.aparelhos.find((x) => x.id === anuncio.aparelho_id)
    return {
      codigo: anuncio.codigo,
      nome: `${nomeDoSlug(anuncio.modelo_slug)} ${rotuloGb(anuncio.capacidade_gb)}${anuncio.cor ? ` ${anuncio.cor}` : ''}`,
      custo: ap && Number(ap.custo_compra) > 0 ? custoDe(ap) : null,
      preco: anuncio.preco_centavos ? anuncio.preco_centavos / 100 : ap?.preco_sugerido ? Number(ap.preco_sugerido) : null,
      status: anuncio.status,
      anuncio,
    }
  }
  const ap = aparelhos
    .map((a) => ({ a, n: limpar(nomeDe(a)) }))
    .filter((x) => x.n && (t.includes(x.n) || t.includes(x.n.replace(/ (azul|preto|branco|dourado|prata|verde|roxo|rosa).*$/, ''))))
    .sort((x, y) => y.n.length - x.n.length)[0]?.a
  if (!ap) return null
  return { codigo: null, nome: nomeDe(ap), custo: Number(ap.custo_compra) > 0 ? custoDe(ap) : null, preco: ap.preco_sugerido ? Number(ap.preco_sugerido) : null, status: ap.status, anuncio: null }
}

/** Valores em reais citados na pergunta ("2.100", "2100", "R$ 2.100,50"), sem confundir com o modelo. */
export function valoresNaFrase(pergunta: string): number[] {
  const t = limpar(pergunta)
    .replace(/\biphone \d{1,2}( pro)?( max)?( plus)?( mini)?\b/g, ' ')
    .replace(/\ba ?\d{2,3}\b/g, ' ')
    .replace(/\b\d{2,4} ?(gb|tb)\b/g, ' ')
  return [...t.matchAll(/(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?/g)].map((m) => Number(m[1]!.replace(/\./g, '')) + (m[2] ? Number(`0.${m[2]}`) : 0)).filter((v) => v >= 20)
}

/* ---------- 2. Negociação ---------- */

function negociar(d: DadosJarvis, alvo: Alvo, oferta: number | null): RespostaJarvis {
  const minimo = d.lucroMinimo ?? 250
  if (alvo.custo === null) return { texto: `Não tenho o custo do ${alvo.nome}. Lance o custo no estoque para eu dizer o seu limite.` }
  const limite = teto50(alvo.custo + minimo)
  const conta = [`Custo: ${reais(alvo.custo)}`, `Lucro mínimo: ${reais(minimo)}`, `Seu limite no Pix: ${reais0(limite)}`, ...(alvo.preco ? [`Anunciado: ${reais0(alvo.preco)}`] : [])]
  if (oferta === null)
    return { texto: `Seu limite no ${alvo.nome} é ${reais0(limite)} no Pix. Abaixo disso, não feche.`, linhas: conta, falar: `Seu limite é ${reais0(limite)}.`, proximos: [`Ofereceram ${limite - 100} no ${alvo.codigo ?? alvo.nome}`] }
  const teto = alvo.preco && alvo.preco > limite ? alvo.preco : limite
  const lucro = oferta - alvo.custo
  if (oferta >= teto)
    return { texto: `Feche. Oferta de ${reais0(oferta)} dá ${reais0(lucro)} de lucro.`, linhas: conta, falar: 'Pode fechar.' }
  const contra = Math.max(limite, arred50((oferta + teto) / 2))
  if (oferta >= limite)
    return {
      texto: `Dá para fechar (lucro de ${reais0(lucro)}), mas tente ${reais0(contra)} primeiro.`,
      linhas: conta,
      falar: `Peça ${reais0(contra)}. Se não der, ${reais0(oferta)} ainda serve.`,
    }
  return {
    texto: `Não feche em ${reais0(oferta)}. Seu limite é ${reais0(limite)}. Responda com ${reais0(contra)}.`,
    linhas: [...conta, lucro < 0 ? `Nessa oferta você perde ${reais(-lucro)}` : `Nessa oferta sobra só ${reais(lucro)}`],
    falar: `Não feche. Peça ${reais0(contra)}.`,
  }
}

/* ---------- 6. Simulador "e se" ---------- */

function simularPreco(d: DadosJarvis, alvo: Alvo, novo: number): RespostaJarvis {
  const minimo = d.lucroMinimo ?? 250
  const linhas: string[] = []
  if (alvo.preco) linhas.push(`Preço hoje: ${reais0(alvo.preco)}`)
  linhas.push(`Preço simulado: ${reais0(novo)}`)
  if (alvo.custo === null) return { texto: `Sem o custo do ${alvo.nome} não dá para calcular o lucro.`, linhas }
  const antes = alvo.preco === null ? null : alvo.preco - alvo.custo
  const depois = novo - alvo.custo
  linhas.push(`Custo: ${reais(alvo.custo)}`, `Lucro no Pix: ${reais(depois)}${antes !== null ? ` (hoje ${reais(antes)})` : ''}`)
  return {
    texto:
      depois < 0
        ? `Nesse preço você perde ${reais0(-depois)} no ${alvo.nome}.`
        : depois < minimo
          ? `Sobra ${reais0(depois)}, abaixo do seu lucro mínimo de ${reais0(minimo)}.`
          : `Sobra ${reais0(depois)} no ${alvo.nome}. Dentro do seu mínimo.`,
    linhas,
  }
}

/* ---------- 7. Compras da semana ---------- */

export function comprasDaSemana(sugestoes: Sugestao[], caixa: number, minimo: number, regras: string[]) {
  const fora = sugestoes.filter((s) => bloqueado(s.modelo.nome, regras)).map((s) => s.modelo.nome)
  const bons = sugestoes
    .filter((s) => !bloqueado(s.modelo.nome, regras) && s.lucro >= minimo && s.nivel !== 'alto' && s.compra > 0 && s.compra <= caixa * 0.3)
    .sort((a, b) => b.retornoAjustado - a.retornoAjustado)
  const lista: { s: Sugestao; quantidade: number }[] = []
  let resto = caixa
  for (const s of bons) {
    if (lista.length >= 4) break
    // No máximo 2 do mesmo modelo por semana, e nunca mais de 30% do caixa nele.
    const q = Math.min(2, Math.floor(resto / s.compra), Math.max(1, Math.floor((caixa * 0.3) / s.compra)))
    if (q < 1) continue
    lista.push({ s, quantidade: q })
    resto = Math.round((resto - q * s.compra) * 100) / 100
  }
  return { lista, resto, fora: [...new Set(fora)] }
}

/* ---------- 9. Textos no jeito dele ---------- */

export function textosDoAparelho(d: DadosJarvis, alvo: Alvo): { legenda: string; direct: string } | null {
  const a = alvo.anuncio
  if (!a || !a.preco_centavos) return null
  const taxas = d.taxasBp ?? []
  const maior = taxas.length ? tabelaParcelas(a.preco_centavos, taxas).at(-1) : undefined
  const preco = reais0(a.preco_centavos / 100)
  const bateria = a.condicao === 'seminovo' && a.bateria_saude ? `bateria em ${a.bateria_saude}%` : a.condicao === 'lacrado' ? 'lacrado' : ''
  const cabeca = [nomeDoSlug(a.modelo_slug), rotuloGb(a.capacidade_gb), a.cor?.toLowerCase()].filter(Boolean).join(' ')
  const legenda = [
    `${cabeca}${bateria ? `, ${bateria}` : ''}.`,
    a.detalhe_estado?.trim() ? `${a.detalhe_estado.trim().replace(/\.$/, '')}.` : '',
    `${preco} no Pix${maior && maior.vezes > 1 ? ` ou ${maior.vezes}x de ${reais(maior.parcela / 100)} no cartão` : ''}.`,
    'Me chama no direct.',
  ]
    .filter(Boolean)
    .join('\n')
  const direct =
    a.status === 'disponivel'
      ? `Oi! Tá disponível sim. É o ${rotuloGb(a.capacidade_gb)}${a.cor ? ` ${a.cor.toLowerCase()}` : ''}${bateria ? `, ${bateria}` : ''}. ${preco} no Pix. Quer ver pessoalmente? Marco num lugar aqui em Imperatriz.`
      : `Oi! Esse já saiu. Quer que eu te avise quando chegar outro ${nomeDoSlug(a.modelo_slug)}?`
  return { legenda, direct }
}

/* ---------- 4. Comparações ---------- */

function numerosDoMes(d: DadosJarvis, ano: number, mes: number) {
  const chave = `${ano}-${String(mes).padStart(2, '0')}`
  const vendas = d.entrada.vendas.filter((v) => v.data_venda.startsWith(chave) && v.status !== 'cancelada')
  const lucro = vendas.reduce((t, v) => t + margemDaVenda(v).toNumber(), 0)
  const total = vendas.reduce((t, v) => t + v.itens.reduce((s, i) => s + Number(i.preco_unitario) * (i.quantidade || 1), 0), 0)
  return { vendas: vendas.length, lucro, total }
}

function compararMeses(d: DadosJarvis, a: number, b: number): RespostaJarvis {
  const anoDe = (m: number) => (m <= +d.hoje.slice(5, 7) ? +d.hoje.slice(0, 4) : +d.hoje.slice(0, 4) - 1)
  const [x, y] = [numerosDoMes(d, anoDe(a), a), numerosDoMes(d, anoDe(b), b)]
  const nome = (m: number) => MESES[m - 1]!.replace('marco', 'março')
  const dif = x.lucro - y.lucro
  return {
    texto: dif === 0 ? `${nome(a)} e ${nome(b)} deram o mesmo lucro.` : `${nome(dif > 0 ? a : b)} deu ${reais0(Math.abs(dif))} a mais de lucro que ${nome(dif > 0 ? b : a)}.`,
    linhas: [
      `${nome(a)}: ${x.vendas} ${x.vendas === 1 ? 'venda' : 'vendas'}, faturou ${reais(x.total)}, lucro ${reais(x.lucro)}`,
      `${nome(b)}: ${y.vendas} ${y.vendas === 1 ? 'venda' : 'vendas'}, faturou ${reais(y.total)}, lucro ${reais(y.lucro)}`,
    ],
    grafico: { titulo: 'Lucro por mês', barras: [{ rotulo: nome(a), valor: x.lucro }, { rotulo: nome(b), valor: y.lucro }], dinheiro: true },
    acoes: [{ rotulo: 'De onde vem a venda', para: '/vendas/origem' }],
  }
}

function compararModelos(d: DadosJarvis, a: string, b: string): RespostaJarvis {
  const numeros = (k: string) => {
    let n = 0
    let lucro = 0
    let prazo = 0
    for (const v of d.entrada.vendas) {
      if (v.status === 'cancelada') continue
      for (const it of v.itens) {
        const ap = it.aparelho
        if (!ap || !limpar(nomeDe(ap)).match(new RegExp(`\\b${k}(?! pro| max| plus| mini)\\b`))) continue
        n++
        lucro += Number(it.preco_unitario) - Number(it.custo_unitario_snapshot)
        prazo += Math.max(0, dias(ap.data_compra, v.data_venda))
      }
    }
    return { n, medio: n ? lucro / n : 0, prazo: n ? Math.round(prazo / n) : 0 }
  }
  const [x, y] = [numeros(a), numeros(b)]
  const linha = (k: string, r: typeof x) => (r.n ? `${k.replace('iphone', 'iPhone')}: ${r.n} ${r.n === 1 ? 'venda' : 'vendas'}, lucro médio ${reais(r.medio)}, ${r.prazo} dias para vender` : `${k.replace('iphone', 'iPhone')}: nenhuma venda ainda`)
  return {
    texto: x.n && y.n ? `${(x.medio >= y.medio ? a : b).replace('iphone', 'iPhone')} dá mais lucro por aparelho.` : 'Ainda falta venda de um dos dois para comparar.',
    linhas: [linha(a, x), linha(b, y)],
  }
}

/* ---------- 13. Aprender com o resultado ---------- */

export function resultadoDasRecomendacoes(d: DadosJarvis, recs: Recomendacao[]): string[] {
  return recs.slice(-6).map((r) => {
    const base = limpar(r.nome).replace(/ \d+ ?(gb|tb)$/, '')
    const comprados = d.entrada.aparelhos.filter((a) => limpar(nomeDe(a)).includes(base) && a.data_compra >= r.dia)
    if (!comprados.length) return `${r.nome} (${dataBr(r.dia)}): você ainda não comprou.`
    const ap = comprados[0]!
    for (const v of d.entrada.vendas) {
      const it = v.status === 'cancelada' ? undefined : v.itens.find((i) => i.aparelho_id === ap.id)
      if (!it) continue
      const lucro = Number(it.preco_unitario) - Number(it.custo_unitario_snapshot)
      return `${r.nome} (${dataBr(r.dia)}): vendido em ${Math.max(0, dias(ap.data_compra, v.data_venda))} dias com ${reais0(lucro)} de lucro. Eu esperava ${reais0(r.lucroEsperado)}.`
    }
    return `${r.nome} (${dataBr(r.dia)}): comprado, ainda no estoque há ${dias(ap.data_compra, d.hoje)} dias.`
  })
}

/* ---------- 12. Pegar erro na hora ---------- */

export function suspeitaDeValor(valor: number, referencia: number | null): string | null {
  if (referencia === null || referencia <= 0 || valor <= 0) return null
  if (valor >= referencia * 0.6 && valor <= referencia * 1.6) return null
  return `${reais0(valor)}? O que eu tenho é ${reais0(referencia)}. Confira antes de confirmar.`
}

/* ---------- Roteador ---------- */

export function perguntaExtra(bruta: string, d: DadosJarvis, mem: Memoria): { resposta: RespostaJarvis; memoria?: Memoria } | null {
  const t = limpar(bruta)
  const r = (resposta: RespostaJarvis, memoria?: Memoria) => ({ resposta, memoria })

  // 1. Memória das regras
  if (/^(nunca|nao) (me )?(sugira|sugerir|sugere|recomende|recomendar|recomenda|indique|indicar) /.test(t)) {
    const regra = bruta.trim().replace(/^(ei |oi |ok )?jarvis[ ,]*/i, '')
    const regras = [...mem.regras.filter((x) => termoDaRegra(x) !== termoDaRegra(regra)), regra]
    return r({ texto: `Anotado. Não vou sugerir ${termoDaRegra(regra).replace('iphone', 'iPhone')}.`, proximos: ['Minhas regras'] }, { ...mem, regras })
  }
  if (/^(quais (sao )?)?(as )?minhas regras$/.test(t))
    return r(mem.regras.length ? { texto: 'Suas regras:', linhas: mem.regras, proximos: mem.regras.map((x) => `Esquece a regra ${termoDaRegra(x)}`).slice(0, 3) } : { texto: 'Você ainda não me deu nenhuma regra. Exemplo: "nunca sugira iPhone 16".' })
  const esquecer = /^(esquece|esquecer|apaga|tira|remove) (a )?regra (.+)$/.exec(t) ?? /^pode sugerir (.+)$/.exec(t)
  if (esquecer) {
    const k = limpar(esquecer[esquecer.length - 1]!)
    const regras = mem.regras.filter((x) => termoDaRegra(x) !== k)
    return r({ texto: regras.length < mem.regras.length ? 'Regra apagada.' : 'Não achei essa regra.' }, { ...mem, regras })
  }

  // 10. Atalho da Siri
  if (/\bsiri\b|atalho .*(voz|iphone)/.test(t)) {
    const origem = typeof window === 'undefined' ? '' : window.location.origin
    return r({
      texto: 'Dá para me chamar pela Siri com um atalho:',
      linhas: ['Abra o app Atalhos no iPhone e toque em +.', 'Adicione a ação "Abrir URLs".', `Cole: ${origem}/?jarvis=caixa`, 'Dê o nome "Jarvis, caixa".', 'Depois é só dizer: "E aí Siri, Jarvis, caixa".'],
      mensagem: { texto: `${origem}/?jarvis=caixa`, whatsapp: '' },
    })
  }

  // 11. Fim do dia
  if (/fim do dia|fechamento do dia|fechar o dia|resumo da noite/.test(t)) {
    const vendas = d.entrada.vendas.filter((v) => v.data_venda.slice(0, 10) === d.hoje && v.status !== 'cancelada')
    const lucro = vendas.reduce((s, v) => s + margemDaVenda(v).toNumber(), 0)
    const pagas = d.entrada.contasPagar.filter((c) => c.data_pagamento === d.hoje)
    const recebidas = d.entrada.contasReceber.filter((c) => c.data_recebimento === d.hoje)
    const compras = d.entrada.aparelhos.filter((a) => a.data_compra === d.hoje)
    const soma = (l: { valor: number }[]) => l.reduce((s, c) => s + Number(c.valor), 0)
    const linhas = [
      `Vendas: ${vendas.length}${vendas.length ? `, lucro ${reais(lucro)}` : ''}`,
      `Aparelhos comprados: ${compras.length}`,
      `Contas pagas: ${reais(soma(pagas))}`,
      `Recebimentos: ${reais(soma(recebidas))}`,
      `Em estoque: ${d.entrada.aparelhos.filter((a) => a.status === 'em_estoque').length}`,
    ]
    return r({ texto: `Fechamento de ${dataBr(d.hoje)}:`, linhas, mensagem: { texto: `Fechamento ${dataBr(d.hoje)}\n${linhas.join('\n')}`, whatsapp: paraWhatsApp(`Fechamento ${dataBr(d.hoje)}\n${linhas.join('\n')}`) } })
  }

  // 13. Resultado das recomendações
  if (/como (foram|estao|ficaram) .*recomend|aprendeu|resultado das recomend/.test(t))
    return r(mem.recomendacoes.length ? { texto: 'O que aconteceu com o que eu indiquei:', linhas: resultadoDasRecomendacoes(d, mem.recomendacoes) } : { texto: 'Ainda não indiquei nenhuma compra da semana. Pergunte "compras da semana".' })

  // 7. Compras da semana (também é a recomendação que ele acompanha)
  if (/compras? da semana|(o que|quais) .*comprar .*semana|lista de compras?/.test(t)) {
    const caixa = caixaAtual(d.entrada, d.hoje)?.saldo.toNumber() ?? null
    if (caixa === null) return r({ texto: 'Informe o caixa no Financeiro para eu montar a lista dentro dos 30%.', acoes: [{ rotulo: 'Abrir o Resumo', para: '/financeiro/resumo' }] })
    const c = comprasDaSemana(todasAsSugestoes(entradaComprar(d)).todas, caixa, d.lucroMinimo ?? 250, mem.regras)
    if (!c.lista.length) return r({ texto: `Com ${reais0(caixa)} no caixa, nada passa nas suas regras esta semana. Não compre por comprar.`, contexto: c.fora.length ? [`Fora por regra sua: ${c.fora.join(', ')}`] : undefined })
    const recs = c.lista.map(({ s }) => ({ dia: d.hoje, nome: `${s.modelo.nome} ${rotuloGb(s.capacidadeGb)}`, lucroEsperado: s.lucro }))
    return r(
      {
        texto: `Compras da semana com ${reais0(caixa)} no caixa:`,
        linhas: c.lista.map(({ s, quantidade }) => `${quantidade}x ${s.modelo.nome} ${rotuloGb(s.capacidadeGb)}: pague até ${reais0(s.teto)}, venda por ${reais0(s.venda)}, lucro ${reais0(s.lucro)}`),
        contexto: [`Sobra ${reais0(c.resto)} no caixa`, 'Nenhum modelo passa de 30% do caixa', ...(c.fora.length ? [`Fora por regra sua: ${c.fora.join(', ')}`] : [])],
        proximos: ['Mostra a conta', 'Como foram as recomendações'],
      },
      { ...mem, recomendacoes: [...mem.recomendacoes.filter((x) => !recs.some((n) => n.nome === x.nome && n.dia === x.dia)), ...recs] },
    )
  }

  // 3. Mostrar a conta
  if (/^(me )?(mostra|mostrar|mostre|abre) a conta|^como (voce )?(chegou|calculou)|^qual (e )?a conta$/.test(t)) {
    const alvo = acharAlvo(d, bruta)
    if (alvo) return r(negociar(d, alvo, null))
    const caixa = caixaAtual(d.entrada, d.hoje)?.saldo.toNumber() ?? null
    const tres = todasAsSugestoes(entradaComprar(d))
      .todas.filter((s) => !bloqueado(s.modelo.nome, mem.regras))
      .sort((a, b) => b.retornoAjustado - a.retornoAjustado)
      .slice(0, 3)
    return r({
      texto: tres.length ? 'A conta das compras que eu indico:' : 'Ainda não tenho preço de mercado nem venda para fazer a conta.',
      linhas: tres.map((s) => `${s.modelo.nome} ${rotuloGb(s.capacidadeGb)}: vende ${reais0(s.venda)} (${s.fonteVenda}) − paga ${reais0(s.compra)} − extras ${reais0(s.extras)} − taxa = ${reais0(s.lucro)} em cerca de ${s.dias} dias`),
      contexto: [`Lucro mínimo: ${reais0(d.lucroMinimo ?? 250)}`, ...(caixa !== null ? [`Caixa: ${reais0(caixa)}; teto por aparelho (30%): ${reais0(caixa * 0.3)}`] : [])],
    })
  }

  // 8. Lista de gravação
  if (/lista de gravacao|o que (eu )?(gravo|gravar|filmar|filmo)|roteiro de gravacao/.test(t)) {
    const lista = (d.anuncios ?? []).filter((a) => a.status !== 'vendido').slice(0, 8)
    if (!lista.length) return r({ texto: 'Não há aparelho para gravar agora.' })
    return r({
      texto: `Lista da semana (${lista.length} ${lista.length === 1 ? 'aparelho' : 'aparelhos'}), de uma vez só, perto da janela:`,
      linhas: lista.map((a) => `${a.codigo} ${nomeDoSlug(a.modelo_slug)}: frente ligada${a.bateria_saude ? ` mostrando a bateria em ${a.bateria_saude}%` : ''}, traseira, laterais e o Face ID desbloqueando`),
      contexto: ['Fundo liso, sem objeto atrás', 'Nunca mostre o IMEI nem o número de série'],
    })
  }

  // 9. Story, legenda e direct
  if (/\b(story|stories|legenda|direct|resposta)\b/.test(t) && /\b(do|da|de|para|pro|pra|sobre)\b/.test(t)) {
    const alvo = acharAlvo(d, bruta)
    if (alvo) {
      const x = textosDoAparelho(d, alvo)
      if (!x) return r({ texto: `O ${alvo.nome} precisa estar na Loja com preço para eu escrever.` })
      if (/\bstor/.test(t))
        return r({ texto: 'Abra o anúncio e toque em "Story pronto": sai a imagem com a foto, o preço e a parcela.', acoes: alvo.anuncio ? [{ rotulo: 'Abrir o anúncio', para: `/estoque/vitrine/${alvo.anuncio.id}` }] : undefined })
      const texto = /direct|resposta/.test(t) ? x.direct : x.legenda
      const ehResposta = /direct|resposta/.test(t)
      return r({ texto: ehResposta ? 'Resposta pronta:' : 'Legenda pronta:', mensagem: { texto, whatsapp: ehResposta ? paraWhatsApp(texto) : '' } })
    }
  }

  // 4. Comparações
  if (/compar|contra|\bversus\b|\bvs\b|qual canal/.test(t)) {
    const meses = MESES.map((m, i) => ({ i: i + 1, p: t.indexOf(m) })).filter((x) => x.p >= 0).sort((a, b) => a.p - b.p)
    if (meses.length >= 2) return r(compararMeses(d, meses[0]!.i, meses[1]!.i))
    const modelos = [...t.matchAll(/iphone \d{1,2}(?: pro max| pro| plus| mini)?|\b1[1-7](?: pro max| pro| plus| mini)?\b/g)].map((m) => (m[0].startsWith('iphone') ? m[0] : `iphone ${m[0]}`))
    if (modelos.length >= 2) return r(compararModelos(d, modelos[0]!, modelos[1]!))
    if (/canal/.test(t)) return r({ texto: 'Lucro, valor médio e prazo por canal estão em De onde vem a venda.', ir: { rotulo: 'De onde vem a venda', para: '/vendas/origem' } })
  }

  // 6. Simulador "e se"
  if (/^e se\b|^simula|^simular/.test(t)) {
    const valores = valoresNaFrase(bruta)
    const alvo = acharAlvo(d, bruta)
    if (/comprar|compro/.test(t)) {
      const q = /\b(dois|duas|2)\b/.test(t) ? 2 : /\b(tres|3)\b/.test(t) ? 3 : 1
      const s = todasAsSugestoes(entradaComprar(d)).todas.find((x) => t.includes(limpar(x.modelo.nome)) || t.includes(limpar(x.modelo.nome).replace('iphone ', '')))
      const caixa = caixaAtual(d.entrada, d.hoje)?.saldo.toNumber() ?? null
      if (s && caixa !== null) {
        const custo = s.compra * q
        return r({
          texto: custo > caixa ? 'Não cabe no caixa.' : `Sobraria ${reais0(caixa - custo)} no caixa e o lucro esperado é ${reais0(s.lucro * q)} em cerca de ${s.dias} dias.`,
          linhas: [`${q}x ${s.modelo.nome} a ${reais0(s.compra)} = ${reais0(custo)}`, `${Math.round((custo / caixa) * 100)}% do caixa${custo > caixa * 0.3 ? ', acima da sua regra de 30% num modelo' : ''}`],
        })
      }
    }
    if (alvo && valores.length) {
      const v = valores[0]!
      const baixar = /baix|desconto|tirar|reduz/.test(t) && alvo.preco !== null && v < alvo.preco * 0.5
      return r(simularPreco(d, alvo, baixar ? alvo.preco! - v : v))
    }
  }

  // 2. Negociação
  if (/negocia|ofereceram|ofereceu|proposta de|contraproposta|meu limite|quanto posso (baixar|descer)|ate quanto (baixo|desco|posso)/.test(t)) {
    const alvo = acharAlvo(d, bruta)
    if (alvo) return r(negociar(d, alvo, valoresNaFrase(bruta)[0] ?? null))
    return r({ texto: 'De qual aparelho? Diga o código ou o modelo, por exemplo: "ofereceram 2.000 no A10".' })
  }

  // Controle das telas novas
  const telas: [RegExp, string, string][] = [
    [/saude do sistema|o que falta configurar/, '/config', 'Ajustes › Saúde do sistema'],
    [/ordem do menu|novidades/, '/config', 'Ajustes'],
    [/calendario do dinheiro|previsto contra|previsao contra|das do mei/, '/financeiro/resumo', 'Financeiro › Resumo'],
    [/quem (eu )?pago primeiro|quem pagar primeiro/, '/financeiro/pagar', 'Contas a pagar'],
    [/regua|cobrar (os )?atrasados|recebi (so )?uma parte|pagamento parcial/, '/financeiro/receber', 'Contas a receber'],
    [/muito visto|pouco chamado/, '/estoque/vitrine/numeros', 'Números da loja'],
    [/avisos? (adiados|resolvidos)|resumo do dia nos avisos/, '/avisos', 'Avisos'],
  ]
  const tela = telas.find(([re]) => re.test(t))
  if (tela) return r({ texto: `Isso está em ${tela[2]}.`, ir: { rotulo: tela[2], para: tela[1] } })
  return null
}

/** 5. O que apareceu de urgente desde a última abertura, sem número no botão. */
export function novidadesUrgentes(urgentes: string[], mem: Memoria): string[] {
  return urgentes.filter((u) => !mem.vistos.includes(u))
}

const DE_COMPRA = ['o_que_comprar', 'orientar', 'investir', 'decidir_compra']

/** Aplica as regras dele nas respostas de compra e avisa quando um valor parece digitado errado. */
export function ajustarResposta(tipo: string | undefined, resposta: RespostaJarvis, d: DadosJarvis, mem: Memoria, pergunta: string): RespostaJarvis {
  let r = resposta
  if (tipo && DE_COMPRA.includes(tipo) && mem.regras.length) {
    const fica = (texto: string) => !bloqueado(texto, mem.regras)
    const cortadas = (r.linhas ?? []).filter((l) => !fica(l)).length + (r.passos ?? []).filter((p) => !fica(`${p.titulo} ${p.porque}`)).length + (r.cartoes ?? []).filter((c) => !fica(`${c.rotulo} ${c.valor}`)).length
    const pediu = bloqueado(pergunta, mem.regras)
    r = {
      ...r,
      linhas: r.linhas?.filter(fica),
      passos: r.passos?.filter((p) => fica(`${p.titulo} ${p.porque}`)),
      cartoes: r.cartoes?.filter((c) => fica(`${c.rotulo} ${c.valor}`)),
      urgentes: pediu ? [...(r.urgentes ?? []), 'Você me pediu para não indicar esse modelo.'] : r.urgentes,
      contexto: cortadas ? [...(r.contexto ?? []), 'Deixei de fora o que você mandou não sugerir.'] : r.contexto,
    }
  }
  const acao = r.confirmar?.acao
  if (acao) {
    let aviso: string | null = null
    if (acao.tipo === 'preco') {
      const a = (d.anuncios ?? []).find((x) => x.id === acao.id)
      aviso = suspeitaDeValor(acao.centavos / 100, a?.preco_centavos ? a.preco_centavos / 100 : null)
    }
    if (acao.tipo === 'conta_pagar' || acao.tipo === 'gasto') {
      const chave = limpar(acao.descricao)
      const antes = d.entrada.contasPagar.filter((c) => c.status !== 'cancelada' && limpar(c.descricao) === chave).map((c) => Number(c.valor))
      aviso = antes.length ? suspeitaDeValor(acao.valor, antes.reduce((s, v) => s + v, 0) / antes.length) : null
    }
    if (aviso) r = { ...r, urgentes: [...(r.urgentes ?? []), aviso] }
  }
  return r
}
