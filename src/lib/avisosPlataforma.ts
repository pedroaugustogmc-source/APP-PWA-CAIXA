import { avisosDeCalendario, avisosExtras, type EntradaExtras } from './avisosExtras'
import type { AvisoDeDesfecho, AvisoNaTela } from './avisosChegaram'
import { avisoLancamento, avisosDeMercado, seriesDeMercado, type AnuncioParaMercado, type PontoHistorico } from './mercadoHistorico'

/**
 * Aba "Avisos" (pedido do Pedro, 24/12/2026): junta num lugar só o que pede
 * atenção na plataforma, separado por área. Tudo é calculado na hora a partir
 * dos dados que já existem: quando a conta é paga, o aparelho vende ou o
 * cliente é avisado, o aviso some sozinho.
 */

export type AreaAviso = 'financeiro' | 'loja' | 'clientes' | 'tarefas'
export type NivelAviso = 'urgente' | 'atencao' | 'info'
export type RepeticaoAviso = 'nunca' | 'diario' | 'semanal' | 'mensal'

export const AREAS: AreaAviso[] = ['financeiro', 'loja', 'clientes', 'tarefas']

export const ROTULO_AREA: Record<AreaAviso, string> = {
  financeiro: 'Financeiro',
  loja: 'Loja',
  clientes: 'Clientes',
  tarefas: 'Para fazer',
}

export const ROTULO_REPETICAO: Record<RepeticaoAviso, string> = {
  nunca: 'Não repete',
  diario: 'Todo dia',
  semanal: 'Toda semana',
  mensal: 'Todo mês',
}

export interface AvisoPlataforma {
  chave: string
  area: AreaAviso
  nivel: NivelAviso
  titulo: string
  texto: string
  /** Data/hora de referência (ISO), usada para ordenar e mostrar "há 2 dias". */
  quando: string
  /** Tela do painel que resolve o aviso. */
  link?: string
  rotuloLink?: string
  /** Link externo (WhatsApp com a mensagem pronta). */
  externo?: { href: string; rotulo: string }
  /** Conta que dá para pagar ou receber sem sair do aviso. */
  conta?: { id: string; tipo: 'pagar' | 'receber'; descricao: string; valor: number }
  /** Aviso que o próprio lojista programou: ganha o botão "Feito". */
  programadoId?: string
  repetir?: RepeticaoAviso
  /** Reserva esquecida: ganha os botões Voltar para disponível, Vendido e Manter reservado. */
  reserva?: { vitrineId: string; aparelhoId: string; codigo: string }
  /** Parado no site com sugestão de preço: ganha "Baixar para R$ X" e "Outro preço". */
  baixa?: { vitrineId: string; codigo: string; nome: string; atual: number; sugerido: number | null; lucro: number | null; lucroMinimo: number }
}

export interface AvisoProgramado {
  id: string
  titulo: string
  detalhe: string | null
  area: AreaAviso
  quando: string
  repetir: RepeticaoAviso
  concluido_em: string | null
}

interface Conta {
  id: string
  descricao: string
  valor: number
  data_vencimento: string
  status: string
}

