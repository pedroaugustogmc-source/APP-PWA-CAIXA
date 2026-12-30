import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { CASHBACK_LIGADO } from '../../lib/recursos'
import { Card, CardLabel } from '../Card'
import { Field, inputClass } from '../Field'
import { DateInput } from '../DateInput'
import { Button } from '../Button'
import { ErrorMessage } from '../ErrorMessage'
import { IconPlus } from '../icons'
import { formatBRL } from '../../lib/format'
import { somar, toMoney } from '../../lib/money'
import { calcularMargemVenda, custoTotalAparelho, todayISO, valorAvaliacaoDepreciacaoLinear } from '../../lib/calculations'
import { imeiValido } from '../../lib/luhn'
import { supabase } from '../../lib/supabase'
import type { Json } from '../../types/database'
import type { Acessorio, Aparelho, Categoria, CondicaoAparelho, DepreciacaoModelo, FormaPagamento } from '../../types/domain'
import type { NovaVendaInput } from '../../hooks/useVendas'
import {
  CHECKLIST_ENTREGA,
  checklistCompleto,
  clienteConhecido,
  descontoDaVenda,
  descontoDoItem,
  faltasDoChecklist,
  textoClienteConhecido,
  textoDesconto,
  travasDaVenda,
  vendaCasada,
  type Checklist,
  type VendaHistorico,
} from '../../lib/vendaExtras'
import { salvarExtrasVenda } from '../../lib/vendaExtrasApi'

/**
 * Telemetria mínima pra diagnosticar o bug de "falta bater com o total" que
 * resistiu a várias correções remotas sem conseguir reproduzir no
 * dispositivo real que relatou — grava o estado exato da tela no instante
 * em que a validação falha, em vez de continuar adivinhando a partir de
 * print de tela. Fire-and-forget: nunca atrapalha o fluxo da pessoa, nem se
 * a gravação falhar (sem internet, por exemplo).
 */
function registrarDiagnostico(detalhe: Record<string, unknown>) {
  void supabase
    .from('diagnostico_eventos')
    .insert({ tipo: 'venda_pagamento_nao_bate', detalhe: detalhe as unknown as Json })
    .then(
      () => {},
      () => {},
    )
}

const CONDICAO_LABELS: Record<CondicaoAparelho, string> = {
  novo: 'Lacrado',
  seminovo: 'Seminovo',
  vitrine: 'Vitrine',
  defeito: 'Com defeito',
}

// 'outro' não entra aqui — é reservado pra venda histórica migrada do Catira
// Control (ver FormaPagamento em types/domain.ts), nunca selecionável numa venda nova.
const FORMA_PAGAMENTO_OPTIONS: { value: FormaPagamento; label: string }[] = [
  { value: 'dinheiro', label: 'Dinheiro' },
  { value: 'pix', label: 'Pix' },
  { value: 'cartao_debito', label: 'Cartão de débito' },
  { value: 'cartao_credito', label: 'Cartão de crédito' },
  { value: 'boleto', label: 'Boleto' },
  { value: 'financiamento', label: 'Financiamento' },
]

/** O que a tela de nova venda recebe ao terminar, para oferecer o lançamento em A receber. */
export interface VendaConcluida {
  vendaId?: string
  clienteNome: string | null
  clienteContato: string | null
  descricao: string
  total: number
  /** Checklist e desconto gravados junto (false: a venda entrou, mas o checklist não). */
  extrasSalvos?: boolean
}

interface ItemCarrinho {
  key: string
  aparelhoId?: string
  acessorioId?: string
  nome: string
  /** Nome sem o IMEI (para os avisos e o desconto). */
  nomeCurto: string
  quantidade: number
  quantidadeDisponivel: number
  precoUnitario: number
  custoUnitario: number
  /** Preço anunciado (Loja ou preço de catálogo): base do desconto dado. */
  precoTabela: number | null
}

interface PagamentoLinha {
  id: string
  forma: FormaPagamento
  valor: number
  parcelas: number
  taxaPct: number
}

interface Props {
  aparelhosDisponiveis: Aparelho[]
  acessoriosDisponiveis: Acessorio[]
  categorias: Categoria[]
  depreciacoes: DepreciacaoModelo[]
  comissaoPctPadrao: number
  cashbackPctPadrao: number
  /** Veio do botão "Vendido" num card de aparelho (EstoqueAparelhosPage): já entra no carrinho, só falta o preço. */
  aparelhoInicialId?: string
  /** Preço anunciado na Loja (reais) por aparelho do estoque: base do desconto (pedido do Pedro, 25/12/2026). */
  precosAnunciados?: Record<string, number>
  /** Compras anteriores e clientes, para reconhecer o cliente pelo telefone. */
  historico?: VendaHistorico[]
  clientes?: { nome: string; contato: string | null }[]
  onConcluir: (input: NovaVendaInput) => Promise<{ error: string | null; vendaId?: string }>
  onSucesso: (venda?: VendaConcluida) => void
}

function itemDoAparelho(aparelho: Aparelho, anunciado?: number): ItemCarrinho {
  // Preço da Loja (o que o cliente viu) ou, sem anúncio, o preço de catálogo do estoque.
  const tabela = anunciado && anunciado > 0 ? anunciado : aparelho.preco_sugerido != null && Number(aparelho.preco_sugerido) > 0 ? Number(aparelho.preco_sugerido) : null
  return {
    key: `aparelho:${aparelho.id}`,
    aparelhoId: aparelho.id,
    nome: `${aparelho.nome} (IMEI ${aparelho.imei ?? 'não informado'})`,
    nomeCurto: aparelho.nome,
    quantidade: 1,
    quantidadeDisponivel: 1,
    // Já vem preenchido com o preço anunciado — a pessoa não precisa digitar de novo; se vendeu por outro valor,
    // é só editar o campo (e o desconto aparece na hora).
    precoUnitario: tabela ?? 0,
    custoUnitario: custoTotalAparelho(aparelho).toNumber(),
    precoTabela: tabela,
  }
}

