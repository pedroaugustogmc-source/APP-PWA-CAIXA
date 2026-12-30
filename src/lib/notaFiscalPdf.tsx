// PDF do Comprovante de Venda (a "nota fiscal" da Loja), no layout do "Gerador - Comprovante de Venda"
// versão 2.1 do projeto: A4, IBM Plex, grafite e terracota, linhas de segurança no topo e no rodapé,
// marca d'água com número e valor, QR de conferência e "Documento sem valor fiscal" em todo o documento.
// Feito no próprio celular, sem servidor. O número e o código de conferência vêm do banco.

import { Document, Font, Image, Line, Page, StyleSheet, Svg, Text, View, pdf } from '@react-pdf/renderer'
import QRCode from 'qrcode'
import fonte400 from '../fonts/ibm-plex-sans-latin-400-normal.woff?url'
import fonte500 from '../fonts/ibm-plex-sans-latin-500-normal.woff?url'
import fonte600 from '../fonts/ibm-plex-sans-latin-600-normal.woff?url'
import fonteMono from '../fonts/ibm-plex-mono-400.woff?url'
import { fmtCpf, fmtFone, fmtImei, fmtReal, linhaSeguranca, linkConferencia, type DadosNota } from './notaFiscal'

let fontesProntas = false
/** Registra a IBM Plex no gerador de PDF (uma vez só). Também usada pela etiqueta do aparelho. */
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
  Font.register({ family: 'PlexMono', src: fonteMono })
  Font.registerHyphenationCallback((palavra) => [palavra])
  fontesProntas = true
}

const MM = 2.8346
const COR = { grafite: '#2C2D2B', terracota: '#AD5C30', suave: '#6b6b67', linha: '#d9d6cf', fundo: '#F9F7F2', rodape: '#8a8a86' }
const A4 = { w: 595.28, h: 841.89 }
const LH = '12.42pt' // 9 pt × 1,38, a altura que a página passava a todos os textos
const MARGEM = { topo: 14 * MM, lado: 15 * MM, baixo: 16 * MM }

