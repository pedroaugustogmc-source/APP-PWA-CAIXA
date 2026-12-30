// Fechamento dos gastos do mês em PDF, para o contador (pedido do Pedro, 30/12/2026).
// Mesmo visual do relatório financeiro; feito no próprio celular e carregado só ao tocar no botão.

import { Document, Image, Page, Text, View, pdf } from '@react-pdf/renderer'
import { COR, Linha, entregarArquivo, registrarFontes, s } from './relatorioFinanceiroPdf'
import { formatBRL, formatDate } from './format'
import { categoriaDoGasto, nomeMes, resumoGastos, rotuloForma, gastosDoMes, type CategoriaGasto, type MesRef } from './gastos'
import type { ContaPagar } from '../types/domain'

export function nomeArquivoFechamento(m: MesRef): string {
  return `PhoneItz - Gastos ${String(m.mes).padStart(2, '0')}-${m.ano}.pdf`
}

export async function gerarFechamentoGastos(dados: { contas: ContaPagar[]; mes: MesRef; hoje: string; orcamentos: Partial<Record<CategoriaGasto, number>>; vendas: number }, simboloUrl = '/marca/simbolo.png'): Promise<Blob> {
  registrarFontes()
  const { contas, mes, hoje } = dados
  const resumo = resumoGastos(contas, mes, dados.orcamentos, dados.vendas)
  const itens = [...gastosDoMes(contas, mes)].reverse()
  const semComp = itens.filter((g) => !g.comprovante_path).length
  const titulo = nomeMes(mes)
  const simbolo = await fetch(simboloUrl).then((r) => (r.ok ? r.blob() : null)).catch(() => null)
  const simboloDataUrl = simbolo
    ? await new Promise<string | null>((ok) => {
        const leitor = new FileReader()
        leitor.onload = () => ok(typeof leitor.result === 'string' ? leitor.result : null)
        leitor.onerror = () => ok(null)
        leitor.readAsDataURL(simbolo)
      })
    : null
  const r$ = (v: number) => formatBRL(v)
  const col = { data: { width: 52 }, desc: { flex: 1 }, cat: { width: 110 }, forma: { width: 70 }, comp: { width: 46 }, valor: { width: 70, textAlign: 'right' as const } }

  const documento = (
    <Document title={`PhoneItz · Gastos de ${titulo}`} author="PhoneItz" creator="PhoneItz" producer="PhoneItz" language="pt-BR">
      <Page size="A4" style={s.pagina} wrap>
        <View style={s.topo} fixed>
          <View style={s.marca}>
            {simboloDataUrl && <Image src={simboloDataUrl} style={{ width: 13, height: 21.6 }} />}
            <Text style={s.marcaNome}>PhoneItz</Text>
          </View>
          <Text style={s.topoDireita}>Fechamento dos gastos{'\n'}{titulo.charAt(0).toUpperCase() + titulo.slice(1)}</Text>
        </View>

        <Text style={s.titulo}>Gastos de {titulo}</Text>
        <Text style={s.subtitulo}>Gerado em {formatDate(hoje)}. Para conferência do contador; documento interno, sem valor fiscal.</Text>

        <View style={s.grade}>
          <View style={[s.caixa, { marginRight: 8 }]}>
            <Text style={s.rotulo}>Total do mês</Text>
            <Text style={s.grande}>{r$(resumo.total)}</Text>
            <Text style={s.nota}>{resumo.totalAnterior > 0 ? `mês anterior ${r$(resumo.totalAnterior)}` : 'sem gasto no mês anterior'}</Text>
          </View>
          <View style={[s.caixa, { marginRight: 8 }]}>
            <Text style={s.rotulo}>Lançamentos</Text>
            <Text style={s.grande}>{resumo.quantidade}</Text>
            <Text style={s.nota}>{resumo.custoPorVenda !== null ? `${r$(resumo.custoPorVenda)} por venda` : 'sem venda no mês'}</Text>
          </View>
          <View style={s.caixa}>
            <Text style={s.rotulo}>Sem comprovante</Text>
            <Text style={[s.grande, { color: semComp > 0 ? COR.perda : COR.ok }]}>{semComp}</Text>
            <Text style={s.nota}>{semComp > 0 ? 'pedir ou anexar antes de fechar' : 'todos com comprovante'}</Text>
          </View>
        </View>

        <Text style={s.secao}>Por categoria</Text>
        <View style={s.bloco}>
          {resumo.categorias.filter((l) => l.total > 0).length === 0 && <Text style={s.vazio}>Nenhum gasto no mês.</Text>}
          {resumo.categorias
            .filter((l) => l.total > 0)
            .map((l, i, arr) => (
              <Linha key={l.categoria} a={`${l.categoria} · ${l.quantidade} ${l.quantidade === 1 ? 'lançamento' : 'lançamentos'}`} b={r$(l.total)} ultimo={i === arr.length - 1} />
            ))}
          {resumo.total > 0 && (
            <View style={s.total}>
              <Text>Total</Text>
              <Text>{r$(resumo.total)}</Text>
            </View>
          )}
        </View>

        <Text style={s.secao} minPresenceAhead={60}>Todos os gastos</Text>
        <View style={s.bloco}>
          <View style={s.cab} fixed={false}>
            <Text style={[s.cel, col.data]}>Data</Text>
            <Text style={[s.cel, col.desc]}>O que foi</Text>
            <Text style={[s.cel, col.cat]}>Categoria</Text>
            <Text style={[s.cel, col.forma]}>Pagamento</Text>
            <Text style={[s.cel, col.comp]}>Comprov.</Text>
            <Text style={col.valor}>Valor</Text>
          </View>
          {itens.length === 0 && <Text style={s.vazio}>Nenhum gasto no mês.</Text>}
          {itens.map((g, i) => (
            <View key={g.id} style={[i === itens.length - 1 ? s.linhaFim : s.linha, { alignItems: 'flex-start' }]} wrap={false}>
              <Text style={[s.cel, col.data]}>{formatDate(g.data_pagamento!).slice(0, 5)}</Text>
              <Text style={[s.cel, col.desc]}>
                {g.descricao}
                {g.pago_a ? ` · ${g.pago_a}` : ''}
              </Text>
              <Text style={[s.cel, col.cat, { color: COR.suave }]}>{categoriaDoGasto(g)}</Text>
              <Text style={[s.cel, col.forma, { color: COR.suave }]}>{rotuloForma(g.forma_pagamento) ?? '—'}</Text>
              <Text style={[s.cel, col.comp, { color: g.comprovante_path ? COR.ok : COR.perda }]}>{g.comprovante_path ? 'sim' : 'não'}</Text>
              <Text style={col.valor}>{r$(Number(g.valor))}</Text>
            </View>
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

export async function baixarFechamentoGastos(dados: Parameters<typeof gerarFechamentoGastos>[0]): Promise<void> {
  const blob = await gerarFechamentoGastos(dados)
  entregarArquivo(blob, nomeArquivoFechamento(dados.mes))
}