export interface EntradaAvisos {
  /** Data de hoje no fuso da loja, AAAA-MM-DD. */
  hoje: string
  agora: number
  contasPagar: Conta[]
  contasReceber: (Conta & { cliente_nome: string | null })[]
  aparelhosEmEstoque: { id: string; nome: string | null; modelo: string | null; data_compra: string }[]
  diasParado: number
  loja: {
    rascunhos: number
    pendencias: { aparelho_id: string; nome: string | null; motivo: string }[]
    reservasEsquecidas: { id: string; aparelho_id?: string; codigo: string; nome: string; reservado_em: string | null }[]
    clientes: { aviso: AvisoNaTela; oque: string }[]
    /** Parados no site com a sugestão já calculada (mesma regra da Loja). */
    paradosNoSite?: { id: string; codigo: string; nome: string; publicado_em: string | null; dias: number; atual: number; sugerido: number | null; lucro: number | null }[]
    lucroMinimo?: number
    desfechos: AvisoDeDesfecho[]
    whatsappFaltando: boolean
    taxasFaltando?: boolean
  } | null
  programados: AvisoProgramado[]
  /** Consignações (só o dono recebe): repasse ao dono e prazo vencendo. */
  consignacoes?: {
    id: string
    codigo: string
    dono: string
    aparelho: string
    status: string
    vence_em: string
    repasse: number | null
    repasse_ate: string | null
  }[]
  /** Histórico da Tabela Semanal (0055) e os anúncios da Loja: alerta quando o mercado de um modelo seu muda. */
  mercado?: { historico: PontoHistorico[]; anuncios: AnuncioParaMercado[] }
  /** Previsão de caixa: o menor saldo dos próximos 30 dias sem vender nada, quando fica negativo. */
  caixaNegativo?: { dia: string; saldo: number } | null
  /** Backup da semana (só o dono): data do último backup feito neste aparelho. */
  backup?: { ultimo: string | null }
  /** Faturamento do ano contra o limite do MEI (só o dono; pedido do Pedro, 25/12/2026). */
  mei?: { faturado: number; limite: number; nivel: 'ok' | 'atencao' | 'perto' | 'passou' | 'passou_muito'; texto: string; ano: number }
  /** Orçamento dos gastos do mês que chegou a 80% ou passou (só o dono; pedido do Pedro, 26/12/2026). `mes` = "dezembro". */
  orcamentos?: { categoria: string; total: number; orcamento: number; nivel: 'perto' | 'passou'; chaveMes: string; mes: string }[]
  /** Categoria de gasto 30% acima da média dos últimos meses (0062). */
  gastosDisparados?: { categoria: string; total: number; media: number; acima: number; chaveMes: string; mes: string }[]
  /** Gastos fixos há 3 meses sem revisão ("ainda usa?") (0062). */
  fixosRevisar?: { serieId: string; descricao: string; valor: number }[]
  /** Entregas agendadas (0060): aparecem nos Avisos (pedido do Pedro, 30/12/2026). `quando` em ISO com hora. */
  entregas?: { id: string; cliente_nome: string; descricao: string; quando: string; local: string; status: string }[]
  /** Cadastro incompleto, estoque concentrado, anúncio parado, fora do normal e oportunidade (só o dono). */
  extras?: EntradaExtras | null
  /** false = alguma leitura falhou; nesse caso o histórico de resolvidos não é atualizado. */
  completo?: boolean
  /** Datas fortes e prazos administrativos (o app sempre liga). */
  calendario?: boolean
}

const PESO_NIVEL: Record<NivelAviso, number> = { urgente: 0, atencao: 1, info: 2 }

function dia(iso: string): number {
  const [a, m, d] = iso.slice(0, 10).split('-').map(Number)
  return Date.UTC(a!, (m ?? 1) - 1, d ?? 1)
}

/** Dias de `de` até `ate` (datas AAAA-MM-DD). Positivo = `ate` depois de `de`. */
export function diasEntre(de: string, ate: string): number {
  return Math.round((dia(ate) - dia(de)) / 86_400_000)
}

