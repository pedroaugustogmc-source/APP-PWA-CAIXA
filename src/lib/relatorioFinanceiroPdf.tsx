// Relatório financeiro do mês em PDF (pedido do Pedro, 24/12/2026): o Financeiro completo do mês,
// para guardar ou mandar ao contador. Feito no próprio celular, sem servidor. Carregado só ao tocar no botão.
// Documento interno: não é nota fiscal.

import { Document, Font, Image, Page, StyleSheet, Text, View, pdf } from '@react-pdf/renderer'
import type Decimal from 'decimal.js'
import fonte400 from '../fonts/ibm-plex-sans-latin-400-normal.woff?url'
import fonte500 from '../fonts/ibm-plex-sans-latin-500-normal.woff?url'
import fonte600 from '../fonts/ibm-plex-sans-latin-600-normal.woff?url'
import { dentroDoPeriodo, vendasNoPeriodo, type PeriodoFiltro } from './dashboard'
import { calcularMargemVenda } from './calculations'
import { formatBRL, formatDate } from './format'
import { caixaAtual, dinheiroParado, divisaoDoLucro, nomeDoMes, reservaGarantia, resumoDoMes, totalFixasPorMes, type EntradaFinanceiro } from './resumoFinanceiro'
import type { VendaCompleta } from '../types/domain'

let fontesProntas = false
export function registrarFontes() {
  if (fontesProntas) return
  Font.register({
    family: 'Plex',
    fonts: [
      { src: fonte400, fontWeight: 400 },
      { src: fonte500, fontWeight: 500 },
      { src: fonte600, fontWeight: 600 },
    ],
  })
  Font.registerHyphenationCallback((palavra) => [palavra])
  fontesProntas = true
}

export const COR = { creme: '#f9f7f2', grafite: '#2c2d2b', suave: '#5f5d58', linha: '#e3dfd6', papel: '#fffefb', ok: '#2f5d3a', perda: '#a3361a' }

export const s = StyleSheet.create({
  pagina: { backgroundColor: COR.creme, color: COR.grafite, fontFamily: 'Plex', fontSize: 9.5, paddingTop: 34, paddingBottom: 56, paddingHorizontal: 36 },
  topo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 },
  marca: { flexDirection: 'row', alignItems: 'center' },
  marcaNome: { fontSize: 15, fontWeight: 600, marginLeft: 7, letterSpacing: -0.2 },
  topoDireita: { fontSize: 8.5, color: COR.suave, textAlign: 'right' },
  titulo: { fontSize: 24, fontWeight: 600, letterSpacing: -0.6 },
  subtitulo: { fontSize: 10.5, color: COR.suave, marginTop: 4, marginBottom: 16 },
  grade: { flexDirection: 'row', marginBottom: 10 },
  caixa: { flex: 1, backgroundColor: COR.papel, borderWidth: 1, borderColor: COR.linha, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 12 },
  rotulo: { fontSize: 7.5, color: COR.suave, textTransform: 'uppercase', letterSpacing: 0.8 },
  grande: { fontSize: 15, fontWeight: 600, marginTop: 4, letterSpacing: -0.3 },
  nota: { fontSize: 7.5, color: COR.suave, marginTop: 2 },
  secao: { fontSize: 7.5, color: COR.suave, textTransform: 'uppercase', letterSpacing: 1, marginTop: 14, marginBottom: 6 },
  bloco: { backgroundColor: COR.papel, borderWidth: 1, borderColor: COR.linha, borderRadius: 10, paddingVertical: 6, paddingHorizontal: 12 },
  linha: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: COR.linha },
  linhaFim: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  total: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5, fontWeight: 600 },
  cab: { flexDirection: 'row', paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: COR.linha, fontSize: 7.5, color: COR.suave, textTransform: 'uppercase', letterSpacing: 0.6 },
  cel: { paddingRight: 6 },
  vazio: { fontSize: 9, color: COR.suave, paddingVertical: 5 },
  rodape: { position: 'absolute', bottom: 24, left: 36, right: 36, flexDirection: 'row', justifyContent: 'space-between', fontSize: 7.5, color: COR.suave, borderTopWidth: 1, borderTopColor: COR.linha, paddingTop: 8 },
})

