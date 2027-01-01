import { lerAvisosExtras } from '../lib/avisosExtrasDados'
import { lerEntregas } from '../lib/vendaExtrasApi'
import { enderecoPublico } from '../lib/enderecoPublico'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { codigoConsignacao } from '../lib/consignacao'
import { INTERVALO_PAINEL, useAtualizacaoAutomatica } from '../lib/sincronia'
import { mensagemErroAmigavel } from '../lib/erros'
import { avisosDeDesfecho, avisosNaTela } from '../lib/avisosChegaram'
import { rotuloCapacidade } from '../lib/vitrine'
import { sugestaoParaParado } from '../loja/lib/parados'
import { custoTotalAparelho } from '../lib/calculations'
import type { PontoHistorico } from '../lib/mercadoHistorico'
import { lerAlertaCaixa } from '../lib/previsaoDados'
import { souDonoDaLoja } from '../lib/donoDaLoja'
import { lerUltimoBackup } from '../lib/backup'
import { situacaoMei } from '../lib/vendaExtras'
import { chaveMes, mesAnterior, mesDe, nomeMes, orcamentosEmAlerta, type CategoriaGasto } from '../lib/gastos'
import { fixosParaRevisar, gastosQueDispararam } from '../lib/gastosPlano'
import type { ContaPagar } from '../types/domain'
import { acordar, adiar, lerHistorico, lerSoneca, registrarResolvidos, separarSoneca, type Resolvido, type Soneca } from '../lib/avisosExtras'
import {
  contarImportantes,
  hojeNaLoja,
  montarAvisos,
  proximaOcorrencia,
  type AreaAviso,
  type AvisoPlataforma,
  type AvisoProgramado,
  type EntradaAvisos,
  type RepeticaoAviso,
} from '../lib/avisosPlataforma'

/** Notificação que já foi mandada para o celular (histórico). */
export interface NotificacaoEnviada {
  id: string
  tipo: string
  titulo: string
  corpo: string
  enviado_em: string
}

export interface NovoAviso {
  titulo: string
  detalhe: string | null
  area: AreaAviso
  quando: string
  repetir: RepeticaoAviso
}

interface EstadoAvisos {
  carregando: boolean
  erro: string | null
  avisos: AvisoPlataforma[]
  /** Avisos adiados para amanhã ("lembrar amanhã"). */
  adiados: AvisoPlataforma[]
  historico: Resolvido[]
  adiar: (chave: string) => void
  acordar: (chave: string) => void
  importantes: number
  programados: AvisoProgramado[]
  enviadas: NotificacaoEnviada[]
  recarregar: () => Promise<void>
  criar: (a: NovoAviso) => Promise<{ error: string | null }>
  editar: (id: string, a: NovoAviso) => Promise<{ error: string | null }>
  apagar: (id: string) => Promise<{ error: string | null }>
  feito: (p: { id: string; quando: string; repetir: RepeticaoAviso }) => Promise<{ error: string | null }>
}

const CHAVE_DESFECHO = 'phoneitz-desfecho-avisado'

function desfechosJaMandados(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(CHAVE_DESFECHO) ?? '[]') as string[])
  } catch {
    return new Set()
  }
}

interface Dados {
  entrada: EntradaAvisos
  programados: AvisoProgramado[]
  enviadas: NotificacaoEnviada[]
}

