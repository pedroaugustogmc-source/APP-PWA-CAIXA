// PDF do estoque da vitrine, feito no próprio celular (sem servidor). Mesmo modelo do painel antigo do site:
// - "interno": tudo o que está na loja (à venda, reservado, rascunho), com custo e lucro. Só para o Pedro.
// - "clientes": só o que está à venda, com preço e parcelas. Pode mandar para cliente.
// Este arquivo é carregado só quando alguém toca em "PDF" (a biblioteca de PDF é pesada).

import { Document, Font, Image, Page, StyleSheet, Text, View, pdf } from '@react-pdf/renderer'
import fonte400 from '../fonts/ibm-plex-sans-latin-400-normal.woff?url'
import fonte500 from '../fonts/ibm-plex-sans-latin-500-normal.woff?url'
import fonte600 from '../fonts/ibm-plex-sans-latin-600-normal.woff?url'
import { ROTULO_ESTADO, ROTULO_VERSAO } from '../loja/lib/aparelho'
import { formatarReaisCurto, maiorParcelamento } from '../loja/lib/dinheiro'
import { compararCodigo, rotuloCapacidade } from './vitrine'
import type { VitrineAparelho } from './vitrineApi'

export type TipoPdf = 'interno' | 'clientes'

export interface ItemPdf {
  aparelho: VitrineAparelho
  nomeModelo: string
  /** URL da miniatura da capa (ou null). */
  capa: string | null
  /** Custo total em centavos (compra + extras), só no interno. */
  custoCentavos: number | null
  /** Data em que entrou no estoque (YYYY-MM-DD). */
  entrouEm: string | null
}

export interface DadosLojaPdf {
  instagram: string | null
  cidade: string | null
  taxasBp: (number | null)[]
}

let fontesProntas = false
function registrarFontes() {
  if (fontesProntas) return
  Font.register({
    family: 'Plex',
    fonts: [
      { src: fonte400, fontWeight: 400 },
      { src: fonte500, fontWeight: 500 },
      { src: fonte600, fontWeight: 600 },
    ],
  })
  // Sem hifenização automática: "Roxo-profundo" não vira "Roxo-pro- fundo".
  Font.registerHyphenationCallback((palavra) => [palavra])
  fontesProntas = true
}

const COR = {
  creme: '#f9f7f2',
  vitrine: '#f1eee7',
  grafite: '#2c2d2b',
  suave: '#5f5d58',
  linha: '#e3dfd6',
  papel: '#fffefb',
  terracota: '#ad5c30',
  ok: '#2f5d3a',
}