const r$ = (v: Decimal | number) => formatBRL(v)
const menos = (v: Decimal) => (v.isZero() ? r$(v) : `− ${r$(v)}`)

export function Linha({ a, b, ultimo, cor }: { a: string; b: string; ultimo?: boolean; cor?: string }) {
  return (
    <View style={ultimo ? s.linhaFim : s.linha}>
      <Text style={{ color: COR.suave, flex: 1, paddingRight: 8 }}>{a}</Text>
      <Text style={cor ? { color: cor } : {}}>{b}</Text>
    </View>
  )
}

function nomeItens(v: VendaCompleta): string {
  const nomes = v.itens.map((i) => {
    const it = i as typeof i & { aparelho?: { nome?: string | null } | null; acessorio?: { nome?: string | null } | null }
    return (it.aparelho?.nome || it.acessorio?.nome || (i.aparelho_id ? 'Aparelho' : 'Acessório')).trim()
  })
  return nomes.join(', ')
}

function lucroDaVenda(v: VendaCompleta): Decimal {
  return calcularMargemVenda({
    itens: v.itens.map((i) => ({ precoUnitario: i.preco_unitario, custoUnitario: i.custo_unitario_snapshot, quantidade: i.quantidade })),
    pagamentos: v.pagamentos.map((p) => ({ valor: p.valor, taxaPct: p.taxa_pct })),
    tradeIns: v.tradeIn ? [{ valorAvaliacao: v.tradeIn.valor_avaliacao }] : [],
    comissaoVendedorValor: v.comissao_vendedor_valor,
  }).margemVenda
}

function receitaDaVenda(v: VendaCompleta): number {
  return v.itens.reduce((t, i) => t + Number(i.preco_unitario) * i.quantidade, 0)
}

export function nomeArquivoRelatorio(periodo: PeriodoFiltro): string {
  const [ano, mes] = periodo.inicio.split('-')
  return `PhoneItz - Financeiro ${mes}-${ano}.pdf`
}