const s = StyleSheet.create({
  // Sem altura de linha na página: herdada dela, o rodapé numerado some (react-pdf). Cada texto leva a sua (LH).
  pagina: { fontFamily: 'Plex', fontSize: 9, color: COR.grafite, paddingTop: MARGEM.topo, paddingBottom: MARGEM.baixo, paddingHorizontal: MARGEM.lado, backgroundColor: '#ffffff' },
  topo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', borderBottomWidth: 1.6, borderBottomColor: COR.grafite, paddingBottom: 3.2 * MM },
  marca: { flexDirection: 'row', alignItems: 'center' },
  simbolo: { width: 13 * MM, height: 13 * MM, marginRight: 2.2 * MM },
  nomeLoja: { fontSize: 20, fontWeight: 500, lineHeight: 1.1 },
  sub: { fontSize: 8, color: COR.suave, marginTop: 0.6 * MM, lineHeight: LH },
  titulo: { textAlign: 'right' },
  h1: { fontSize: 13, fontWeight: 600, letterSpacing: 0.3, lineHeight: LH },
  numero: { fontFamily: 'PlexMono', fontSize: 10.5, color: COR.terracota, marginTop: 0.8 * MM, lineHeight: LH },
  em: { fontSize: 8, color: COR.suave, lineHeight: LH },
  microCaixa: { height: 5.2, overflow: 'hidden', marginTop: 1.2 * MM },
  micro: { fontFamily: 'PlexMono', fontSize: 3.3, color: COR.terracota, opacity: 0.85, letterSpacing: 0.2, lineHeight: 1.2 },
  aviso: { marginTop: 2.6 * MM, fontSize: 7.6, color: COR.suave, textAlign: 'center', letterSpacing: 0.2, lineHeight: LH },
  grade: { flexDirection: 'row', marginTop: 4.5 * MM },
  coluna: { flex: 1 },
  secao: { marginTop: 4.2 * MM },
  h2: { fontSize: 7.4, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 1, color: COR.terracota, paddingBottom: 1 * MM, marginBottom: 1.6 * MM, borderBottomWidth: 0.5, borderBottomColor: COR.linha, lineHeight: LH },
  linha: { flexDirection: 'row', paddingVertical: 0.75 * MM },
  rotulo: { color: COR.suave, paddingRight: 2 * MM, lineHeight: LH },
  valor: { flex: 1, fontWeight: 500, lineHeight: LH },
  mono: { flex: 1, fontFamily: 'PlexMono', letterSpacing: 0.3, lineHeight: LH },
  dois: { flexDirection: 'row' },
  total: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 1.6 * MM, paddingVertical: 2 * MM, paddingHorizontal: 3 * MM, backgroundColor: COR.fundo, borderWidth: 0.5, borderColor: COR.linha, borderRadius: 1.2 * MM },
  totalRotulo: { color: COR.suave, lineHeight: LH },
  totalValor: { fontSize: 13, fontWeight: 600, lineHeight: LH },
  paragrafo: { marginBottom: 1.4 * MM, textAlign: 'justify', lineHeight: LH },
  confere: { flexDirection: 'row', alignItems: 'center', marginTop: 7 * MM, paddingVertical: 2.6 * MM, paddingHorizontal: 3.2 * MM, borderWidth: 0.6, borderColor: COR.terracota, borderStyle: 'dashed', borderRadius: 1.4 * MM },
  qr: { width: 21 * MM, height: 21 * MM, marginRight: 4 * MM },
  cod: { fontFamily: 'PlexMono', fontSize: 12, letterSpacing: 1, lineHeight: LH },
  confereTexto: { fontSize: 7.8, marginTop: 0.8 * MM, lineHeight: LH },
  integridade: { fontSize: 7.4, color: COR.suave, marginTop: 1.2 * MM, lineHeight: LH },
  agua: { position: 'absolute', top: 100 * MM, left: 0, width: A4.w, alignItems: 'center', transform: 'rotate(-28deg)' },
  aguaNum: { fontSize: 70, fontWeight: 600, color: COR.grafite, opacity: 0.045, letterSpacing: 2, lineHeight: 1.05 },
  aguaValor: { fontSize: 30, fontWeight: 600, color: COR.grafite, opacity: 0.045, letterSpacing: 1, lineHeight: LH },
  micro2: { position: 'absolute', bottom: 3, left: 0, width: A4.w, height: 5, overflow: 'hidden' },
  rodape: { position: 'absolute', bottom: 8 * MM, left: MARGEM.lado, right: MARGEM.lado, textAlign: 'center', fontSize: 7, color: COR.rodape },
})

/** Fundo de segurança: duas tramas finas em diagonal (terracota e grafite), como no gerador. */
function Trama() {
  const linhas: { x1: number; y1: number; x2: number; y2: number; cor: string; op: number; w: number }[] = []
  const t1 = Math.tan((35 * Math.PI) / 180)
  for (let x = -A4.h; x < A4.w + A4.h; x += 2.2 * MM) linhas.push({ x1: x, y1: A4.h, x2: x + A4.h / t1, y2: 0, cor: COR.terracota, op: 0.045, w: 0.35 * MM })
  for (let x = -A4.h; x < A4.w + A4.h; x += 2.6 * MM) linhas.push({ x1: x, y1: 0, x2: x + A4.h / t1, y2: A4.h, cor: COR.grafite, op: 0.03, w: 0.3 * MM })
  return (
    <Svg fixed style={{ position: 'absolute', top: 0, left: 0, width: A4.w, height: A4.h }} viewBox={`0 0 ${A4.w} ${A4.h}`}>
      {linhas.map((l, i) => (
        <Line key={i} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} stroke={l.cor} strokeOpacity={l.op} strokeWidth={l.w} />
      ))}
    </Svg>
  )
}