async function lerDados(): Promise<{ dados: Dados | null; erro: string | null }> {
  const agora = Date.now()
  const { data: lojaId } = await supabase.rpc('phoneitz_current_loja_id')

  const db = supabase as unknown as SupabaseClient
  const [pagar, receber, estoque, config, programados, enviadas, consignadosRpc, consignacoes, caixaNegativo, dono] = await Promise.all([
    supabase.from('contas_pagar').select('id, descricao, valor, data_vencimento, status').eq('status', 'pendente').not('data_vencimento', 'is', null),
    supabase.from('contas_receber').select('id, descricao, cliente_nome, valor, data_vencimento, status').eq('status', 'pendente').not('data_vencimento', 'is', null),
    supabase.from('aparelhos').select('id, nome, modelo, data_compra').eq('status', 'em_estoque'),
    supabase.from('configuracoes').select('dias_estoque_parado_alerta').maybeSingle(),
    supabase.from('avisos_programados').select('id, titulo, detalhe, area, quando, repetir, concluido_em').is('concluido_em', null).order('quando'),
    supabase.from('notificacoes_log').select('id, tipo, titulo, corpo, enviado_em').order('enviado_em', { ascending: false }).limit(15),
    // Consignação (0052): quais aparelhos são de terceiros (todos da loja leem) e as consignações abertas (só o dono lê).
    db.rpc('phoneitz_consignados_na_loja'),
    db
      .from('consignacoes')
      .select('id, numero, dono_nome, status, vence_em, repasse, repasse_ate, aparelho:aparelhos(nome)')
      .in('status', ['na_loja', 'vendido']),
    // Previsão de caixa (30 dias, sem vender nada): só avisa se ficar negativo.
    lerAlertaCaixa(hojeNaLoja(agora), agora),
    // Lembrete do backup da semana: só para o dono.
    souDonoDaLoja(),
  ])
  // Entregas agendadas (0060): entram nos Avisos. Se a tabela ainda não existir, segue sem elas.
  const entregas = await lerEntregas()
    .then((r) => r.lista.filter((x) => x.status === 'agendada').map((x) => ({ id: x.id, cliente_nome: x.cliente_nome, descricao: x.descricao, quando: x.quando, local: x.local, status: x.status })))
    .catch(() => [])
  // Limite do MEI (só o dono): faturamento do ano, venda devolvida fora.
  let mei: EntradaAvisos['mei']
  if (dono) {
    try {
      const ano = hojeNaLoja(agora).slice(0, 4)
      const [vs, cfg] = await Promise.all([
        db.from('vendas').select('data_venda, status, itens:venda_itens(preco_unitario, quantidade)').gte('data_venda', `${ano}-01-01`),
        db.from('configuracoes').select('mei_aberto_em').maybeSingle(),
      ])
      if (!vs.error) {
        const s = situacaoMei({
          hoje: hojeNaLoja(agora),
          meiAbertoEm: (cfg.data as { mei_aberto_em?: string | null } | null)?.mei_aberto_em ?? null,
          vendas: ((vs.data ?? []) as { data_venda: string; status: string; itens: { preco_unitario: number | string; quantidade: number }[] | null }[])
            .filter((v) => v.status === 'concluida')
            .map((v) => ({ data_venda: v.data_venda, total: (v.itens ?? []).reduce((t, i) => t + Number(i.preco_unitario) * (i.quantidade || 1), 0) })),
        })
        mei = { faturado: s.faturado, limite: s.limite, nivel: s.nivel, texto: s.texto, ano: s.ano }
      }
    } catch {
      /* sem o aviso do MEI nesta leitura */
    }
  }
  // Orçamento dos gastos do mês (só o dono): avisa a partir de 80% e quando passa.
  let orcamentos: EntradaAvisos['orcamentos']
  let gastosDisparados: EntradaAvisos['gastosDisparados']
  let fixosRevisar: EntradaAvisos['fixosRevisar']
  if (dono && lojaId) {
    try {
      const hojeLoja = hojeNaLoja(agora)
      const m = mesDe(hojeLoja)
      const desde = mesAnterior(mesAnterior(mesAnterior(m)))
      const [gs, orc] = await Promise.all([
        db.from('contas_pagar').select('*').eq('loja_id', lojaId).neq('status', 'cancelada').gte('data_vencimento', `${chaveMes(desde)}-01`),
        db.from('orcamentos_gastos').select('categoria, valor').eq('loja_id', lojaId),
      ])
      const lim: Partial<Record<CategoriaGasto, number>> = {}
      for (const o of (orc.data ?? []) as { categoria: CategoriaGasto; valor: number | string }[]) lim[o.categoria] = Number(o.valor)
      const contas = (gs.data ?? []) as ContaPagar[]
      if (!gs.error && Object.keys(lim).length) {
        orcamentos = orcamentosEmAlerta(contas, m, lim).map((l) => ({ categoria: l.categoria, total: l.total, orcamento: l.orcamento ?? 0, nivel: l.nivel as 'perto' | 'passou', chaveMes: chaveMes(m), mes: nomeMes(m, false) }))
      }
      if (!gs.error) {
        // Gasto que disparou (+30% da média) e fixos que estão há 3 meses sem revisão (30/12/2026).
        gastosDisparados = gastosQueDispararam(contas, m).map((d) => ({ categoria: d.categoria, total: d.total, media: d.media, acima: d.acima, chaveMes: chaveMes(m), mes: nomeMes(m, false) }))
        fixosRevisar = fixosParaRevisar(contas, hojeLoja).map((f) => ({ serieId: f.serieId, descricao: f.descricao, valor: f.valor }))
      }
    } catch {
      /* sem o aviso de orçamento nesta leitura */
    }
  }
  const idsConsignados = new Set(((consignadosRpc.data ?? []) as { aparelho_id: string }[]).map((c) => c.aparelho_id))

  let loja: EntradaAvisos['loja'] = null
  let mercado: EntradaAvisos['mercado']
  let anunciosDaLoja: { id: string; codigo: string; nome: string; status: string; preco_desde: string | null }[] = []
  if (lojaId) {
    const [vl, va, vpend, vav, vmod, vpriv, custos, historico] = await Promise.all([
      supabase.from('vitrine_lojas').select('loja_id, whatsapp, taxas_bp').eq('loja_id', lojaId).maybeSingle(),
      supabase
        .from('vitrine_aparelhos')
        .select('id, aparelho_id, codigo, slug, status, condicao, modelo_slug, capacidade_gb, cor, excluido_em, publicado_em, reservado_em, vendido_em, preco_centavos, preco_mudou_em')
        .eq('loja_id', lojaId)
        .is('excluido_em', null),
      supabase.from('vitrine_pendencias').select('aparelho_id, nome, motivo').eq('loja_id', lojaId),
      supabase.from('vitrine_avisos').select('*').eq('loja_id', lojaId).order('criado_em', { ascending: false }).limit(200),
      supabase.from('vitrine_modelos').select('slug, nome, linha'),
      supabase.from('vitrine_lojas_privado').select('lucro_minimo_centavos').eq('loja_id', lojaId).maybeSingle(),
      supabase.from('aparelhos').select('id, custo_compra, custos_extras').in('status', ['em_estoque', 'reservado']),
      // Histórico da Tabela Semanal (0055). Antes da migração a tabela não existe: sem alerta de mercado, o resto segue.
      db
        .from('precos_mercado_historico')
        .select('modelo_slug, capacidade_gb, mediana_centavos, lido_em')
        .eq('loja_id', lojaId)
        .gte('lido_em', new Date(agora - 120 * 86_400_000).toISOString().slice(0, 10))
        .order('lido_em', { ascending: false })
        .limit(2000),
    ])
    if (!historico.error && va.data) {
      mercado = {
        historico: (historico.data ?? []) as PontoHistorico[],
        anuncios: va.data.map((a) => ({
          id: a.id,
          codigo: a.codigo,
          modelo_slug: a.modelo_slug,
          capacidade_gb: a.capacidade_gb,
          preco_centavos: a.preco_centavos,
          status: a.status,
          condicao: a.condicao,
        })),
      }
    }
    if (vl.data) {
      const modelos = new Map((vmod.data ?? []).map((m) => [m.slug, m]))
      const nomeModelo = (slug: string) => modelos.get(slug)?.nome ?? slug
      const linha = (slug: string) => modelos.get(slug)?.linha
      const aparelhos = va.data ?? []
      const pedidos = vav.data ?? []
      const pendentes = pedidos.filter((p) => !p.avisado_em)
      const mandados = desfechosJaMandados()
      const oque = (p: { modelo_slug: string | null; linha: string | null; capacidade_gb: number | null }) =>
        `${p.modelo_slug ? nomeModelo(p.modelo_slug) : `um ${p.linha ?? 'iPhone'}`}${p.capacidade_gb ? ` de ${rotuloCapacidade(p.capacidade_gb)}` : ''}`
      anunciosDaLoja = aparelhos.map((a) => ({
        id: a.id,
        codigo: a.codigo,
        nome: `${nomeModelo(a.modelo_slug)} ${rotuloCapacidade(a.capacidade_gb)} ${a.cor}`,
        status: a.status,
        preco_desde: a.preco_mudou_em ?? a.publicado_em,
      }))
      loja = {
        rascunhos: aparelhos.filter((a) => a.status === 'rascunho').length,
        pendencias: vpend.data ?? [],
        reservasEsquecidas: aparelhos
          .filter((a) => a.status === 'reservado' && a.reservado_em && agora - Date.parse(a.reservado_em) > 24 * 3_600_000)
          .map((a) => ({ id: a.id, aparelho_id: a.aparelho_id, codigo: a.codigo, reservado_em: a.reservado_em, nome: `${nomeModelo(a.modelo_slug)} ${rotuloCapacidade(a.capacidade_gb)} ${a.cor}` })),
        clientes: avisosNaTela(pendentes, aparelhos, linha, enderecoPublico()).map((aviso) => ({ aviso, oque: oque(aviso.pedido) })),
        desfechos: avisosDeDesfecho(pedidos, aparelhos, linha, nomeModelo, rotuloCapacidade).filter((d) => !mandados.has(d.chave)),
        whatsappFaltando: !vl.data.whatsapp,
        lucroMinimo: vpriv.data?.lucro_minimo_centavos ?? 25_000,
        paradosNoSite: (() => {
          const custoPor = new Map((custos.data ?? []).map((c) => [c.id, Math.round(custoTotalAparelho(c).toNumber() * 100)]))
          const lm = vpriv.data?.lucro_minimo_centavos ?? 25_000
          return aparelhos.filter((a) => !idsConsignados.has(a.aparelho_id)).flatMap((a) => {
            const sug = sugestaoParaParado({ ...a, custo_centavos: custoPor.get(a.aparelho_id) ?? null }, lm, new Date(agora))
            return sug
              ? [{ id: a.id, codigo: a.codigo, publicado_em: a.publicado_em, nome: `${nomeModelo(a.modelo_slug)} ${rotuloCapacidade(a.capacidade_gb)} ${a.cor}`, dias: sug.dias, atual: sug.atual, sugerido: sug.sugerido, lucro: sug.lucro }]
              : []
          })
        })(),
        taxasFaltando: (vl.data.taxas_bp ?? []).every((t) => t === null),
      }
    }
  }

  const extras =
    dono && lojaId && loja
      ? await lerAvisosExtras(
          lojaId,
          hojeNaLoja(agora),
          loja.lucroMinimo ?? 25_000,
          anunciosDaLoja,
        )
      : null
  // Só com tudo lido o histórico de resolvidos compara (leitura que falha não é aviso resolvido).
  const completo = !pagar.error && !receber.error && !estoque.error && !programados.error && !consignacoes.error && (!dono || (!!loja && !!extras))

  const erroPrincipal = programados.error
  const lista = (programados.data ?? []) as AvisoProgramado[]
  return {
    erro: erroPrincipal ? mensagemErroAmigavel(erroPrincipal) : null,
    dados: {
      entrada: {
        hoje: hojeNaLoja(agora),
        agora,
        contasPagar: ((pagar.data ?? []) as { id: string; descricao: string; valor: number; data_vencimento: string; status: string }[]),
        contasReceber: ((receber.data ?? []) as { id: string; descricao: string; cliente_nome: string | null; valor: number; data_vencimento: string; status: string }[]),
        aparelhosEmEstoque: (estoque.data ?? []).filter((a) => !idsConsignados.has(a.id)),
        diasParado: config.data?.dias_estoque_parado_alerta ?? 30,
        loja,
        mercado,
        caixaNegativo,
        backup: dono ? { ultimo: null } : undefined,
        mei,
        orcamentos,
        gastosDisparados,
        fixosRevisar,
        entregas,
        extras,
        completo,
        calendario: true,
        programados: lista,
        consignacoes: ((consignacoes.data ?? []) as unknown as { id: string; numero: number; dono_nome: string; status: string; vence_em: string; repasse: number | string | null; repasse_ate: string | null; aparelho: { nome: string } | null }[]).map((c) => ({
          id: c.id,
          codigo: codigoConsignacao(c.numero),
          dono: c.dono_nome,
          aparelho: c.aparelho?.nome ?? 'aparelho',
          status: c.status,
          vence_em: c.vence_em,
          repasse: c.repasse === null ? null : Number(c.repasse),
          repasse_ate: c.repasse_ate,
        })),
      },
      programados: lista,
      enviadas: enviadas.data ?? [],
    },
  }
}

