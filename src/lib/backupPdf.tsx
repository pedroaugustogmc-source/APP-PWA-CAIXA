// Backup da loja em PDF (pedido do Pedro, 30/12/2026): todos os registros organizados para ler e guardar.
// Mesmo visual dos outros relatórios; feito no próprio celular e carregado só ao tocar no botão.
import { Document, Image, Page, Text, View, pdf } from '@react-pdf/renderer'
import { COR, entregarArquivo, registrarFontes, s } from './relatorioFinanceiroPdf'
import { formatBRL } from './format'
import { NOMES_TABELAS, type DadosBackup } from './backup'
import { dataBr, montarBackupPdf } from './backupPdfDados'

export function nomeArquivoBackupPdf(criadoEm: string): string {
  return `PhoneItz - Backup ${dataBr(criadoEm).replace(/\//g, '-')}.pdf`
}

async function simboloComoDataUrl(url: string): Promise<string | null> {
  const blob = await fetch(url).then((r) => (r.ok ? r.blob() : null)).catch(() => null)
  if (!blob) return null
  return new Promise((ok) => {
    const leitor = new FileReader()
    leitor.onload = () => ok(typeof leitor.result === 'string' ? leitor.result : null)
    leitor.onerror = () => ok(null)
    leitor.readAsDataURL(blob)
  })
}

export async function gerarBackupPdf(dados: DadosBackup, simboloUrl = '/marca/simbolo.png'): Promise<Blob> {
  registrarFontes()
  const brl = (v: number) => formatBRL(v)
  const { resumo, secoes, outras, totalRegistros } = montarBackupPdf(dados, brl)
  const simbolo = await simboloComoDataUrl(simboloUrl)
  const quando = new Date(dados.criado_em)
  const hora = `${dataBr(dados.criado_em)} às ${String(quando.getHours()).padStart(2, '0')}:${String(quando.getMinutes()).padStart(2, '0')}`
  const largura = (l: number | 'flex') => (l === 'flex' ? { flex: 1, paddingRight: 8 } : { width: l, paddingRight: 8 })
  const celula = { fontSize: 8.5 }

  const documento = (
    <Document title={`PhoneItz · Backup de ${dataBr(dados.criado_em)}`} author="PhoneItz" creator="PhoneItz" producer="PhoneItz" language="pt-BR">
      <Page size="A4" style={s.pagina} wrap>
        <View style={s.topo} fixed>
          <View style={s.marca}>
            {simbolo && <Image src={simbolo} style={{ width: 13, height: 21.6 }} />}
            <Text style={s.marcaNome}>PhoneItz</Text>
          </View>
          <Text style={s.topoDireita}>
            Backup da loja{'\n'}
            {hora}
          </Text>
        </View>

        <Text style={s.titulo}>Backup da loja</Text>
        <Text style={s.subtitulo}>
          {dados.loja.nome ?? 'PhoneItz'} · feito em {hora} · {totalRegistros} registros. Documento interno: tem dados de clientes e IMEI, guarde em lugar seguro.
        </Text>

        {[resumo.slice(0, 3), resumo.slice(3, 6)].map((linha, i) => (
          <View key={i} style={s.grade}>
            {linha.map((c, j) => (
              <View key={c.rotulo} style={[s.caixa, j < linha.length - 1 ? { marginRight: 8 } : {}]}>
                <Text style={s.rotulo}>{c.rotulo}</Text>
                <Text style={s.grande}>{c.valor}</Text>
                <Text style={s.nota}>{c.nota}</Text>
              </View>
            ))}
          </View>
        ))}

        <Text style={s.secao}>O que tem neste backup</Text>
        <View style={s.bloco}>
          {secoes.map((sec, i) => (
            <View key={sec.id} style={i === secoes.length - 1 ? s.linhaFim : s.linha}>
              <Text>{sec.titulo}</Text>
              <Text style={{ color: COR.suave }}>{sec.linhas.length} {sec.linhas.length === 1 ? 'registro' : 'registros'}</Text>
            </View>
          ))}
        </View>

        {secoes.map((sec) => (
          <View key={sec.id} style={{ marginTop: 18 }}>
            <Text style={[s.titulo, { fontSize: 16 }]} minPresenceAhead={90}>
              {sec.titulo}
            </Text>
            <Text style={[s.subtitulo, { marginBottom: 10 }]}>{sec.resumo}</Text>
            <View style={s.bloco}>
              <View style={s.cab} fixed>
                {sec.colunas.map((c) => (
                  <Text key={c.titulo} style={[s.cel, largura(c.largura), c.direita ? { textAlign: 'right' } : {}]}>
                    {c.titulo}
                  </Text>
                ))}
              </View>
              {sec.linhas.length === 0 && <Text style={s.vazio}>Nada registrado.</Text>}
              {sec.linhas.map((l, i) => (
                <View key={i} style={[i === sec.linhas.length - 1 && !sec.total ? s.linhaFim : s.linha, { alignItems: 'flex-start', justifyContent: 'flex-start' }]} wrap={false}>
                  {l.map((v, j) => (
                    <Text key={j} style={[s.cel, celula, largura(sec.colunas[j]!.largura), sec.colunas[j]!.direita ? { textAlign: 'right' } : {}, j > 0 && !sec.colunas[j]!.direita ? { color: COR.suave } : {}]}>
                      {v}
                    </Text>
                  ))}
                </View>
              ))}
              {sec.total && sec.linhas.length > 0 && (
                <View style={[s.total, { justifyContent: 'flex-start' }]}>
                  {sec.total.map((v, j) => (
                    <Text key={j} style={[s.cel, celula, largura(sec.colunas[j]!.largura), sec.colunas[j]!.direita ? { textAlign: 'right' } : {}]}>
                      {v}
                    </Text>
                  ))}
                </View>
              )}
            </View>
          </View>
        ))}

        {(outras.length > 0 || dados.puladas.length > 0) && (
          <View style={{ marginTop: 18 }} wrap={false}>
            <Text style={[s.titulo, { fontSize: 16 }]}>Outros registros</Text>
            <Text style={[s.subtitulo, { marginBottom: 10 }]}>Também guardados no arquivo protegido de restauração. Aqui só a contagem.</Text>
            <View style={s.bloco}>
              {outras.map((o, i) => (
                <View key={o.tabela} style={i === outras.length - 1 ? s.linhaFim : s.linha}>
                  <Text>{NOMES_TABELAS[o.tabela as keyof typeof NOMES_TABELAS] ?? o.tabela.replace(/_/g, ' ')}</Text>
                  <Text style={{ color: COR.suave }}>{o.quantidade}</Text>
                </View>
              ))}
              {outras.length === 0 && <Text style={s.vazio}>Nenhum.</Text>}
            </View>
            {dados.puladas.length > 0 && <Text style={[s.nota, { marginTop: 8 }]}>Não deu para ler: {dados.puladas.join(', ')}.</Text>}
          </View>
        )}

        <View style={s.rodape} fixed>
          <Text>PhoneItz · Imperatriz-MA · backup de {dataBr(dados.criado_em)} · documento interno</Text>
          <Text render={({ pageNumber, totalPages }) => `${pageNumber} de ${totalPages}`} />
        </View>
      </Page>
    </Document>
  )
  return pdf(documento).toBlob()
}

export async function baixarBackupPdf(dados: DadosBackup): Promise<string> {
  const blob = await gerarBackupPdf(dados)
  const nome = nomeArquivoBackupPdf(dados.criado_em)
  entregarArquivo(blob, nome)
  return nome
}