function Linha({ rotulo, valor, mono, largura }: { rotulo: string; valor: string; mono?: boolean; largura: string }) {
  if (!valor) return null
  return (
    <View style={s.linha} wrap={false}>
      <Text style={[s.rotulo, { width: largura }]}>{rotulo}</Text>
      <Text style={mono ? s.mono : s.valor}>{valor}</Text>
    </View>
  )
}

export interface PdfNotaEntrada {
  dados: DadosNota
  codigo: string
  /** Endereço do símbolo da marca (PNG). */
  simboloUrl?: string
}

export async function gerarPdfNota({ dados: d, codigo, simboloUrl = '/marca/simbolo.png' }: PdfNotaEntrada): Promise<Blob> {
  registrarFontes()
  const qr = await QRCode.toDataURL(linkConferencia(d, codigo), { margin: 0, width: 260, errorCorrectionLevel: 'M', color: { dark: '#2C2D2B', light: '#FFFFFF' } })
  const seg = linhaSeguranca(d, codigo)
  // Uma linha só, sem quebrar (largura da área útil e da página inteira).
  const micro = seg.repeat(3).slice(0, 226)
  const microPagina = seg.repeat(3).slice(0, 264)
  const fone = fmtFone(d.vendedor_whatsapp)
  const bateria = d.bateria ? `${Number(d.bateria)}%` : ''
  const valor = fmtReal(d.valor_centavos)

  const doc = (
    <Document title={`Comprovante de Venda ${d.numero} - PhoneItz`} author="PhoneItz" subject={`Código ${codigo}`} creator="PhoneItz" producer="PhoneItz">
      <Page size="A4" style={s.pagina}>
        <Trama />
        <View fixed style={s.agua}>
          <Text style={s.aguaNum}>{d.numero}</Text>
          <Text style={s.aguaValor}>{valor}</Text>
        </View>
        <View fixed style={s.micro2}>
          <Text style={s.micro}>{microPagina}</Text>
        </View>

        <View style={s.topo}>
          <View>
            <View style={s.marca}>
              <Image src={simboloUrl} style={s.simbolo} />
              <Text style={s.nomeLoja}>PhoneItz</Text>
            </View>
            <Text style={s.sub}>iPhone seminovo · Imperatriz-MA</Text>
          </View>
          <View style={s.titulo}>
            <Text style={s.h1}>COMPROVANTE DE VENDA</Text>
            <Text style={s.numero}>Nº {d.numero}</Text>
            <Text style={s.em}>Data da venda: {d.data_venda}</Text>
          </View>
        </View>
        <View style={s.microCaixa}>
          <Text style={s.micro}>{micro}</Text>
        </View>
        <Text style={s.aviso}>Documento sem valor fiscal. Este comprovante não é nota fiscal.</Text>

        <View style={s.grade}>
          <View style={[s.coluna, { marginRight: 5 * MM }]}>
            <Text style={s.h2}>Vendedor</Text>
            <Linha rotulo="Nome" valor={d.vendedor_nome} largura="34%" />
            <Linha rotulo="Loja" valor="PhoneItz" largura="34%" />
            <Linha rotulo="Cidade" valor="Imperatriz-MA" largura="34%" />
            <Linha rotulo="WhatsApp" valor={fone} largura="34%" />
            <Linha rotulo="Instagram" valor={d.instagram || '@phoneitz_'} largura="34%" />
          </View>
          <View style={s.coluna}>
            <Text style={s.h2}>Comprador</Text>
            <Linha rotulo="Nome" valor={d.cliente_nome} largura="34%" />
            <Linha rotulo="CPF" valor={d.cliente_cpf ? fmtCpf(d.cliente_cpf) : ''} mono largura="34%" />
            <Linha rotulo="Telefone" valor={d.cliente_telefone ? fmtFone(d.cliente_telefone) : ''} largura="34%" />
          </View>
        </View>

        <View style={s.secao} wrap={false}>
          <Text style={s.h2}>Aparelho</Text>
          <View style={s.dois}>
            <View style={[s.coluna, { marginRight: 5 * MM }]}>
              <Linha rotulo="Modelo" valor={d.modelo} largura="38%" />
              <Linha rotulo="Capacidade" valor={d.capacidade} largura="38%" />
              <Linha rotulo="Cor" valor={d.cor} largura="38%" />
              <Linha rotulo="Estado" valor={d.estado} largura="38%" />
              <Linha rotulo="Saúde da bateria" valor={bateria} largura="38%" />
            </View>
            <View style={s.coluna}>
              <Linha rotulo="IMEI 1" valor={fmtImei(d.imei1)} mono largura="38%" />
              <Linha rotulo="IMEI 2" valor={d.imei2 ? fmtImei(d.imei2) : ''} mono largura="38%" />
              <Linha rotulo="Acompanha" valor={d.acompanha} largura="38%" />
            </View>
          </View>
          <Linha rotulo="Observações" valor={d.observacoes} largura="18.4%" />
        </View>

        <View style={s.secao} wrap={false}>
          <Text style={s.h2}>Pagamento</Text>
          <Linha rotulo="Forma de pagamento" valor={d.forma_pagamento} largura="18.4%" />
          <Linha rotulo="Parcelamento" valor={d.parcelas} largura="18.4%" />
          <View style={s.total}>
            <Text style={s.totalRotulo}>Valor da venda</Text>
            <Text style={s.totalValor}>{valor}</Text>
          </View>
        </View>

        <View style={s.secao} wrap={false}>
          <Text style={s.h2}>Procedência e entrega</Text>
          <Text style={s.paragrafo}>
            O vendedor declara que o aparelho descrito acima é de sua propriedade, tem origem lícita e que o IMEI foi consultado na Anatel em {d.data_venda}, sem restrição de roubo, furto ou perda. O aparelho foi entregue sem vínculo com conta iCloud de terceiros.
          </Text>
          <Text style={s.paragrafo}>
            O comprador declara que recebeu o aparelho, testou na hora da entrega (tela, toque, Face ID, câmeras, áudio, microfone, carregamento e chip) e conferiu que o estado corresponde ao que está descrito neste comprovante.
          </Text>
        </View>

        <View style={s.secao} wrap={false}>
          <Text style={s.h2}>Garantia</Text>
          <Text style={s.paragrafo}>
            Garantia legal de 90 dias contra defeito de funcionamento, contados da data da venda, conforme o artigo 26 do Código de Defesa do Consumidor. Não estão cobertos danos causados depois da entrega, como queda, tela ou peça quebrada, contato com líquido e aparelho aberto ou consertado por terceiros. Para acionar, fale com o vendedor pelo WhatsApp informando o número deste comprovante.
          </Text>
        </View>

        <View style={s.confere} wrap={false}>
          <Image src={qr} style={s.qr} />
          <View style={{ flex: 1 }}>
            <Text style={{ lineHeight: LH }}>Código de conferência</Text>
            <Text style={s.cod}>{codigo}</Text>
            <Text style={s.confereTexto}>
              Para saber se este comprovante é verdadeiro, aponte a câmera para o QR ou fale com a PhoneItz no WhatsApp {fone} informando o número {d.numero} e o código. Comprovante com número, código, nome, CPF, IMEI ou valor que não batam com o registro da loja não tem validade.
            </Text>
            <Text style={s.integridade}>Arquivo registrado pela PhoneItz com a sua impressão digital (SHA-256). Qualquer alteração no arquivo é detectada na conferência.</Text>
          </View>
        </View>

        <Text fixed style={s.rodape} render={({ pageNumber, totalPages }) => `${d.numero} · código ${codigo} · Documento sem valor fiscal · página ${pageNumber} de ${totalPages}`} />
      </Page>
    </Document>
  )
  return pdf(doc).toBlob()
}

/** Impressão digital do arquivo (SHA-256, maiúsculas), a mesma do Registro de Comprovantes. */
export async function impressaoDigital(blob: Blob): Promise<string> {
  const buf = await blob.arrayBuffer()
  const h = await crypto.subtle.digest('SHA-256', buf)
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase()
}