const Contexto = createContext<EstadoAvisos | null>(null)

/** Lê os avisos uma vez para o app inteiro (o sino do menu e a aba Avisos usam o mesmo). */
export function AvisosProvider({ children }: { children: ReactNode }) {
  const [dados, setDados] = useState<Dados | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const [relogio, setRelogio] = useState(() => Date.now())

  const recarregar = useCallback(async () => {
    const r = await lerDados()
    if (r.dados) setDados(r.dados)
    setErro(r.erro)
    setCarregando(false)
    setRelogio(Date.now())
  }, [])

  useEffect(() => {
    void recarregar()
  }, [recarregar])
  useAtualizacaoAutomatica(recarregar, INTERVALO_PAINEL)

  // Um aviso programado aparece na hora certa mesmo sem recarregar a tela.
  useEffect(() => {
    const t = window.setInterval(() => setRelogio(Date.now()), 30_000)
    return () => window.clearInterval(t)
  }, [])

  // O backup feito agora some com o lembrete na hora.
  useEffect(() => {
    const ver = () => setRelogio(Date.now())
    window.addEventListener('phoneitz-backup', ver)
    return () => window.removeEventListener('phoneitz-backup', ver)
  }, [])

  const avisos = useMemo(
    () =>
      dados
        ? montarAvisos({ ...dados.entrada, agora: relogio, hoje: hojeNaLoja(relogio), backup: dados.entrada.backup ? { ultimo: lerUltimoBackup() } : undefined })
        : [],
    [dados, relogio],
  )

  const [soneca, setSoneca] = useState<Soneca>(lerSoneca)
  const [historico, setHistorico] = useState<Resolvido[]>(lerHistorico)
  useEffect(() => {
    if (dados?.entrada.completo) setHistorico(registrarResolvidos(avisos, new Date().toISOString()))
  }, [avisos, dados])
  const { ativos, adiados } = useMemo(() => separarSoneca(avisos, soneca, hojeNaLoja(relogio)), [avisos, soneca, relogio])

  const criar = useCallback(
    async (a: NovoAviso) => {
      const { error } = await supabase.from('avisos_programados').insert(a)
      if (error) return { error: mensagemErroAmigavel(error) }
      await recarregar()
      return { error: null }
    },
    [recarregar],
  )

  const editar = useCallback(
    async (id: string, a: NovoAviso) => {
      const { error } = await supabase.from('avisos_programados').update({ ...a, notificado_para: null }).eq('id', id)
      if (error) return { error: mensagemErroAmigavel(error) }
      await recarregar()
      return { error: null }
    },
    [recarregar],
  )

  const apagar = useCallback(
    async (id: string) => {
      const { error } = await supabase.from('avisos_programados').delete().eq('id', id)
      if (error) return { error: mensagemErroAmigavel(error) }
      await recarregar()
      return { error: null }
    },
    [recarregar],
  )

  const feito = useCallback(
    async (p: { id: string; quando: string; repetir: RepeticaoAviso }) => {
      const proxima = proximaOcorrencia(new Date(p.quando), p.repetir, new Date())
      const mudanca = proxima ? { quando: proxima.toISOString() } : { concluido_em: new Date().toISOString() }
      const { error } = await supabase.from('avisos_programados').update(mudanca).eq('id', p.id)
      if (error) return { error: mensagemErroAmigavel(error) }
      await recarregar()
      return { error: null }
    },
    [recarregar],
  )

  const valor: EstadoAvisos = {
    carregando,
    erro,
    avisos: ativos,
    adiados,
    historico,
    adiar: (chave) => setSoneca(adiar(chave, hojeNaLoja())),
    acordar: (chave) => setSoneca(acordar(chave)),
    importantes: contarImportantes(ativos),
    programados: dados?.programados ?? [],
    enviadas: dados?.enviadas ?? [],
    recarregar,
    criar,
    editar,
    apagar,
    feito,
  }

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export function useAvisos(): EstadoAvisos {
  const c = useContext(Contexto)
  if (!c) throw new Error('useAvisos precisa estar dentro de AvisosProvider')
  return c
}