const s = StyleSheet.create({
  pagina: { backgroundColor: COR.creme, color: COR.grafite, fontFamily: 'Plex', fontSize: 9.5, paddingTop: 34, paddingBottom: 56, paddingHorizontal: 36 },
  topo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 22 },
  marca: { flexDirection: 'row', alignItems: 'center' },
  marcaNome: { fontSize: 15, fontWeight: 600, marginLeft: 7, letterSpacing: -0.2 },
  topoDireita: { fontSize: 8.5, color: COR.suave, textAlign: 'right' },
  titulo: { fontSize: 26, fontWeight: 600, letterSpacing: -0.6 },
  subtitulo: { fontSize: 10.5, color: COR.suave, marginTop: 4 },
  resumo: { flexDirection: 'row', marginTop: 18, marginBottom: 18 },
  caixa: { flex: 1, backgroundColor: COR.papel, borderWidth: 1, borderColor: COR.linha, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 12 },
  caixaRotulo: { fontSize: 7.5, color: COR.suave, textTransform: 'uppercase', letterSpacing: 0.8 },
  caixaValor: { fontSize: 15, fontWeight: 600, marginTop: 4, letterSpacing: -0.3 },
  caixaNota: { fontSize: 7.5, color: COR.suave, marginTop: 2 },
  secao: { fontSize: 7.5, color: COR.suave, textTransform: 'uppercase', letterSpacing: 1, marginTop: 6, marginBottom: 7 },
  item: { flexDirection: 'row', backgroundColor: COR.papel, borderWidth: 1, borderColor: COR.linha, borderRadius: 10, padding: 9, marginBottom: 7, alignItems: 'center' },
  foto: { width: 46, height: 57, borderRadius: 6, backgroundColor: COR.vitrine, objectFit: 'cover' },
  fotoVazia: { width: 46, height: 57, borderRadius: 6, backgroundColor: COR.vitrine },
  meio: { flex: 1, marginLeft: 11 },
  linhaCodigo: { flexDirection: 'row', alignItems: 'center' },
  codigo: { fontSize: 8, color: COR.suave, marginRight: 6 },
  selo: { fontSize: 7, paddingVertical: 1.5, paddingHorizontal: 5, borderRadius: 6, fontWeight: 500 },
  nome: { fontSize: 11.5, fontWeight: 600, marginTop: 3, letterSpacing: -0.2 },
  detalhe: { fontSize: 8.5, color: COR.suave, marginTop: 2 },
  direita: { width: 128, alignItems: 'flex-end' },
  preco: { fontSize: 13, fontWeight: 600, letterSpacing: -0.3 },
  pequeno: { fontSize: 8, color: COR.suave, marginTop: 2, textAlign: 'right' },
  lucro: { fontSize: 8, marginTop: 2, textAlign: 'right', fontWeight: 500 },
  vazio: { marginTop: 30, fontSize: 11, color: COR.suave, textAlign: 'center' },
  rodape: {
    position: 'absolute',
    bottom: 24,
    left: 36,
    right: 36,
    flexDirection: 'row',
    justifyContent: 'space-between',
    fontSize: 7.5,
    color: COR.suave,
    borderTopWidth: 1,
    borderTopColor: COR.linha,
    paddingTop: 8,
  },
})

const SELO: Record<string, { fundo: string; texto: string; rotulo: string }> = {
  disponivel: { fundo: '#e6efe7', texto: COR.ok, rotulo: 'Disponível' },
  reservado: { fundo: COR.grafite, texto: COR.creme, rotulo: 'Reservado' },
  rascunho: { fundo: COR.vitrine, texto: COR.suave, rotulo: 'Fora do site' },
}

function dataHora(d: Date): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'America/Fortaleza' })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  )
  return `${p.day}/${p.month}/${p.year} às ${p.hour}:${p.minute}`
}

function diasNaLoja(entrou: string | null, agora: Date): string | null {
  if (!entrou) return null
  const dias = Math.max(0, Math.floor((agora.getTime() - new Date(`${entrou}T12:00:00`).getTime()) / 86_400_000))
  return dias === 0 ? 'entrou hoje' : dias === 1 ? 'há 1 dia na loja' : `há ${dias} dias na loja`
}

/** Capa em JPEG (o PDF não aceita WebP): desenha num canvas e recorta no formato 4:5. Sem foto ou com erro: null. */
async function capaJpeg(url: string | null): Promise<string | null> {
  if (!url) return null
  try {
    const r = await fetch(url, { cache: 'force-cache' })
    if (!r.ok) return null
    const bitmap = await createImageBitmap(await r.blob())
    const L = 184
    const A = 228
    const canvas = document.createElement('canvas')
    canvas.width = L
    canvas.height = A
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    const escala = Math.max(L / bitmap.width, A / bitmap.height)
    const w = bitmap.width * escala
    const h = bitmap.height * escala
    ctx.drawImage(bitmap, (L - w) / 2, (A - h) / 2, w, h)
    bitmap.close?.()
    return canvas.toDataURL('image/jpeg', 0.82)
  } catch {
    return null
  }
}

/** Filtra e ordena o que vai no PDF (exportado para os testes). */
export function itensDoPdf(itens: ItemPdf[], tipo: TipoPdf): ItemPdf[] {
  return itens
    .filter((i) => (tipo === 'interno' ? i.aparelho.status !== 'vendido' : i.aparelho.status === 'disponivel'))
    .sort((x, y) => compararCodigo(x.aparelho.codigo, y.aparelho.codigo))
}