export function dataCurta(iso: string): string {
  const [, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}`
}

/** Centavos em reais sem os centavos quando redondo: R$ 2.700. */
export function reaisCurto(centavos: number): string {
  const v = centavos / 100
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 })
}

export function reais(valor: number): string {
  return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function plural(n: number, um: string, varios: string): string {
  return n === 1 ? um : varios
}

export function montarAvisos(e: EntradaAvisos): AvisoPlataforma[] {
  const saida: AvisoPlataforma[] = []

  /* ---------- Financeiro ---------- */
  for (const c of e.contasPagar) {
    if (c.status !== 'pendente') continue
    const faltam = diasEntre(e.hoje, c.data_vencimento)
    if (faltam > 3) continue
    const base = `${c.descricao} · ${reais(c.valor)}`
    saida.push({
      chave: `pagar:${c.id}`,
      area: 'financeiro',
      nivel: faltam <= 0 ? 'urgente' : 'atencao',
      titulo: faltam < 0 ? 'Conta atrasada' : faltam === 0 ? 'Conta vence hoje' : `Conta vence em ${faltam} ${plural(faltam, 'dia', 'dias')}`,
      texto:
        faltam < 0
          ? `${base} · venceu ${dataCurta(c.data_vencimento)}, há ${-faltam} ${plural(-faltam, 'dia', 'dias')}`
          : `${base} · vencimento ${dataCurta(c.data_vencimento)}`,
      quando: c.data_vencimento,
      link: '/financeiro/pagar',
      rotuloLink: 'Abrir contas a pagar',
      conta: { id: c.id, tipo: 'pagar', descricao: c.descricao, valor: Number(c.valor) },
    })
  }
  for (const c of e.contasReceber) {
    if (c.status !== 'pendente') continue
    const faltam = diasEntre(e.hoje, c.data_vencimento)
    if (faltam > 3) continue
    const quem = c.cliente_nome?.trim() ? `${c.cliente_nome.trim()}: ` : ''
    const base = `${quem}${c.descricao} · ${reais(c.valor)}`
    saida.push({
      chave: `receber:${c.id}`,
      area: 'financeiro',
      nivel: faltam <= 0 ? 'atencao' : 'info',
      titulo: faltam < 0 ? 'Recebimento atrasado' : faltam === 0 ? 'Dia de receber' : `Recebe em ${faltam} ${plural(faltam, 'dia', 'dias')}`,
      texto:
        faltam < 0
          ? `${base} · era para ${dataCurta(c.data_vencimento)}, há ${-faltam} ${plural(-faltam, 'dia', 'dias')}`
          : `${base} · vencimento ${dataCurta(c.data_vencimento)}`,
      quando: c.data_vencimento,
      link: '/financeiro/receber',
      rotuloLink: 'Abrir contas a receber',
      conta: { id: c.id, tipo: 'receber', descricao: c.descricao, valor: Number(c.valor) },
      // Sem o telefone na conta: o WhatsApp abre com a mensagem pronta para você escolher o contato.
      ...(faltam <= 0
        ? {
            externo: {
              href: `https://wa.me/?text=${encodeURIComponent(`Oi${c.cliente_nome?.trim() ? `, ${c.cliente_nome.trim().split(/\s+/)[0]}` : ''}! Passando pra lembrar de ${c.descricao}, ${reais(Number(c.valor))}, com data de ${dataCurta(c.data_vencimento)}.`)}`,
              rotulo: 'Cobrar no WhatsApp',
            },
          }
        : {}),
    })
  }

  /* ---------- Previsão de caixa ---------- */
  if (e.caixaNegativo) {
    const faltam = diasEntre(e.hoje, e.caixaNegativo.dia)
    if (faltam >= 0 && faltam <= 30) {
      saida.push({
        chave: `caixa-negativo:${e.caixaNegativo.dia}`,
        area: 'financeiro',
        nivel: faltam <= 7 ? 'urgente' : 'atencao',
        titulo: faltam === 0 ? 'Caixa fica negativo hoje' : `Caixa fica negativo em ${dataCurta(e.caixaNegativo.dia)}`,
        texto: `Sem vender nada, o caixa chega a ${reais(e.caixaNegativo.saldo)} com as contas marcadas. Venda antes dessa data ou adie uma conta.`,
        quando: e.caixaNegativo.dia,
        link: '/financeiro/resumo#previsao',
        rotuloLink: 'Ver previsão',
      })
    }
  }

  /* ---------- Backup da semana (só o dono) ---------- */
  if (e.backup) {
    const dias = e.backup.ultimo ? Math.floor((e.agora - Date.parse(e.backup.ultimo)) / 86_400_000) : null
    if (dias === null || dias >= 7) {
      saida.push({
        chave: 'backup-da-semana',
        area: 'tarefas',
        nivel: dias !== null && dias >= 14 ? 'atencao' : 'info',
        titulo: 'Backup da semana',
        texto:
          dias === null
            ? 'Ainda não tem backup neste aparelho. Baixe um arquivo com tudo da loja, trancado com uma senha só sua. Leva um minuto.'
            : `O último backup neste aparelho foi há ${dias} dias. Baixe um novo: leva um minuto.`,
        quando: e.backup.ultimo ?? new Date(e.agora).toISOString(),
        link: '/config#backup',
        rotuloLink: 'Fazer backup',
      })
    }
  }

  /* ---------- Limite do MEI (só o dono): avisa a partir de 70% ---------- */
  if (e.mei && e.mei.nivel !== 'ok') {
    saida.push({
      chave: `mei:${e.mei.ano}:${e.mei.nivel}`,
      area: 'financeiro',
      nivel: e.mei.nivel === 'atencao' ? 'atencao' : 'urgente',
      titulo: `Limite do MEI em ${e.mei.ano}`,
      texto: e.mei.texto,
      quando: new Date(e.agora).toISOString(),
      link: '/financeiro/resumo#mei',
      rotuloLink: 'Ver o limite',
    })
  }

  /* ---------- Orçamento dos gastos (só o dono) ---------- */
  for (const o of e.orcamentos ?? []) {
    saida.push({
      chave: `orcamento:${o.chaveMes}:${o.categoria}:${o.nivel}`,
      area: 'financeiro',
      nivel: o.nivel === 'passou' ? 'atencao' : 'info',
      titulo: o.nivel === 'passou' ? `${o.categoria} passou do orçamento` : `${o.categoria} perto do orçamento`,
      texto: `${reais(o.total)} de ${reais(o.orcamento)} em ${o.mes} (${Math.round((o.total / o.orcamento) * 100)}%).`,
      quando: new Date(e.agora).toISOString(),
      link: '/financeiro/gastos',
      rotuloLink: 'Ver gastos',
    })
  }

  for (const d of e.gastosDisparados ?? []) {
    saida.push({
      chave: `gasto-disparou:${d.chaveMes}:${d.categoria}`,
      area: 'financeiro',
      nivel: 'atencao',
      titulo: `${d.categoria} disparou`,
      texto: `${reais(d.total)} em ${d.mes}, ${Math.round(d.acima * 100)}% acima da média (${reais(d.media)}).`,
      quando: new Date(e.agora).toISOString(),
      link: '/financeiro/gastos',
      rotuloLink: 'Ver gastos',
    })
  }
  for (const f of e.fixosRevisar ?? []) {
    saida.push({
      chave: `fixo-revisar:${f.serieId}`,
      area: 'financeiro',
      nivel: 'info',
      titulo: 'Ainda usa este gasto fixo?',
      texto: `${f.descricao} · ${reais(f.valor)} por mês. Confira se ainda vale a pena.`,
      quando: new Date(e.agora).toISOString(),
      link: '/financeiro/gastos',
      rotuloLink: 'Revisar',
    })
  }

  /* ---------- Entregas agendadas ---------- */
  const hojeEntregas = hojeNaLoja(e.agora)
  for (const en of e.entregas ?? []) {
    if (en.status !== 'agendada' || !en.quando) continue
    const ms = Date.parse(en.quando)
    if (Number.isNaN(ms)) continue
    const diaEntrega = hojeNaLoja(ms)
    const hora = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Araguaina', hour: '2-digit', minute: '2-digit' }).format(new Date(ms))
    const atrasada = ms < e.agora - 30 * 60_000
    const ehHoje = diaEntrega === hojeEntregas
    const amanha = diasEntre(hojeEntregas, diaEntrega) === 1
    const quem = [en.cliente_nome, en.descricao].filter(Boolean).join(' · ')
    saida.push({
      chave: `entrega:${en.id}:${atrasada ? 'atrasada' : ehHoje ? 'hoje' : 'agendada'}`,
      area: 'clientes',
      nivel: atrasada || ehHoje ? 'urgente' : amanha ? 'atencao' : 'info',
      titulo: atrasada ? 'Entrega atrasada' : ehHoje ? `Entrega hoje às ${hora}` : amanha ? `Entrega amanhã às ${hora}` : `Entrega em ${dataCurta(diaEntrega)} às ${hora}`,
      texto: `${quem}${en.local ? ` · ${en.local}` : ''}${atrasada ? `. Era para ${dataCurta(diaEntrega)} às ${hora}: marque como feita ou remarque.` : ''}`,
      quando: new Date(ms).toISOString(),
      link: '/vendas',
      rotuloLink: 'Ver entregas',
    })
  }

  /* ---------- Consignação (só o dono) ---------- */
  for (const c of e.consignacoes ?? []) {
    if (c.status === 'vendido' && c.repasse_ate) {
      const faltam = diasEntre(e.hoje, c.repasse_ate)
      saida.push({
        chave: `repasse:${c.id}`,
        area: 'financeiro',
        nivel: faltam <= 0 ? 'urgente' : 'atencao',
        titulo: faltam < 0 ? 'Repasse ao dono atrasado' : faltam === 0 ? 'Repassar ao dono hoje' : 'Repasse ao dono',
        texto: `${c.codigo} · ${c.dono} · ${c.aparelho} · ${reais(c.repasse ?? 0)} · ${faltam < 0 ? `era até ${dataCurta(c.repasse_ate)}` : `até ${dataCurta(c.repasse_ate)}`}`,
        quando: c.repasse_ate,
        link: '/estoque/consignados',
        rotuloLink: 'Abrir consignados',
      })
    } else if (c.status === 'na_loja') {
      const faltam = diasEntre(e.hoje, c.vence_em)
      if (faltam > 3) continue
      saida.push({
        chave: `consignacao:${c.id}`,
        area: 'loja',
        nivel: faltam < 0 ? 'urgente' : 'atencao',
        titulo: faltam < 0 ? 'Prazo da consignação venceu' : faltam === 0 ? 'Prazo da consignação vence hoje' : `Prazo da consignação vence em ${faltam} ${plural(faltam, 'dia', 'dias')}`,
        texto: `${c.codigo} · ${c.aparelho} de ${c.dono}: renove o prazo com o dono ou devolva o aparelho`,
        quando: c.vence_em,
        link: '/estoque/consignados',
        rotuloLink: 'Abrir consignados',
      })
    }
  }

  /* ---------- Loja ---------- */
  const parados = e.aparelhosEmEstoque
    .map((a) => ({ a, dias: diasEntre(a.data_compra, e.hoje) }))
    .filter((x) => x.dias >= e.diasParado)
    .sort((x, y) => y.dias - x.dias)
  if (parados.length > 0) {
    const nomes = parados.slice(0, 3).map((x) => `${(x.a.nome || x.a.modelo || 'Aparelho').trim()} (${x.dias} dias)`)
    const resto = parados.length - nomes.length
    saida.push({
      chave: 'parados',
      area: 'loja',
      nivel: 'atencao',
      titulo:
        parados.length === 1
          ? `1 aparelho parado há mais de ${e.diasParado} dias`
          : `${parados.length} aparelhos parados há mais de ${e.diasParado} dias`,
      texto: nomes.join(', ') + (resto > 0 ? ` e mais ${resto}` : ''),
      quando: parados[0]!.a.data_compra,
      link: '/estoque/aparelhos',
      rotuloLink: 'Ver no estoque',
    })
  }

  if (e.loja) {
    for (const r of e.loja.reservasEsquecidas) {
      saida.push({
        chave: `reserva:${r.id}`,
        area: 'loja',
        nivel: 'atencao',
        titulo: 'Reserva esquecida (mais de 24 horas)',
        texto: `${r.codigo} ${r.nome} · reservado ${r.reservado_em ? tempoRelativo(r.reservado_em, e.agora) : 'há mais de 24 horas'}`,
        quando: r.reservado_em ?? new Date(e.agora).toISOString(),
        ...(r.aparelho_id ? { reserva: { vitrineId: r.id, aparelhoId: r.aparelho_id, codigo: r.codigo } } : { link: '/estoque/vitrine', rotuloLink: 'Abrir a loja' }),
      })
    }
    for (const p of e.loja.pendencias) {
      saida.push({
        chave: `pendencia:${p.aparelho_id}`,
        area: 'loja',
        nivel: 'atencao',
        titulo: 'Não entrou na loja sozinho',
        texto: `${p.nome ?? 'Aparelho'}: ${p.motivo}`,
        quando: new Date(e.agora).toISOString(),
        link: '/estoque/aparelhos',
        rotuloLink: 'Corrigir no estoque',
      })
    }
    for (const p of e.loja.paradosNoSite ?? []) {
      const lm = e.loja.lucroMinimo ?? 25_000
      saida.push({
        chave: `parado-site:${p.id}`,
        area: 'loja',
        nivel: 'atencao',
        titulo: `Parado no site há ${p.dias} dias: sugestão de preço`,
        texto:
          p.sugerido !== null
            ? `${p.codigo} ${p.nome} · está ${reaisCurto(p.atual)}. Sugestão: ${reaisCurto(p.sugerido)}${
                p.lucro !== null ? ` (lucro ${reaisCurto(p.lucro)}${p.lucro < lm ? ', abaixo do mínimo' : ''})` : '. Cadastre o custo no estoque para ver o lucro.'
              }`
            : `${p.codigo} ${p.nome} · está ${reaisCurto(p.atual)}, ${p.lucro !== null && p.lucro < 0 ? 'abaixo do' : 'no'} que você pagou. Baixar mais daria prejuízo: refaça as fotos e o vídeo e divulgue de novo.`,
        quando: p.publicado_em ?? new Date(e.agora).toISOString(),
        baixa: { vitrineId: p.id, codigo: p.codigo, nome: p.nome, atual: p.atual, sugerido: p.sugerido, lucro: p.lucro, lucroMinimo: lm },
      })
    }
    if (e.loja.rascunhos > 0) {
      saida.push({
        chave: 'rascunhos',
        area: 'loja',
        nivel: 'info',
        titulo:
          e.loja.rascunhos === 1 ? '1 aparelho esperando fotos e preço' : `${e.loja.rascunhos} aparelhos esperando fotos e preço`,
        texto: 'Chegaram do estoque e só aparecem para o cliente depois das fotos e do preço.',
        quando: new Date(e.agora).toISOString(),
        link: '/estoque/vitrine?filtro=rascunho',
        rotuloLink: 'Ver quais são',
      })
    }
    if (e.loja.whatsappFaltando) {
      saida.push({
        chave: 'whatsapp-loja',
        area: 'loja',
        nivel: 'info',
        titulo: 'Falta o WhatsApp da loja',
        texto: 'Enquanto não tiver, o botão de contato da loja leva para o Instagram.',
        quando: new Date(e.agora).toISOString(),
        link: '/estoque/vitrine/ajustes',
        rotuloLink: 'Abrir configurações da loja',
      })
    }

    if (e.loja.taxasFaltando) {
      saida.push({
        chave: 'taxas-cartao',
        area: 'loja',
        nivel: 'info',
        titulo: 'Faltam as taxas do cartão',
        texto: 'Preencha as taxas de 1x a 12x para a loja mostrar o parcelamento certo.',
        quando: new Date(e.agora).toISOString(),
        link: '/estoque/vitrine/ajustes',
        rotuloLink: 'Abrir configurações da loja',
      })
    }

    /* ---------- Clientes ---------- */
    for (const { aviso, oque } of e.loja.clientes) {
      const primeiro = aviso.pedido.nome.trim().split(/\s+/)[0] ?? aviso.pedido.nome
      saida.push(
        aviso.chegou
          ? {
              chave: `cliente:${aviso.pedido.id}`,
              area: 'clientes',
              nivel: 'urgente',
              titulo: `${primeiro} está esperando e você tem o aparelho`,
              texto: `Pediu ${oque}. A mensagem com o link do aparelho já está pronta.`,
              quando: aviso.pedido.criado_em,
              externo: { href: aviso.link, rotulo: 'Chamar no WhatsApp' },
              link: '/estoque/vitrine#avisos',
              rotuloLink: 'Marcar como avisado',
            }
          : {
              chave: `cliente:${aviso.pedido.id}`,
              area: 'clientes',
              nivel: 'info',
              titulo: `${primeiro} espera ${oque}`,
              texto: aviso.pedido.observacao?.trim() ? `Obs.: ${aviso.pedido.observacao.trim()}` : 'Quando chegar, o aviso muda sozinho com a mensagem pronta.',
              quando: aviso.pedido.criado_em,
              link: '/estoque/vitrine#avisos',
              rotuloLink: 'Ver pedidos de aviso',
            },
      )
    }
    for (const d of e.loja.desfechos) {
      const primeiro = d.pedido.nome.trim().split(/\s+/)[0] ?? d.pedido.nome
      saida.push({
        chave: `desfecho:${d.chave}`,
        area: 'clientes',
        nivel: 'atencao',
        titulo: `Avise ${primeiro}: o aparelho foi ${d.aparelho.status === 'vendido' ? 'vendido' : 'reservado'}`,
        texto: 'Você tinha mandado esse aparelho para ele. A mensagem já está pronta.',
        quando: d.pedido.avisado_em,
        externo: { href: d.link, rotulo: 'Mandar no WhatsApp' },
      })
    }
  }

  /* ---------- Mercado (Tabela Semanal) e época de lançamento ---------- */
  if (e.mercado) saida.push(...avisosDeMercado({ hoje: e.hoje, series: seriesDeMercado(e.mercado.historico), anuncios: e.mercado.anuncios }))
  const lancamento = avisoLancamento({ hoje: e.hoje, estoque: e.aparelhosEmEstoque })
  if (lancamento) saida.push(lancamento)

  /* ---------- Programados que já chegaram na hora ---------- */
  for (const p of e.programados) {
    if (p.concluido_em) continue
    if (Date.parse(p.quando) > e.agora) continue
    saida.push({
      chave: `programado:${p.id}`,
      area: p.area,
      nivel: 'urgente',
      titulo: p.titulo,
      texto: p.detalhe?.trim() || `Você programou para ${dataHora(p.quando)}.`,
      quando: p.quando,
      programadoId: p.id,
      repetir: p.repetir,
    })
  }

  /* ---------- Datas fortes, prazos e os demais (aprovados em 25/12) ---------- */
  if (e.calendario) saida.push(...avisosDeCalendario(e.hoje))
  if (e.extras) saida.push(...avisosExtras(e.extras))

  return saida.sort(
    (a, b) => PESO_NIVEL[a.nivel] - PESO_NIVEL[b.nivel] || Date.parse(a.quando) - Date.parse(b.quando) || a.chave.localeCompare(b.chave),
  )
}

