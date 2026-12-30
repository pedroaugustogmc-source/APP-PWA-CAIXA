// Etiqueta do aparelho (fila aprovada pelo Pedro): código grande, nome, bateria e um QR que abre a ficha do aparelho
// no painel (só quem está logado na loja consegue ver). Para colar na caixa ou no saquinho do aparelho.
// PDF no tamanho de etiqueta (60 × 40 mm), que também imprime em folha comum.

import { Document, Image, Page, StyleSheet, Text, View, pdf } from '@react-pdf/renderer'
import QRCode from 'qrcode'
import { registrarFontes } from './notaFiscalPdf'

const MM = 2.8346
const s = StyleSheet.create({
  pagina: { fontFamily: 'Plex', color: '#2C2D2B', backgroundColor: '#ffffff', padding: 2.6 * MM, flexDirection: 'row' },
  esquerda: { flex: 1, paddingRight: 2 * MM, justifyContent: 'space-between' },
  loja: { fontSize: 6.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: '#AD5C30', lineHeight: 1.2 },
  codigo: { fontSize: 22, fontWeight: 600, lineHeight: 1.05, marginTop: 1 * MM },
  nome: { fontSize: 7.6, fontWeight: 500, lineHeight: 1.25, marginTop: 0.8 * MM },
  linha: { fontSize: 6.6, color: '#5f5d58', lineHeight: 1.3 },
  qr: { width: 26 * MM, height: 26 * MM },
  direita: { alignItems: 'center', justifyContent: 'center' },
  dica: { fontSize: 5, color: '#5f5d58', marginTop: 0.6 * MM, lineHeight: 1.2 },
})

export interface DadosEtiqueta {
  codigo: string
  nome: string
  bateria: number | null
  condicao: string
  /** Endereço que o QR abre (a ficha do aparelho no painel). */
  link: string
  loja: string
}

export function linhaCondicao(d: Pick<DadosEtiqueta, 'condicao' | 'bateria'>): string {
  if (d.condicao === 'lacrado') return 'Lacrado'
  return d.bateria != null ? `Seminovo · bateria ${d.bateria}%` : 'Seminovo'
}

export async function gerarEtiquetaPdf(d: DadosEtiqueta): Promise<Blob> {
  registrarFontes()
  const qr = await QRCode.toDataURL(d.link, { margin: 0, width: 300, errorCorrectionLevel: 'M', color: { dark: '#2C2D2B', light: '#FFFFFF' } })
  const doc = (
    <Document title={`Etiqueta ${d.codigo} - ${d.loja}`} author={d.loja} creator={d.loja} producer={d.loja}>
      <Page size={[60 * MM, 40 * MM]} style={s.pagina}>
        <View style={s.esquerda}>
          <View>
            <Text style={s.loja}>{d.loja}</Text>
            <Text style={s.codigo}>{d.codigo}</Text>
            <Text style={s.nome}>{d.nome}</Text>
          </View>
          <Text style={s.linha}>{linhaCondicao(d)}</Text>
        </View>
        <View style={s.direita}>
          <Image src={qr} style={s.qr} />
          <Text style={s.dica}>Abre a ficha no painel</Text>
        </View>
      </Page>
    </Document>
  )
  return pdf(doc).toBlob()
}