export function nomeDoArquivo(tipo: TipoPdf, agora = new Date()): string {
  const d = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Fortaleza' })
    .format(agora)
    .replace(/\//g, '-')
  return `PhoneItz - ${tipo === 'interno' ? 'Estoque completo' : 'Aparelhos disponiveis'} ${d}.pdf`
}

export async function gerarPdfVitrine(todos: ItemPdf[], loja: DadosLojaPdf, tipo: TipoPdf, simboloUrl: string, agora = new Date()): Promise<Blob> {
  registrarFontes()
  const interno = tipo === 'interno'
  const lista = itensDoPdf(todos, tipo)
  const [fotos, simbolo] = await Promise.all([Promise.all(lista.map((i) => capaJpeg(i.capa))), fetch(simboloUrl).then((r) => (r.ok ? r.blob() : null)).catch(() => null)])
  const simboloDataUrl = simbolo
    ? await new Promise<string | null>((ok) => {
        const leitor = new FileReader()
        leitor.onload = () => ok(typeof leitor.result === 'string' ? leitor.result : null)
        leitor.onerror = () => ok(null)
        leitor.readAsDataURL(simbolo)
      })
    : null

  const preco = (i: ItemPdf) => i.aparelho.preco_centavos
  const comPreco = lista.filter((i) => preco(i))
  const valorVenda = comPreco.reduce((t, i) => t + (preco(i) ?? 0), 0)
  const comCusto = lista.filter((i) => i.custoCentavos != null)
  const custo = comCusto.reduce((t, i) => t + (i.custoCentavos ?? 0), 0)
  const lucro = lista.filter((i) => preco(i) && i.custoCentavos != null).reduce((t, i) => t + ((preco(i) ?? 0) - (i.custoCentavos ?? 0)), 0)
  const contar = (st: string) => lista.filter((i) => i.aparelho.status === st).length
  const semCusto = lista.length - comCusto.length
  const quantos = `${lista.length} ${lista.length === 1 ? 'aparelho' : 'aparelhos'}`
  const instagram = loja.instagram ? `@${loja.instagram.replace(/^@/, '')}` : ''
  const cidade = loja.cidade || 'Imperatriz-MA'

  const documento = (
    <Document title={interno ? 'PhoneItz · Estoque completo' : 'PhoneItz · Aparelhos disponíveis'} author="PhoneItz" creator="PhoneItz" producer="PhoneItz" language="pt-BR">
      <Page size="A4" style={s.pagina} wrap>
        <View style={s.topo} fixed>
          <View style={s.marca}>
            {simboloDataUrl && <Image src={simboloDataUrl} style={{ width: 13, height: 21.6 }} />}
            <Text style={s.marcaNome}>PhoneItz</Text>
          </View>
          <Text style={s.topoDireita}>
            {interno ? 'Estoque completo' : 'Aparelhos disponíveis'}
            {'\n'}
            {dataHora(agora)}
          </Text>
        </View>

        <Text style={s.titulo}>{interno ? 'Estoque' : 'Aparelhos disponíveis'}</Text>
        <Text style={s.subtitulo}>
          {interno
            ? [
                `${quantos} na loja`,
                contar('disponivel') ? `${contar('disponivel')} à venda` : null,
                contar('reservado') ? `${contar('reservado')} ${contar('reservado') === 1 ? 'reservado' : 'reservados'}` : null,
                contar('rascunho') ? `${contar('rascunho')} fora do site` : null,
              ]
                .filter(Boolean)
                .join(' · ')
            : `${quantos} à venda em ${cidade}${instagram ? ` · ${instagram}` : ''}`}
        </Text>

        {interno && lista.length > 0 && (
          <View style={s.resumo}>
            <View style={[s.caixa, { marginRight: 8 }]}>
              <Text style={s.caixaRotulo}>Valor de venda</Text>
              <Text style={s.caixaValor}>{formatarReaisCurto(valorVenda)}</Text>
              <Text style={s.caixaNota}>{comPreco.length === lista.length ? 'soma dos preços à vista' : `${comPreco.length} de ${lista.length} com preço`}</Text>
            </View>
            <View style={[s.caixa, { marginRight: 8 }]}>
              <Text style={s.caixaRotulo}>Custo</Text>
              <Text style={s.caixaValor}>{formatarReaisCurto(custo)}</Text>
              <Text style={s.caixaNota}>{semCusto ? `${semCusto} sem custo no estoque` : 'o que você pagou, com frete'}</Text>
            </View>
            <View style={s.caixa}>
              <Text style={s.caixaRotulo}>Lucro bruto previsto</Text>
              <Text style={s.caixaValor}>{`${lucro < 0 ? '-' : ''}${formatarReaisCurto(Math.abs(lucro))}`}</Text>
              <Text style={s.caixaNota}>{lucro < 0 ? 'abaixo do que você pagou, no Pix' : 'se vender tudo no Pix'}</Text>
            </View>
          </View>
        )}

        {!interno && <View style={{ height: 16 }} />}

        {lista.length === 0 ? (
          <Text style={s.vazio}>{interno ? 'Nenhum aparelho no estoque agora.' : 'Nenhum aparelho à venda agora.'}</Text>
        ) : (
          <>
            <Text style={s.secao}>{interno ? 'Aparelhos' : 'Escolha o seu'}</Text>
            {lista.map((i, n) => {
              const a = i.aparelho
              const foto = fotos[n]
              const custoA = i.custoCentavos
              const lucroA = a.preco_centavos && custoA !== null ? a.preco_centavos - custoA : null
              const parcela = maiorParcelamento(a.preco_centavos, loja.taxasBp)
              const detalhe = [
                a.condicao === 'lacrado' ? 'Lacrado' : a.estado ? `Seminovo, ${ROTULO_ESTADO[a.estado].toLowerCase()}` : 'Seminovo',
                a.condicao === 'seminovo' && a.bateria_saude !== null ? `bateria ${a.bateria_saude}%` : null,
                a.versao ? ROTULO_VERSAO[a.versao] : null,
              ]
                .filter(Boolean)
                .join(' · ')
              const selo = SELO[a.status]
              const dias = interno ? diasNaLoja(i.entrouEm, agora) : null
              return (
                <View key={a.id} style={s.item} wrap={false}>
                  {foto ? <Image src={foto} style={s.foto} /> : <View style={s.fotoVazia} />}
                  <View style={s.meio}>
                    {interno && (
                      <View style={s.linhaCodigo}>
                        <Text style={s.codigo}>{a.codigo}</Text>
                        {selo && <Text style={[s.selo, { backgroundColor: selo.fundo, color: selo.texto }]}>{selo.rotulo}</Text>}
                      </View>
                    )}
                    <Text style={s.nome}>
                      {i.nomeModelo} · {rotuloCapacidade(a.capacidade_gb)} · {a.cor}
                    </Text>
                    <Text style={s.detalhe}>{detalhe}</Text>
                    {dias && <Text style={s.detalhe}>{dias}</Text>}
                  </View>
                  <View style={s.direita}>
                    <Text style={s.preco}>{a.preco_centavos ? formatarReaisCurto(a.preco_centavos) : 'Sem preço'}</Text>
                    {!interno && parcela && (
                      <Text style={s.pequeno}>
                        ou {parcela.vezes}x de {formatarReaisCurto(parcela.parcela)}
                      </Text>
                    )}
                    {interno && <Text style={s.pequeno}>custo {custoA !== null ? formatarReaisCurto(custoA) : 'não preenchido'}</Text>}
                    {interno && lucroA !== null && (
                      <Text style={[s.lucro, { color: lucroA < 0 ? COR.terracota : COR.ok }]}>
                        {lucroA < 0 ? `prejuízo ${formatarReaisCurto(-lucroA)}` : `lucro ${formatarReaisCurto(lucroA)}`}
                      </Text>
                    )}
                  </View>
                </View>
              )
            })}
          </>
        )}

        <View style={s.rodape} fixed>
          <Text>
            {interno
              ? 'Documento interno, com custo e lucro. Não envie para clientes.'
              : `Preços de ${dataHora(agora).split(' às ')[0]}, sujeitos a disponibilidade. Parcelas no cartão com a taxa incluída.`}
          </Text>
          <Text render={({ pageNumber, totalPages }) => `${pageNumber} de ${totalPages}`} />
        </View>
      </Page>
    </Document>
  )

  return pdf(documento).toBlob()
}