export async function gerarRelatorioFinanceiro(dados: { entrada: EntradaFinanceiro; periodo: PeriodoFiltro; hoje: string }, simboloUrl = '/marca/simbolo.png'): Promise<Blob> {
  registrarFontes()
  const { entrada, periodo, hoje } = dados
  const mes = resumoDoMes(entrada, periodo)
  const caixa = caixaAtual(entrada, hoje)
  const divisao = divisaoDoLucro(mes.lucroLiquido, entrada.config)
  const garantia = reservaGarantia(entrada, periodo, hoje)
  const parado = dinheiroParado(entrada.aparelhos, caixa, hoje)
  const fixasPagar = totalFixasPorMes(entrada.contasPagar)
  const fixasReceber = totalFixasPorMes(entrada.contasReceber)
  const vendas = vendasNoPeriodo(entrada.vendas, periodo).sort((a, b) => a.data_venda.localeCompare(b.data_venda))
  const pagas = entrada.contasPagar.filter((c) => c.status === 'quitada' && c.data_pagamento && dentroDoPeriodo(c.data_pagamento, periodo)).sort((a, b) => a.data_pagamento!.localeCompare(b.data_pagamento!))
  const recebidas = entrada.contasReceber.filter((c) => c.status === 'quitada' && c.data_recebimento && dentroDoPeriodo(c.data_recebimento, periodo))
  const abertasPagar = entrada.contasPagar.filter((c) => c.status === 'pendente' && c.data_vencimento <= periodo.fim)
  const abertasReceber = entrada.contasReceber.filter((c) => c.status === 'pendente' && c.data_vencimento <= periodo.fim)
  const retiradas = entrada.retiradas.filter((r) => dentroDoPeriodo(r.data, periodo)).sort((a, b) => a.data.localeCompare(b.data))
  const titulo = nomeDoMes(periodo)
  const tituloMaiusc = titulo.charAt(0).toUpperCase() + titulo.slice(1)

  const simbolo = await fetch(simboloUrl).then((r) => (r.ok ? r.blob() : null)).catch(() => null)
  const simboloDataUrl = simbolo
    ? await new Promise<string | null>((ok) => {
        const leitor = new FileReader()
        leitor.onload = () => ok(typeof leitor.result === 'string' ? leitor.result : null)
        leitor.onerror = () => ok(null)
        leitor.readAsDataURL(simbolo)
      })
    : null

  const documento = (
    <Document title={`PhoneItz · Financeiro de ${titulo}`} author="PhoneItz" creator="PhoneItz" producer="PhoneItz" language="pt-BR">
      <Page size="A4" style={s.pagina} wrap>
        <View style={s.topo} fixed>
          <View style={s.marca}>
            {simboloDataUrl && <Image src={simboloDataUrl} style={{ width: 13, height: 21.6 }} />}
            <Text style={s.marcaNome}>PhoneItz</Text>
          </View>
          <Text style={s.topoDireita}>Relatório financeiro{'\n'}{tituloMaiusc}</Text>
        </View>

        <Text style={s.titulo}>Financeiro de {titulo}</Text>
        <Text style={s.subtitulo}>Gerado em {formatDate(hoje)}. Documento interno, sem valor fiscal.</Text>

        <View style={s.grade}>
          <View style={[s.caixa, { marginRight: 8 }]}>
            <Text style={s.rotulo}>Lucro líquido</Text>
            <Text style={[s.grande, { color: mes.lucroLiquido.isNegative() ? COR.perda : COR.ok }]}>{r$(mes.lucroLiquido)}</Text>
            <Text style={s.nota}>{mes.pctMeta !== null ? `${mes.pctMeta}% da meta de ${r$(mes.meta)}` : 'sem meta definida'}</Text>
          </View>
          <View style={[s.caixa, { marginRight: 8 }]}>
            <Text style={s.rotulo}>Saldo do mês</Text>
            <Text style={[s.grande, { color: mes.saldoMes.isNegative() ? COR.perda : COR.grafite }]}>{r$(mes.saldoMes)}</Text>
            <Text style={s.nota}>entrou {r$(mes.entradas.total)}</Text>
          </View>
          <View style={s.caixa}>
            <Text style={s.rotulo}>Caixa hoje</Text>
            <Text style={s.grande}>{caixa ? r$(caixa.saldo) : '—'}</Text>
            <Text style={s.nota}>{caixa ? `desde ${formatDate(caixa.desde)}` : 'caixa inicial não informado'}</Text>
          </View>
        </View>

        <Text style={s.secao} minPresenceAhead={60}>Lucro do mês</Text>
        <View style={s.bloco}>
          <Linha a={`Lucro bruto das vendas (${mes.qtdVendas} ${mes.qtdVendas === 1 ? 'venda' : 'vendas'}, ${mes.aparelhosVendidos} ${mes.aparelhosVendidos === 1 ? 'aparelho' : 'aparelhos'}), já sem custo, taxas e comissão`} b={r$(mes.lucroVendas)} />
          <Linha a="Despesas pagas no mês" b={menos(mes.despesas)} />
          <View style={s.total}><Text>Lucro líquido</Text><Text>{r$(mes.lucroLiquido)}</Text></View>
        </View>

        <Text style={s.secao} minPresenceAhead={60}>Entradas e saídas</Text>
        <View style={s.bloco}>
          <Linha a="Vendas (já sem a taxa da maquininha)" b={r$(mes.entradas.vendas)} />
          <Linha a="Recebimentos" b={r$(mes.entradas.recebimentos)} />
          <Linha a="Compra de aparelhos" b={menos(mes.saidas.compras)} />
          <Linha a="Contas pagas" b={menos(mes.saidas.contasPagas)} />
          {!mes.saidas.comissoes.isZero() && <Linha a="Comissões" b={menos(mes.saidas.comissoes)} />}
          {!mes.saidas.repasses.isZero() && <Linha a="Repasses a donos (consignação)" b={menos(mes.saidas.repasses)} />}
          <Linha a="Retiradas pessoais" b={menos(mes.retiradas)} />
          <View style={s.total}><Text>Saldo do mês</Text><Text>{r$(mes.saldoMes)}</Text></View>
        </View>

        {divisao && (
          <>
            <Text style={s.secao} minPresenceAhead={60}>Divisão do lucro</Text>
            <View style={s.bloco}>
              <Linha a={`Reinvestir na loja (${divisao.pcts.reinvestir.toLocaleString('pt-BR')}%)`} b={r$(divisao.reinvestir)} />
              <Linha a={`Bezerros (${divisao.pcts.bezerros.toLocaleString('pt-BR')}%)`} b={r$(divisao.bezerros)} />
              <Linha a={`Pessoal (${divisao.pcts.pessoal.toLocaleString('pt-BR')}%)`} b={r$(divisao.pessoal)} ultimo />
            </View>
          </>
        )}

        {garantia && (
          <>
            <Text style={s.secao} minPresenceAhead={60}>Reserva de garantia</Text>
            <View style={s.bloco}>
              <Linha a={`Separar pelas vendas do mês (${r$(garantia.porAparelho)} por aparelho)`} b={r$(garantia.separarNoMes)} />
              <Linha a="Acumulado" b={r$(garantia.acumulado)} />
              <Linha a='Já usado (categoria "Garantia")' b={menos(garantia.usado)} />
              <View style={s.total}><Text>Saldo da reserva</Text><Text>{r$(garantia.saldo)}</Text></View>
            </View>
          </>
        )}

        <Text style={s.secao} minPresenceAhead={60}>Vendas do mês</Text>
        <View style={s.bloco}>
          <View style={s.cab}>
            <Text style={[s.cel, { width: 52 }]}>Dia</Text>
            <Text style={[s.cel, { flex: 1 }]}>Itens</Text>
            <Text style={[s.cel, { width: 90 }]}>Cliente</Text>
            <Text style={[s.cel, { width: 70, textAlign: 'right' }]}>Valor</Text>
            <Text style={{ width: 66, textAlign: 'right' }}>Lucro</Text>
          </View>
          {vendas.length === 0 && <Text style={s.vazio}>Nenhuma venda no mês.</Text>}
          {vendas.map((v, i) => {
            const l = lucroDaVenda(v)
            return (
              <View key={v.id} style={i === vendas.length - 1 ? s.linhaFim : s.linha} wrap={false}>
                <Text style={[s.cel, { width: 52 }]}>{formatDate(v.data_venda).slice(0, 5)}</Text>
                <Text style={[s.cel, { flex: 1 }]}>{nomeItens(v)}</Text>
                <Text style={[s.cel, { width: 90, color: COR.suave }]}>{v.cliente_nome?.trim() || '—'}</Text>
                <Text style={[s.cel, { width: 70, textAlign: 'right' }]}>{r$(receitaDaVenda(v))}</Text>
                <Text style={{ width: 66, textAlign: 'right', color: l.isNegative() ? COR.perda : COR.ok }}>{r$(l)}</Text>
              </View>
            )
          })}
        </View>

        <Text style={s.secao} minPresenceAhead={60}>Contas pagas</Text>
        <View style={s.bloco}>
          {pagas.length === 0 && <Text style={s.vazio}>Nenhuma conta paga no mês.</Text>}
          {pagas.map((c, i) => (
            <Linha key={c.id} a={`${formatDate(c.data_pagamento!).slice(0, 5)} · ${c.descricao}${c.categoria ? ` (${c.categoria})` : ''}${c.recorrente ? ' · mensal' : ''}`} b={r$(c.valor)} ultimo={i === pagas.length - 1} />
          ))}
        </View>

        <Text style={s.secao} minPresenceAhead={60}>Recebimentos</Text>
        <View style={s.bloco}>
          {recebidas.length === 0 && <Text style={s.vazio}>Nenhum recebimento no mês.</Text>}
          {recebidas.map((c, i) => (
            <Linha key={c.id} a={`${formatDate(c.data_recebimento!).slice(0, 5)} · ${c.cliente_nome ? `${c.cliente_nome}: ` : ''}${c.descricao}`} b={r$(c.valor)} ultimo={i === recebidas.length - 1} />
          ))}
        </View>

        <Text style={s.secao} minPresenceAhead={60}>Em aberto até o fim do mês</Text>
        <View style={s.bloco}>
          <Linha a={`A pagar (${abertasPagar.length})`} b={r$(abertasPagar.reduce((t, c) => t + Number(c.valor), 0))} />
          <Linha a={`A receber (${abertasReceber.length})`} b={r$(abertasReceber.reduce((t, c) => t + Number(c.valor), 0))} />
          <Linha a={`Contas fixas por mês: a pagar (${fixasPagar.quantidade})`} b={r$(fixasPagar.total)} />
          <Linha a={`Contas fixas por mês: a receber (${fixasReceber.quantidade})`} b={r$(fixasReceber.total)} ultimo />
        </View>

        <Text style={s.secao} minPresenceAhead={60}>Retiradas pessoais</Text>
        <View style={s.bloco}>
          {retiradas.length === 0 && <Text style={s.vazio}>Nenhuma retirada no mês.</Text>}
          {retiradas.map((r, i) => (
            <Linha key={r.id} a={`${formatDate(r.data).slice(0, 5)}${r.descricao ? ` · ${r.descricao}` : ''}`} b={r$(r.valor)} ultimo={i === retiradas.length - 1} />
          ))}
        </View>

        <Text style={s.secao} minPresenceAhead={60}>Dinheiro parado no estoque</Text>
        <View style={s.bloco}>
          <Linha a={`${parado.quantidade} ${parado.quantidade === 1 ? 'aparelho' : 'aparelhos'}, em média ${parado.mediaDias} ${parado.mediaDias === 1 ? 'dia' : 'dias'} no estoque`} b={r$(parado.total)} ultimo={parado.itens.length === 0} />
          {parado.itens.slice(0, 10).map((i, k) => (
            <Linha key={i.id} a={`${i.nome} · ${i.dias} dias${i.pctCapital !== null ? ` · ${i.pctCapital}% do capital` : ''}`} b={r$(i.custo)} ultimo={k === Math.min(parado.itens.length, 10) - 1} />
          ))}
        </View>

        <View style={s.rodape} fixed>
          <Text>PhoneItz · Imperatriz-MA · documento interno, sem valor fiscal</Text>
          <Text render={({ pageNumber, totalPages }) => `${pageNumber} de ${totalPages}`} />
        </View>
      </Page>
    </Document>
  )
  return pdf(documento).toBlob()
}

export function entregarArquivo(blob: Blob, nomeArquivo: string) {
  const arquivo = new File([blob], nomeArquivo, { type: blob.type })
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean }
  if (nav.canShare?.({ files: [arquivo] }) && /iPhone|iPad|Android/i.test(navigator.userAgent)) {
    nav.share({ files: [arquivo], title: nomeArquivo }).catch(() => undefined)
    return
  }
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = nomeArquivo
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export async function baixarRelatorioFinanceiro(dados: { entrada: EntradaFinanceiro; periodo: PeriodoFiltro; hoje: string }): Promise<void> {
  const blob = await gerarRelatorioFinanceiro(dados)
  entregarArquivo(blob, nomeArquivoRelatorio(dados.periodo))
}