/** Quantos avisos pedem atenção agora (o número em cima do sino). */
export function contarImportantes(avisos: AvisoPlataforma[]): number {
  return avisos.filter((a) => a.nivel !== 'info').length
}

/** Próxima vez que um aviso repetido deve aparecer, depois de `depoisDe`. */
export function proximaOcorrencia(quando: Date, repetir: RepeticaoAviso, depoisDe: Date): Date | null {
  if (repetir === 'nunca') return null
  const d = new Date(quando.getTime())
  let guarda = 0
  while (d.getTime() <= depoisDe.getTime() && guarda++ < 5000) {
    if (repetir === 'diario') d.setDate(d.getDate() + 1)
    else if (repetir === 'semanal') d.setDate(d.getDate() + 7)
    else {
      const diaOriginal = quando.getDate()
      d.setDate(1)
      d.setMonth(d.getMonth() + 1)
      const ultimo = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
      d.setDate(Math.min(diaOriginal, ultimo))
    }
  }
  return d
}

export function dataHora(iso: string): string {
  const d = new Date(iso)
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} às ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** "agora", "há 5 min", "há 3 horas", "há 2 dias", "em 4 dias". */
export function tempoRelativo(iso: string, agora: number): string {
  const t = Date.parse(iso.length === 10 ? `${iso}T12:00:00` : iso)
  const dif = agora - t
  const abs = Math.abs(dif)
  const min = Math.round(abs / 60_000)
  const horas = Math.round(abs / 3_600_000)
  const dias = Math.round(abs / 86_400_000)
  const texto = min < 1 ? 'agora' : min < 60 ? `${min} min` : horas < 24 ? `${horas} ${plural(horas, 'hora', 'horas')}` : `${dias} ${plural(dias, 'dia', 'dias')}`
  if (texto === 'agora') return texto
  return dif >= 0 ? `há ${texto}` : `em ${texto}`
}

/** Data de hoje no fuso da loja (Imperatriz, mesmo de Fortaleza). */
export function hojeNaLoja(agora = Date.now()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Fortaleza', year: 'numeric', month: '2-digit', day: '2-digit' }).format(agora)
}