export function NovaVendaWizard({
  aparelhosDisponiveis,
  acessoriosDisponiveis,
  categorias,
  depreciacoes,
  comissaoPctPadrao,
  cashbackPctPadrao,
  aparelhoInicialId,
  precosAnunciados = {},
  historico = [],
  clientes = [],
  onConcluir,
  onSucesso,
}: Props) {
  const hoje = todayISO()
  const [clienteNome, setClienteNome] = useState('')
  const [clienteContato, setClienteContato] = useState('')
  const [observacoes, setObservacoes] = useState('')
  const [dataVenda, setDataVenda] = useState(todayISO())
  // Sem padrão salvo (ou valor inválido) a comissão começa em 0, nunca em "NaN".
  const [comissaoPct, setComissaoPct] = useState(() => (Number.isFinite(Number(comissaoPctPadrao)) ? Number(comissaoPctPadrao) * 100 : 0))
  const [cashbackPct, setCashbackPct] = useState(cashbackPctPadrao * 100)

  const [carrinho, setCarrinho] = useState<ItemCarrinho[]>(() => {
    const aparelho = aparelhoInicialId ? aparelhosDisponiveis.find((a) => a.id === aparelhoInicialId) : undefined
    return aparelho ? [itemDoAparelho(aparelho, precosAnunciados[aparelho.id])] : []
  })
  const [pagamentos, setPagamentos] = useState<PagamentoLinha[]>([])

  const [tradeInAtivo, setTradeInAtivo] = useState(false)
  const [tradeInNome, setTradeInNome] = useState('')
  const [tradeInModelo, setTradeInModelo] = useState('')
  const [tradeInCor, setTradeInCor] = useState('')
  const [tradeInCapacidadeGb, setTradeInCapacidadeGb] = useState('')
  const [tradeInBateriaSaude, setTradeInBateriaSaude] = useState('')
  const [tradeInImei, setTradeInImei] = useState('')
  const [tradeInImei2, setTradeInImei2] = useState('')
  const [tradeInCategoriaId, setTradeInCategoriaId] = useState('')
  const [tradeInCondicao, setTradeInCondicao] = useState<CondicaoAparelho>('seminovo')
  const [tradeInMesesUso, setTradeInMesesUso] = useState(0)
  const [tradeInValorAvaliacao, setTradeInValorAvaliacao] = useState(0)

  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  // Checklist de entrega e travas contra erro de digitação (pedido do Pedro, 25/12/2026, noite).
  const [checklist, setChecklist] = useState<Checklist>({})
  const [conferidas, setConferidas] = useState<Set<string>>(() => new Set())
  const [tentou, setTentou] = useState(false)

  const idsNoCarrinho = new Set(carrinho.filter((i) => i.aparelhoId).map((i) => i.aparelhoId))
  const aparelhosParaAdicionar = aparelhosDisponiveis.filter((a) => !idsNoCarrinho.has(a.id))

  function adicionarAparelho(aparelho: Aparelho) {
    setCarrinho((prev) => [...prev, itemDoAparelho(aparelho, precosAnunciados[aparelho.id])])
  }

  function adicionarAcessorio(acessorio: Acessorio) {
    setCarrinho((prev) => {
      const existente = prev.find((i) => i.acessorioId === acessorio.id)
      if (existente) {
        return prev.map((i) =>
          i.acessorioId === acessorio.id ? { ...i, quantidade: Math.min(i.quantidade + 1, i.quantidadeDisponivel) } : i,
        )
      }
      return [
        ...prev,
        {
          key: `acessorio:${acessorio.id}`,
          acessorioId: acessorio.id,
          nome: acessorio.nome,
          nomeCurto: acessorio.nome,
          quantidade: 1,
          quantidadeDisponivel: acessorio.quantidade_estoque,
          precoUnitario: acessorio.preco_venda,
          custoUnitario: acessorio.custo_unitario,
          precoTabela: Number(acessorio.preco_venda) > 0 ? Number(acessorio.preco_venda) : null,
        },
      ]
    })
  }

  function alterarQuantidadeItem(key: string, quantidade: number) {
    setCarrinho((prev) =>
      prev.map((i) => (i.key === key ? { ...i, quantidade: Math.max(1, Math.min(quantidade, i.quantidadeDisponivel)) } : i)),
    )
  }

  function alterarPrecoItem(key: string, preco: number) {
    setCarrinho((prev) => prev.map((i) => (i.key === key ? { ...i, precoUnitario: preco } : i)))
  }

  function removerItem(key: string) {
    setCarrinho((prev) => prev.filter((i) => i.key !== key))
  }

  // Começa já com o valor que falta cobrir (mesma conta do botão "restante"),
  // em vez de 0 — uma linha de pagamento adicionada na mão e esquecida em
  // R$0,00 travava a confirmação da venda com "falta bater com o total" sem
  // nenhuma pista de que bastava preencher esse campo.
  function adicionarPagamento() {
    setPagamentos((prev) => {
      const somaExistente = somar(prev.map((p) => p.valor))
      const restante = receitaTotal.minus(somaExistente).minus(tradeInValor)
      const valorInicial = restante.greaterThan(0) ? restante.toNumber() : 0
      return [...prev, { id: crypto.randomUUID(), forma: 'dinheiro', valor: valorInicial, parcelas: 1, taxaPct: 0 }]
    })
  }

  function atualizarPagamento(id: string, patch: Partial<PagamentoLinha>) {
    setPagamentos((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)))
  }

  function removerPagamento(id: string) {
    setPagamentos((prev) => prev.filter((p) => p.id !== id))
  }

  const receitaTotal = useMemo(
    () => somar(carrinho.map((i) => toMoney(i.precoUnitario).times(i.quantidade))),
    [carrinho],
  )

  const tradeInValor = tradeInAtivo ? toMoney(tradeInValorAvaliacao) : toMoney(0)

  /**
   * Pagamentos "de verdade" pra calcular margem, validar e confirmar a
   * venda — nunca o estado `pagamentos` cru. Cobre o valor em dois casos
   * que travavam a confirmação com "falta bater com o total" sem nenhuma
   * pista visual de como resolver:
   *
   * Nenhuma linha: cria uma em dinheiro cobrindo o que falta (o efeito
   * abaixo já faz isso visualmente também, mas aqui garante mesmo que ele
   * ainda não tenha rodado nesse render).
   *
   * Exatamente 1 linha que não bate com o total: uma linha criada na mão
   * pelo botão "adicionar" e esquecida em R$0 (ou com qualquer outro valor
   * errado) nunca era tocada pelo efeito de auto-preenchimento, que só mexe
   * numa linha que ELE MESMO criou. Com 1 única linha é inequívoco que essa
   * é a forma de pagamento inteira da venda — corrige pra bater. Com 2+
   * linhas não mexe sozinho: pode ser um pagamento dividido de propósito e
   * só incompleto, e aí quem decide qual valor ajustar é a pessoa.
   */
  const pagamentosEfetivos = useMemo((): PagamentoLinha[] => {
    const faltante = receitaTotal.minus(tradeInValor)
    const faltanteValor = faltante.greaterThan(0) ? faltante.toNumber() : 0

    if (pagamentos.length === 0) {
      if (faltanteValor <= 0) return pagamentos
      return [{ id: crypto.randomUUID(), forma: 'dinheiro', valor: faltanteValor, parcelas: 1, taxaPct: 0 }]
    }

    const unico = pagamentos.length === 1 ? pagamentos[0] : undefined
    if (unico && faltanteValor > 0 && unico.valor !== faltanteValor) {
      return [{ ...unico, valor: faltanteValor }]
    }

    return pagamentos
  }, [pagamentos, receitaTotal, tradeInValor])

  // Preenche sozinho o pagamento (dinheiro, valor = total menos trade-in)
  // assim que a pessoa informa o preço — o caso mais comum é venda à vista
  // num pagamento só, e sem isso dava a entender que só faltava o preço pra
  // confirmar, quando na real a validação também exige uma forma de
  // pagamento que bata com o total, passo que não tinha nenhuma pista
  // visual. Continua ressincronizando esse valor em qualquer mudança no
  // total (novo item, preço editado, trade-in ligado/desligado) enquanto
  // for a única linha e a pessoa não tiver editado o valor dela na mão — a
  // partir do momento que ela edita, some o controle e não brigamos mais
  // com a escolha dela.
  const autoPagamentoRef = useRef<{ id: string; valor: number } | null>(null)
  useEffect(() => {
    const faltante = receitaTotal.minus(tradeInValor)
    const faltanteValor = faltante.greaterThan(0) ? faltante.toNumber() : 0

    if (pagamentos.length === 0) {
      if (faltanteValor <= 0) return
      const id = crypto.randomUUID()
      autoPagamentoRef.current = { id, valor: faltanteValor }
      setPagamentos([{ id, forma: 'dinheiro', valor: faltanteValor, parcelas: 1, taxaPct: 0 }])
      return
    }

    const unico = pagamentos.length === 1 ? pagamentos[0] : null
    if (!unico || faltanteValor <= 0 || unico.valor === faltanteValor) return

    // Sincroniza enquanto for a única linha e (a) foi este efeito que criou
    // ela, e a pessoa ainda não editou o valor na mão; ou (b) está em R$0 —
    // ninguém registra de propósito uma forma de pagamento com valor zero
    // pra uma venda com total positivo, então uma linha nessas condições só
    // pode ser uma criada na mão (botão "adicionar") e esquecida sem
    // preencher. A partir do momento que a pessoa edita pra qualquer valor
    // diferente de zero, para de mexer: aí o controle é todo dela.
    const criadaPorEsteEfeitoENaoEditada = autoPagamentoRef.current?.id === unico.id && unico.valor === autoPagamentoRef.current.valor
    if (criadaPorEsteEfeitoENaoEditada || unico.valor === 0) {
      autoPagamentoRef.current = { id: unico.id, valor: faltanteValor }
      setPagamentos([{ ...unico, valor: faltanteValor }])
    }
  }, [receitaTotal, tradeInValor, pagamentos])

  function restanteParaPagamento(pagamentoId: string) {
    const somaOutros = somar(pagamentos.filter((p) => p.id !== pagamentoId).map((p) => p.valor))
    const restante = receitaTotal.minus(somaOutros).minus(tradeInValor)
    return restante.isNegative() ? toMoney(0) : restante
  }

  const comissaoValor = useMemo(
    () => receitaTotal.times(comissaoPct).dividedBy(100).toDecimalPlaces(2),
    [receitaTotal, comissaoPct],
  )

  const cashbackValor = useMemo(
    () => receitaTotal.times(cashbackPct).dividedBy(100).toDecimalPlaces(2),
    [receitaTotal, cashbackPct],
  )

  const margem = useMemo(
    () =>
      calcularMargemVenda({
        itens: carrinho.map((i) => ({ precoUnitario: i.precoUnitario, custoUnitario: i.custoUnitario, quantidade: i.quantidade })),
        pagamentos: pagamentosEfetivos.map((p) => ({ valor: p.valor, taxaPct: toMoney(p.taxaPct).dividedBy(100) })),
        tradeIns: tradeInAtivo ? [{ valorAvaliacao: tradeInValorAvaliacao }] : [],
        comissaoVendedorValor: comissaoValor,
      }),
    [carrinho, pagamentosEfetivos, tradeInAtivo, tradeInValorAvaliacao, comissaoValor],
  )

  const regraTradeIn = tradeInModelo
    ? depreciacoes.find((d) => d.modelo === tradeInModelo && d.condicao === tradeInCondicao)
    : undefined
  const valorSugeridoTradeIn = regraTradeIn
    ? valorAvaliacaoDepreciacaoLinear(regraTradeIn.valor_base, regraTradeIn.depreciacao_mensal_pct, tradeInMesesUso)
    : null

  const modelosComRegra = [...new Set(depreciacoes.map((d) => d.modelo))].sort()

  // Lote "vendas" (pedido do Pedro, 25/12/2026, noite): desconto, venda casada, cliente conhecido, travas e checklist.
  const temAparelho = carrinho.some((i) => i.aparelhoId)
  const itensPreco = carrinho.map((i) => ({ nome: i.nomeCurto, quantidade: i.quantidade, precoTabela: i.precoTabela, precoVendido: i.precoUnitario, custo: i.custoUnitario, aparelho: !!i.aparelhoId }))
  const desconto = descontoDaVenda(itensPreco)
  const travas = travasDaVenda({ itens: itensPreco, dataVenda, hoje })
  const chaveTrava = (t: { id: string; texto: string }) => `${t.id}|${t.texto}`
  const casada = useMemo(
    () =>
      vendaCasada(
        acessoriosDisponiveis.map((a) => ({ id: a.id, nome: a.nome, custo_unitario: Number(a.custo_unitario) || 0, preco_venda: Number(a.preco_venda) || 0, quantidade_estoque: Number(a.quantidade_estoque) || 0 })),
      ),
    [acessoriosDisponiveis],
  )
  const casadaIds = [casada.capa?.id, casada.carregador?.id].filter((x): x is string => !!x)
  const casadaNoCarrinho = casadaIds.length === 2 && casadaIds.every((id) => carrinho.some((i) => i.acessorioId === id))
  const faltamDaCasada = casadaIds.filter((id) => !carrinho.some((i) => i.acessorioId === id))
  const conhecido = useMemo(() => clienteConhecido(clienteContato, historico, clientes), [clienteContato, historico, clientes])
  const vendaAntigaPossivel = /^\d{4}-\d{2}-\d{2}$/.test(dataVenda) && dataVenda < hoje
  const checklistEfetivo: Checklist = vendaAntigaPossivel ? checklist : { ...checklist, venda_antiga: false }

  function adicionarCasada() {
    for (const id of faltamDaCasada) {
      const a = acessoriosDisponiveis.find((x) => x.id === id)
      if (a) adicionarAcessorio(a)
    }
  }

  function validar(pagamentosParaValidar: PagamentoLinha[]): string | null {
    if (carrinho.length === 0) return 'Adicione ao menos um item à venda.'
    if (carrinho.some((i) => i.precoUnitario <= 0)) return 'Informe o preço de venda de todos os itens.'
    if (tradeInAtivo) {
      if (!tradeInNome.trim()) return 'Informe o nome do aparelho recebido na troca.'
      if (!tradeInModelo.trim()) return 'Informe o modelo do aparelho recebido na troca.'
      if (!imeiValido(tradeInImei.trim())) return 'IMEI do aparelho recebido na troca é inválido: confira os 15 dígitos.'
      if (tradeInValorAvaliacao <= 0) return 'Informe o valor de avaliação do trade-in.'
    }
    const bloqueio = travas.find((t) => t.tipo === 'bloqueia')
    if (bloqueio) return bloqueio.texto
    if (travas.some((t) => t.tipo === 'confirmar' && !conferidas.has(chaveTrava(t)))) return 'Confira os avisos de valor no fim da página e marque "Conferi, está certo" antes de concluir.'
    if (temAparelho && !checklistCompleto(checklistEfetivo)) return `Falta marcar no checklist de entrega: ${faltasDoChecklist(checklistEfetivo).join('; ')}.`
    const margemEfetiva = calcularMargemVenda({
      itens: carrinho.map((i) => ({ precoUnitario: i.precoUnitario, custoUnitario: i.custoUnitario, quantidade: i.quantidade })),
      pagamentos: pagamentosParaValidar.map((p) => ({ valor: p.valor, taxaPct: toMoney(p.taxaPct).dividedBy(100) })),
      tradeIns: tradeInAtivo ? [{ valorAvaliacao: tradeInValorAvaliacao }] : [],
      comissaoVendedorValor: comissaoValor,
    })
    if (!margemEfetiva.bateComReceita) {
      return 'A soma dos pagamentos (+ trade-in, se houver) precisa bater exatamente com o total da venda.'
    }
    return null
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setTentou(true)
    const pagamentosParaEnviar = pagamentosEfetivos
    const mensagem = validar(pagamentosParaEnviar)
    if (mensagem) {
      setError(mensagem)
      if (mensagem.startsWith('A soma dos pagamentos')) {
        registrarDiagnostico({
          mensagem,
          buildId: __BUILD_ID__,
          userAgent: navigator.userAgent,
          aparelhoInicialId: aparelhoInicialId ?? null,
          receitaTotal: receitaTotal.toNumber(),
          tradeInAtivo,
          tradeInValor: tradeInValor.toNumber(),
          carrinho: carrinho.map((i) => ({ key: i.key, precoUnitario: i.precoUnitario, quantidade: i.quantidade })),
          pagamentosEstadoCru: pagamentos.map((p) => ({ id: p.id, forma: p.forma, valor: p.valor, parcelas: p.parcelas, taxaPct: p.taxaPct })),
          pagamentosEfetivosEnviados: pagamentosParaEnviar.map((p) => ({ id: p.id, forma: p.forma, valor: p.valor })),
        })
      }
      return
    }
    setSubmitting(true)
    setError(null)

    const { error, vendaId } = await onConcluir({
      clienteNome: clienteNome.trim() || null,
      clienteContato: clienteContato.trim() || null,
      observacoes: observacoes.trim() || null,
      dataVenda,
      comissaoVendedorPct: comissaoPct / 100,
      comissaoVendedorValor: comissaoValor,
      cashbackPct: CASHBACK_LIGADO && clienteContato.trim() ? cashbackPct / 100 : null,
      itens: carrinho.map((i) => ({
        aparelhoId: i.aparelhoId,
        acessorioId: i.acessorioId,
        quantidade: i.quantidade,
        precoUnitario: i.precoUnitario,
      })),
      pagamentos: pagamentosParaEnviar.map((p) => ({ forma: p.forma, valor: p.valor, parcelas: p.parcelas, taxaPct: p.taxaPct / 100 })),
      tradeIn: tradeInAtivo
        ? {
            valorAvaliacao: tradeInValorAvaliacao,
            aparelhoRecebido: {
              nome: tradeInNome.trim(),
              modelo: tradeInModelo.trim(),
              cor: tradeInCor.trim() || null,
              capacidadeGb: tradeInCapacidadeGb ? Number(tradeInCapacidadeGb) : null,
              bateriaSaude: tradeInBateriaSaude ? Number(tradeInBateriaSaude) : null,
              imei: tradeInImei.trim(),
              imei2: tradeInImei2.trim() || null,
              categoriaId: tradeInCategoriaId || null,
              condicao: tradeInCondicao,
            },
          }
        : null,
    })

    if (error) {
      setSubmitting(false)
      setError(error)
      return
    }
    // Checklist de entrega, preço anunciado (desconto) e venda casada ficam guardados na venda.
    const extras = vendaId
      ? await salvarExtrasVenda(vendaId, {
          checklist: temAparelho ? checklistEfetivo : {},
          itens: carrinho.map((i) => ({
            aparelho_id: i.aparelhoId ?? null,
            acessorio_id: i.acessorioId ?? null,
            nome: i.nomeCurto,
            quantidade: i.quantidade,
            preco_tabela: i.precoTabela,
            preco_vendido: i.precoUnitario,
            custo: i.custoUnitario,
          })),
          vendaCasada: casadaNoCarrinho,
        })
      : { error: 'sem venda' }
    setSubmitting(false)
    onSucesso({
      vendaId,
      clienteNome: clienteNome.trim() || null,
      clienteContato: clienteContato.trim() || null,
      descricao: `Venda: ${carrinho.map((i) => i.nomeCurto).join(', ')}`.slice(0, 140),
      total: receitaTotal.toNumber(),
      extrasSalvos: !extras.error,
    })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Card className="space-y-3">
        <CardLabel>Cliente e data</CardLabel>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Nome do cliente">
            <input type="text" placeholder="Opcional" value={clienteNome} onChange={(e) => setClienteNome(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Contato">
            <input type="text" inputMode="tel" placeholder="Opcional" value={clienteContato} onChange={(e) => setClienteContato(e.target.value)} className={inputClass} />
          </Field>
        </div>
        {conhecido && (
          <div className="rounded-2xl bg-creme px-3.5 py-2.5 text-[13.5px] leading-snug text-grafite" data-cliente-conhecido>
            <p>{textoClienteConhecido(conhecido)}</p>
            {conhecido.nome && clienteNome.trim().toLowerCase() !== conhecido.nome.toLowerCase() && (
              <button type="button" onClick={() => setClienteNome(conhecido.nome ?? '')} className="mt-1 text-[13px] font-medium text-terracota underline underline-offset-2" data-usar-nome>
                Usar o nome {conhecido.nome}
              </button>
            )}
          </div>
        )}
        <Field label="Data da venda">
          <DateInput required max={hoje} value={dataVenda} onChange={(e) => setDataVenda(e.target.value)} />
        </Field>
        <Field label="Observações">
          <textarea value={observacoes} onChange={(e) => setObservacoes(e.target.value)} className={inputClass} rows={2} />
        </Field>
      </Card>

      <Card className="space-y-3">
        <CardLabel>Itens da venda</CardLabel>

        {carrinho.length > 0 && (
          <ul className="space-y-2">
            {carrinho.map((item) => (
              <li key={item.key} className="rounded-2xl bg-slate-50 p-2.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 truncate text-sm font-medium text-slate-800">{item.nome}</p>
                  <button
                    type="button"
                    onClick={() => removerItem(item.key)}
                    aria-label="Remover item"
                    className="shrink-0 rounded-full p-1 text-lg leading-none text-slate-500 transition-colors hover:bg-slate-200 hover:text-loss"
                  >
                    ×
                  </button>
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  {item.quantidadeDisponivel > 1 && (
                    <input
                      type="number"
                      min={1}
                      max={item.quantidadeDisponivel}
                      step={1}
                      value={item.quantidade}
                      onChange={(e) => alterarQuantidadeItem(item.key, Number(e.target.value))}
                      className={`${inputClass} w-16! shrink-0`}
                      aria-label="Quantidade"
                    />
                  )}
                  <input
                    type="number"
                    min={0}
                    step={0.01}
                    inputMode="decimal"
                    autoFocus={item.aparelhoId === aparelhoInicialId}
                    onFocus={(e) => e.target.select()}
                    placeholder="Preço unitário (R$)"
                    value={item.precoUnitario || ''}
                    onChange={(e) => alterarPrecoItem(item.key, Number(e.target.value))}
                    className={inputClass}
                  />
                </div>
                {(() => {
                  const d = item.precoUnitario > 0 ? descontoDoItem({ nome: item.nomeCurto, quantidade: item.quantidade, precoTabela: item.precoTabela, precoVendido: item.precoUnitario, custo: item.custoUnitario }) : null
                  if (d) return <p className="mt-1.5 text-[12.5px] font-medium leading-snug text-alerta" data-desconto-item>{textoDesconto(d)}</p>
                  if (item.aparelhoId && item.precoTabela) return <p className="mt-1 text-[12px] text-suave" data-preco-anunciado>Preço anunciado: {formatBRL(item.precoTabela)}</p>
                  return null
                })()}
              </li>
            ))}
          </ul>
        )}

        <div>
          <p className="mb-1.5 text-xs font-medium text-slate-500">Aparelhos em estoque</p>
          {aparelhosParaAdicionar.length === 0 && <p className="text-xs text-slate-500">Nenhum aparelho disponível.</p>}
          <div className="flex flex-wrap gap-1.5">
            {aparelhosParaAdicionar.map((aparelho) => (
              <button
                key={aparelho.id}
                type="button"
                onClick={() => adicionarAparelho(aparelho)}
                className="rounded-full border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50"
              >
                + {aparelho.nome}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-1.5 text-xs font-medium text-slate-500">Acessórios em estoque</p>
          {acessoriosDisponiveis.filter((a) => a.quantidade_estoque > 0).length === 0 && (
            <p className="text-xs text-slate-500">Nenhum acessório disponível.</p>
          )}
          <div className="flex flex-wrap gap-1.5">
            {acessoriosDisponiveis
              .filter((a) => a.quantidade_estoque > 0)
              .map((acessorio) => (
                <button
                  key={acessorio.id}
                  type="button"
                  onClick={() => adicionarAcessorio(acessorio)}
                  className="rounded-full border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50"
                >
                  + {acessorio.nome}
                </button>
              ))}
          </div>
        </div>
      </Card>

      {temAparelho && (
        <Card className="space-y-3">
          <div data-venda-casada={casada.falta.length === 2 ? 'sem-acessorios' : casadaNoCarrinho ? 'na-venda' : 'sugestao'}>
            <CardLabel>Capa e carregador junto</CardLabel>
            {casada.falta.length === 2 ? (
              <p className="text-[13.5px] leading-snug text-suave">Cadastre uma capa e um carregador em Acessórios (com custo e preço) para ver aqui quanto você ganharia vendendo junto. Película fica de fora.</p>
            ) : (
              <div className="space-y-3">
                <ul className="divide-y divide-linha text-[13.5px]">
                  {[casada.capa, casada.carregador]
                    .filter((a): a is NonNullable<typeof a> => !!a)
                    .map((a) => (
                      <li key={a.id} className="flex items-baseline justify-between gap-3 py-1.5">
                        <span className="min-w-0 truncate text-grafite">{a.nome}</span>
                        <span className="shrink-0 tabular-nums text-suave">
                          custo {formatBRL(a.custo_unitario)} · vende {formatBRL(a.preco_venda)}
                        </span>
                      </li>
                    ))}
                </ul>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-2xl bg-creme px-2 py-2">
                    <p className="text-[11.5px] text-suave">Custo</p>
                    <p className="text-[15px] font-semibold tabular-nums text-grafite" data-casada-custo>{formatBRL(casada.custo)}</p>
                  </div>
                  <div className="rounded-2xl bg-creme px-2 py-2">
                    <p className="text-[11.5px] text-suave">Cliente paga</p>
                    <p className="text-[15px] font-semibold tabular-nums text-grafite">{formatBRL(casada.preco)}</p>
                  </div>
                  <div className="rounded-2xl bg-creme px-2 py-2">
                    <p className="text-[11.5px] text-suave">Lucro a mais</p>
                    <p className={`text-[15px] font-semibold tabular-nums ${casada.lucro < 0 ? 'text-loss' : 'text-profit'}`} data-casada-lucro>{formatBRL(casada.lucro)}</p>
                  </div>
                </div>
                {casada.falta.length === 1 && <p className="text-[12.5px] text-suave">Falta cadastrar {casada.falta[0] === 'capa' ? 'uma capa' : 'um carregador'} em Acessórios (sem película).</p>}
                {casadaNoCarrinho ? (
                  <p className="text-[13px] font-medium text-profit" data-casada-ok>Na venda: mais {formatBRL(casada.lucro)} de lucro.</p>
                ) : (
                  faltamDaCasada.length > 0 && (
                    <Button type="button" size="sm" variant="secondary" onClick={adicionarCasada} data-adicionar-casada>
                      <IconPlus className="h-3.5 w-3.5" /> {faltamDaCasada.length === 2 ? 'Colocar capa e carregador' : 'Colocar na venda'}
                    </Button>
                  )
                )}
              </div>
            )}
          </div>
        </Card>
      )}

      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <CardLabel>Pagamentos</CardLabel>
          <button
            type="button"
            onClick={adicionarPagamento}
            className="flex items-center gap-1 text-xs font-semibold text-slate-600 transition-colors hover:text-slate-900"
          >
            <IconPlus className="h-3.5 w-3.5" /> adicionar
          </button>
        </div>

        {pagamentos.length === 0 && <p className="text-xs text-slate-500">Adicione ao menos uma forma de pagamento (ou use só trade-in).</p>}

        <div className="space-y-2.5">
          {pagamentos.map((p) => (
            <div key={p.id} className="rounded-2xl bg-slate-50 p-2.5">
              <div className="grid grid-cols-2 gap-2">
                <select value={p.forma} onChange={(e) => atualizarPagamento(p.id, { forma: e.target.value as FormaPagamento })} className={inputClass}>
                  {FORMA_PAGAMENTO_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <div className="flex gap-1">
                  <input
                    type="number"
                    min={0}
                    step={0.01}
                    inputMode="decimal"
                    placeholder="Valor (R$)"
                    value={p.valor || ''}
                    onChange={(e) => atualizarPagamento(p.id, { valor: Number(e.target.value) })}
                    className={inputClass}
                  />
                  <button
                    type="button"
                    onClick={() => atualizarPagamento(p.id, { valor: restanteParaPagamento(p.id).toNumber() })}
                    className="shrink-0 rounded-full border border-slate-300 px-2 text-[11px] font-medium text-slate-600 transition-colors hover:border-slate-400 hover:bg-white"
                  >
                    restante
                  </button>
                </div>
              </div>
              <div className="mt-2 grid grid-cols-[1fr_1fr_auto] gap-2">
                <input
                  type="number"
                  min={1}
                  step={1}
                  placeholder="Parcelas"
                  value={p.parcelas}
                  onChange={(e) => atualizarPagamento(p.id, { parcelas: Number(e.target.value) })}
                  className={inputClass}
                />
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={0.01}
                  inputMode="decimal"
                  placeholder="Taxa (%)"
                  value={p.taxaPct || ''}
                  onChange={(e) => atualizarPagamento(p.id, { taxaPct: Number(e.target.value) })}
                  className={inputClass}
                />
                <button
                  type="button"
                  onClick={() => removerPagamento(p.id)}
                  aria-label="Remover pagamento"
                  className="shrink-0 rounded-full p-1.5 text-lg leading-none text-slate-500 transition-colors hover:bg-slate-200 hover:text-loss"
                >
                  ×
                </button>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card className="space-y-3">
        <label className="flex items-center justify-between">
          <span className="text-sm font-medium text-slate-700">Receber aparelho usado na troca (trade-in)</span>
          <input type="checkbox" checked={tradeInAtivo} onChange={(e) => setTradeInAtivo(e.target.checked)} className="h-5 w-5 accent-slate-900" />
        </label>

        {tradeInAtivo && (
          <div className="space-y-2.5 border-t border-slate-100 pt-3">
            <div className="grid grid-cols-2 gap-2">
              <Field label="Nome">
                <input type="text" value={tradeInNome} onChange={(e) => setTradeInNome(e.target.value)} className={inputClass} />
              </Field>
              <Field label="Modelo">
                <input
                  type="text"
                  list="modelos-depreciacao"
                  value={tradeInModelo}
                  onChange={(e) => setTradeInModelo(e.target.value)}
                  className={inputClass}
                />
                <datalist id="modelos-depreciacao">
                  {modelosComRegra.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Field label="Cor">
                <input type="text" placeholder="Opcional" value={tradeInCor} onChange={(e) => setTradeInCor(e.target.value)} className={inputClass} />
              </Field>
              <Field label="Capacidade (GB)">
                <input
                  type="number"
                  min={1}
                  step={1}
                  placeholder="Opcional"
                  value={tradeInCapacidadeGb}
                  onChange={(e) => setTradeInCapacidadeGb(e.target.value)}
                  className={inputClass}
                />
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Field label="IMEI">
                <input type="text" inputMode="numeric" value={tradeInImei} onChange={(e) => setTradeInImei(e.target.value)} className={inputClass} />
              </Field>
              <Field label="IMEI 2">
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="Opcional"
                  value={tradeInImei2}
                  onChange={(e) => setTradeInImei2(e.target.value)}
                  className={inputClass}
                />
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Field label="Saúde da bateria (%)">
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={1}
                  placeholder="Opcional"
                  value={tradeInBateriaSaude}
                  onChange={(e) => setTradeInBateriaSaude(e.target.value)}
                  className={inputClass}
                />
              </Field>
              <Field label="Categoria">
                <select value={tradeInCategoriaId} onChange={(e) => setTradeInCategoriaId(e.target.value)} className={inputClass}>
                  <option value="">Nenhuma</option>
                  {categorias.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </select>
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Field label="Condição">
                <select value={tradeInCondicao} onChange={(e) => setTradeInCondicao(e.target.value as CondicaoAparelho)} className={inputClass}>
                  {Object.entries(CONDICAO_LABELS).map(([valor, label]) => (
                    <option key={valor} value={valor}>
                      {label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Meses de uso estimados">
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={tradeInMesesUso}
                  onChange={(e) => setTradeInMesesUso(Number(e.target.value))}
                  className={inputClass}
                />
              </Field>
            </div>

            {valorSugeridoTradeIn && (
              <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-3 py-2 text-sm">
                <span className="text-slate-600">Sugestão pela regra de depreciação: {formatBRL(valorSugeridoTradeIn)}</span>
                <button
                  type="button"
                  onClick={() => setTradeInValorAvaliacao(valorSugeridoTradeIn.toNumber())}
                  className="shrink-0 text-xs font-semibold text-slate-700 underline"
                >
                  usar
                </button>
              </div>
            )}

            <Field label="Valor de avaliação do trade-in (R$)">
              <input
                type="number"
                min={0}
                step={0.01}
                inputMode="decimal"
                value={tradeInValorAvaliacao || ''}
                onChange={(e) => setTradeInValorAvaliacao(Number(e.target.value))}
                className={inputClass}
              />
            </Field>
          </div>
        )}
      </Card>

      <Card className="space-y-3">
        <CardLabel>Comissão do vendedor</CardLabel>
        <Field label="Percentual sobre a receita (%)">
          <input
            type="number"
            min={0}
            max={100}
            step={0.01}
            inputMode="decimal"
            value={comissaoPct || ''}
            onChange={(e) => setComissaoPct(Number.isFinite(Number(e.target.value)) ? Number(e.target.value) : 0)}
            className={inputClass}
          />
        </Field>
        <div className="flex items-center justify-between text-sm text-slate-600">
          <span>Valor da comissão</span>
          <strong className="tabular-nums text-slate-900">{formatBRL(comissaoValor)}</strong>
        </div>
      </Card>

      {CASHBACK_LIGADO && (
        <Card className="space-y-3">
          <CardLabel>Cashback</CardLabel>
          {!clienteContato.trim() && (
            <p className="text-xs text-slate-500">Preencha o contato do cliente (acima) pra poder creditar cashback nesta venda.</p>
          )}
          <Field label="Percentual sobre a receita (%)">
            <input
              type="number"
              min={0}
              max={100}
              step={0.01}
              inputMode="decimal"
              disabled={!clienteContato.trim()}
              value={cashbackPct || ''}
              onChange={(e) => setCashbackPct(Number(e.target.value))}
              className={inputClass}
            />
          </Field>
          <div className="flex items-center justify-between text-sm text-slate-600">
            <span>Cashback creditado ao cliente</span>
            <strong className="tabular-nums text-slate-900">{formatBRL(clienteContato.trim() ? cashbackValor : 0)}</strong>
          </div>
        </Card>
      )}

      {temAparelho && (
        <Card className="space-y-2.5">
          <div data-checklist-entrega={checklistCompleto(checklistEfetivo) ? 'completo' : 'faltando'} className="space-y-2.5">
            <div>
              <p className="text-[16px] font-medium text-grafite">Checklist de entrega</p>
              <p className="mt-0.5 text-[12.5px] leading-snug text-suave">Marque na frente do cliente, antes de entregar. Fica guardado na venda.</p>
            </div>
            {vendaAntigaPossivel && (
              <label className="flex min-h-11 items-center gap-3 rounded-2xl bg-creme px-3.5 py-2 text-[13.5px] text-grafite">
                <input type="checkbox" checked={checklist.venda_antiga === true} onChange={(e) => {
                    setChecklist((c) => ({ ...c, venda_antiga: e.target.checked }))
                    setError(null)
                  }} className="h-5 w-5 shrink-0 accent-grafite" data-checklist-antiga />
                Venda antiga: o aparelho já foi entregue
              </label>
            )}
            {!checklistEfetivo.venda_antiga &&
              CHECKLIST_ENTREGA.map((i) => (
                <label
                  key={i.id}
                  className={`flex min-h-11 items-center gap-3 rounded-2xl border px-3.5 py-2 text-[14px] ${checklist[i.id] ? 'border-grafite/25 bg-creme text-grafite' : tentou ? 'border-loss/50 text-grafite' : 'border-linha text-grafite'}`}
                >
                  <input type="checkbox" checked={checklist[i.id] === true} onChange={(e) => {
                      setChecklist((c) => ({ ...c, [i.id]: e.target.checked }))
                      setError(null)
                    }} className="h-5 w-5 shrink-0 accent-grafite" data-checklist-item={i.id} />
                  {i.titulo}
                </label>
              ))}
          </div>
        </Card>
      )}

      <Card className="space-y-2 bg-slate-50">
        <div className="flex items-center justify-between text-sm">
          <span className="text-slate-600">Receita total</span>
          <strong className="tabular-nums text-slate-900">{formatBRL(margem.receitaTotal)}</strong>
        </div>
        <div className="flex items-center justify-between text-sm">
          <span className="text-slate-600">Custo total</span>
          <strong className="tabular-nums text-slate-900">{formatBRL(margem.custoTotal)}</strong>
        </div>
        <div className="flex items-center justify-between text-sm">
          <span className="text-slate-600">Taxas de pagamento</span>
          <strong className="tabular-nums text-slate-900">{formatBRL(margem.taxasTotal)}</strong>
        </div>
        {desconto.total > 0 && (
          <div className="flex items-center justify-between text-sm" data-desconto-total>
            <span className="text-slate-600">Desconto dado (saiu do lucro)</span>
            <strong className="tabular-nums text-alerta">{formatBRL(desconto.total)}</strong>
          </div>
        )}
        <div className="flex items-center justify-between border-t border-slate-200 pt-2 text-base">
          <span className="font-semibold text-slate-800">Margem da venda</span>
          <strong className={`tabular-nums ${margem.margemVenda.isNegative() ? 'text-loss' : 'text-profit'}`}>
            {formatBRL(margem.margemVenda)}
          </strong>
        </div>
        <div className={`flex items-center justify-between text-xs ${margem.bateComReceita ? 'text-slate-500' : 'text-loss font-medium'}`}>
          <span>Pagamentos + trade-in</span>
          <span className="tabular-nums">{formatBRL(margem.somaPagamentosETradeIns)}</span>
        </div>
        {!margem.bateComReceita && carrinho.length > 0 && (
          <p className="text-xs font-medium text-loss">
            Falta bater com a receita total ({formatBRL(margem.receitaTotal)}) pra poder confirmar a venda.
          </p>
        )}
      </Card>

      {travas.length > 0 && (
        <div className="space-y-3 rounded-3xl border border-loss/40 bg-loss/[0.05] p-4" role="group" aria-label="Confira antes de concluir" data-travas>
          <p className="text-[14px] font-semibold text-loss">Confira antes de concluir</p>
          {travas.map((t) => (
            <div key={t.id} data-trava={t.id}>
              <p className="text-[13.5px] leading-snug text-grafite">{t.texto}</p>
              {t.tipo === 'confirmar' && (
                <label className="mt-1.5 flex min-h-10 items-center gap-2.5 text-[13.5px] font-medium text-grafite">
                  <input
                    type="checkbox"
                    checked={conferidas.has(chaveTrava(t))}
                    onChange={(e) =>
                      setConferidas((s) => {
                        setError(null)
                        const n = new Set(s)
                        if (e.target.checked) n.add(chaveTrava(t))
                        else n.delete(chaveTrava(t))
                        return n
                      })
                    }
                    className="h-5 w-5 shrink-0 accent-grafite"
                    data-trava-conferi
                  />
                  Conferi, está certo
                </label>
              )}
            </div>
          ))}
        </div>
      )}

      {error && <ErrorMessage message={error} />}

      <Button type="submit" variant="primary" fullWidth disabled={submitting}>
        {submitting ? 'Concluindo venda…' : 'Confirmar venda'}
      </Button>
    </form>
  )
}
