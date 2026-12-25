// Contrato de consignação em PDF (pedido do Pedro, 24/12/2026), feito no próprio celular, sem servidor.
// Itens pedidos no projeto: dados do dono, IMEI, estado do aparelho, preço mínimo, comissão, prazo,
// exclusividade, declaração de procedência, responsabilidade por dano ou perda e regra de devolução.
// É um modelo: o rodapé lembra de confirmar com um advogado. Carregado só ao tocar no botão.

import { Document, Font, Image, Page, StyleSheet, Text, View, pdf } from '@react-pdf/renderer'
import fonte400 from '../fonts/ibm-plex-sans-latin-400-normal.woff?url'
import fonte500 from '../fonts/ibm-plex-sans-latin-500-normal.woff?url'
import fonte600 from '../fonts/ibm-plex-sans-latin-600-normal.woff?url'
import { formatBRL } from './format'
import { codigoConsignacao, comissaoConsignado, formatarCpf, formatarTelefone, repasseConsignado, ROTULO_ORIGEM, type OrigemComprovada } from './consignacao'
import type { Consignacao } from '../hooks/useConsignacoes'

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
  Font.registerHyphenationCallback((palavra) => [palavra])
  fontesProntas = true
}

const COR = { grafite: '#2c2d2b', suave: '#5f5d58', linha: '#e3dfd6', papel: '#fffefb', fundo: '#f9f7f2' }

const s = StyleSheet.create({
  pagina: { backgroundColor: COR.papel, color: COR.grafite, fontFamily: 'Plex', fontSize: 9.5, lineHeight: 1.4, paddingTop: 28, paddingBottom: 50, paddingHorizontal: 40 },
  topo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  marca: { flexDirection: 'row', alignItems: 'center' },
  marcaNome: { fontSize: 14, fontWeight: 600, marginLeft: 7 },
  codigo: { fontSize: 9, color: COR.suave, textAlign: 'right' },
  titulo: { fontSize: 17, lineHeight: 1.25, fontWeight: 600, letterSpacing: -0.3, marginBottom: 10 },
  partes: { flexDirection: 'row', marginBottom: 9 },
  parte: { flex: 1, backgroundColor: COR.fundo, borderWidth: 1, borderColor: COR.linha, borderRadius: 8, padding: 9 },
  rotulo: { fontSize: 7, color: COR.suave, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 3 },
  forte: { fontWeight: 600 },
  clausula: { marginBottom: 5 },
  numero: { fontWeight: 600 },
  tabela: { borderWidth: 1, borderColor: COR.linha, borderRadius: 8, marginBottom: 8, marginTop: 2 },
  linha: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: COR.linha, paddingVertical: 3, paddingHorizontal: 9 },
  linhaFim: { flexDirection: 'row', paddingVertical: 3, paddingHorizontal: 9 },
  chave: { width: 130, color: COR.suave },
  valor: { flex: 1 },
  assinaturas: { flexDirection: 'row', marginTop: 24 },
  assinatura: { flex: 1, borderTopWidth: 1, borderTopColor: COR.grafite, paddingTop: 5, fontSize: 8.5, textAlign: 'center' },
  rodape: { position: 'absolute', bottom: 24, left: 40, right: 40, flexDirection: 'row', justifyContent: 'space-between', fontSize: 7.5, color: COR.suave, borderTopWidth: 1, borderTopColor: COR.linha, paddingTop: 7 },
})

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const dataLonga = (iso: string) => `${Number(iso.slice(8, 10))} de ${MESES[Number(iso.slice(5, 7)) - 1]} de ${iso.slice(0, 4)}`
const dataBr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`
const gb = (g: number | null) => (g ? (g >= 1024 ? `${g / 1024} TB` : `${g} GB`) : '')
const pct = (v: number) => `${v.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`

export interface IdentidadeLoja {
  nomeLoja: string
  responsavel: string | null
  documento: string | null
  endereco: string | null
}

function Linha({ a, b, fim }: { a: string; b: string; fim?: boolean }) {
  return (
    <View style={fim ? s.linhaFim : s.linha}>
      <Text style={s.chave}>{a}</Text>
      <Text style={s.valor}>{b}</Text>
    </View>
  )
}

function Clausula({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <Text style={s.clausula}>
      <Text style={s.numero}>{n}. </Text>
      {children}
    </Text>
  )
}

export function nomeArquivoContrato(c: Pick<Consignacao, 'numero' | 'dono_nome'>): string {
  const nome = c.dono_nome
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 ]/g, '')
    .trim()
    .split(/\s+/)[0]
  return `Contrato de consignacao ${codigoConsignacao(c.numero)}${nome ? ` ${nome}` : ''}.pdf`
}

export async function gerarContratoConsignacao(c: Consignacao, loja: IdentidadeLoja, simboloUrl = '/marca/simbolo.png'): Promise<Blob> {
  registrarFontes()
  const a = c.aparelho
  const aparelho = [a?.modelo || a?.nome || 'iPhone', gb(a?.capacidade_gb ?? null), a?.cor].filter(Boolean).join(' · ')
  const regra = { comissao_pct: c.comissao_pct, comissao_minima: c.comissao_minima }
  const imeis = [a?.imei, a?.imei2].filter(Boolean).join(' / ') || '______________________'
  const origem = ROTULO_ORIGEM[c.procedencia.origem as OrigemComprovada] ?? '______________________'
  const responsavel = loja.responsavel?.trim()
  const doc = (
    <Document title={`Contrato de consignação ${codigoConsignacao(c.numero)}`} author={loja.nomeLoja} creator={loja.nomeLoja} producer={loja.nomeLoja}>
      <Page size="A4" style={s.pagina}>
        <View style={s.topo}>
          <View style={s.marca}>
            <Image src={simboloUrl} style={{ width: 18, height: 18 }} />
            <Text style={s.marcaNome}>{loja.nomeLoja}</Text>
          </View>
          <Text style={s.codigo}>
            {codigoConsignacao(c.numero)}
            {'\n'}Imperatriz-MA, {dataLonga(c.entrada_em)}
          </Text>
        </View>

        <Text style={s.titulo}>Contrato de venda em consignação</Text>

        <View style={s.partes}>
          <View style={[s.parte, { marginRight: 6 }]}>
            <Text style={s.rotulo}>Consignante (dono do aparelho)</Text>
            <Text style={s.forte}>{c.dono_nome}</Text>
            <Text>CPF {c.dono_cpf ? formatarCpf(c.dono_cpf) : '___.___.___-__'}</Text>
            <Text>Telefone {c.dono_telefone ? formatarTelefone(c.dono_telefone) : '(__) _____-____'}</Text>
            <Text>{c.dono_endereco || 'Endereço: ______________________________'}</Text>
          </View>
          <View style={[s.parte, { marginLeft: 6 }]}>
            <Text style={s.rotulo}>Consignatário (loja)</Text>
            <Text style={s.forte}>{loja.nomeLoja}</Text>
            <Text>Responsável: {responsavel ? `${responsavel}, emancipado` : '______________________, emancipado'}</Text>
            <Text>{loja.documento ? `Documento ${loja.documento}` : 'Documento ______________________'}</Text>
            <Text>{loja.endereco || 'Imperatriz-MA'}</Text>
          </View>
        </View>

        <Text style={s.rotulo}>Aparelho</Text>
        <View style={s.tabela}>
          <Linha a="Modelo" b={aparelho} />
          <Linha a="IMEI" b={imeis} />
          <Linha a="Saúde da bateria" b={a?.bateria_saude != null ? `${a.bateria_saude}%` : '____%'} />
          <Linha a="Estado na entrega" b={c.estado || 'Conferido pelas duas partes na entrega.'} />
          <Linha a="Acompanha" b={c.acompanha || 'Só o aparelho.'} fim />
        </View>

        <Text style={s.rotulo}>Valores e prazo</Text>
        <View style={s.tabela}>
          <Linha a="Preço de anúncio" b={formatBRL(c.preco_anuncio)} />
          <Linha a="Preço mínimo" b={`${formatBRL(c.preco_minimo)} (abaixo disso, só com autorização por escrito do consignante)`} />
          <Linha a="Comissão da loja" b={`${pct(c.comissao_pct)} do preço de venda, com mínimo de ${formatBRL(c.comissao_minima)}`} />
          <Linha a="O consignante recebe" b={`${formatBRL(repasseConsignado(c.preco_anuncio, regra))} vendendo pelo anúncio · ${formatBRL(repasseConsignado(c.preco_minimo, regra))} vendendo pelo mínimo`} />
          <Linha a="Prazo" b={`${c.prazo_dias} dias: de ${dataBr(c.entrada_em)} até ${dataBr(c.vence_em)}`} fim />
        </View>

        <Clausula n={1}>
          O consignante entrega o aparelho acima à loja, que fica com ele durante o prazo para vender a terceiros, pelo preço de anúncio ou por um valor entre o preço mínimo e o preço de anúncio.
        </Clausula>
        <Clausula n={2}>
          Procedência: o consignante declara ser o legítimo dono do aparelho, que ele não é roubado, furtado nem tem restrição, e que não há conta iCloud nem bloqueio. Apresentou como origem: {origem}. O consignante responde civil e criminalmente por esta declaração.
        </Clausula>
        <Clausula n={3}>
          Comissão e repasse: o comprador paga à loja. Da venda, a loja fica com a comissão ({pct(c.comissao_pct)}, mínimo de {formatBRL(c.comissao_minima)}; por exemplo, {formatBRL(comissaoConsignado(c.preco_anuncio, regra))} vendendo por {formatBRL(c.preco_anuncio)}) e repassa o restante ao consignante por Pix em até 1 dia útil depois que o dinheiro da venda estiver disponível. Venda no cartão: a taxa fica com o comprador e o repasse é calculado sobre o preço à vista.
        </Clausula>
        <Clausula n={4}>
          {c.exclusividade
            ? 'Exclusividade: durante o prazo, só a loja vende o aparelho. Se o consignante quiser vender por conta própria, pede a devolução antes.'
            : 'Sem exclusividade: o consignante pode vender por conta própria, desde que avise a loja na hora e peça a devolução do aparelho.'}
        </Clausula>
        <Clausula n={5}>
          Guarda: enquanto estiver com a loja, o aparelho fica guardado com cuidado. Se for perdido ou danificado por culpa da loja, ela paga ao consignante o valor que ele receberia vendendo pelo preço mínimo ({formatBRL(repasseConsignado(c.preco_minimo, regra))}). Defeito que já existia antes da entrega é responsabilidade do consignante.
        </Clausula>
        <Clausula n={6}>
          Devolução: se o aparelho não for vendido no prazo, ou se o consignante pedir antes, a loja devolve o aparelho no estado em que recebeu, sem custo. O prazo pode ser renovado por acordo entre as partes.
        </Clausula>
        {/* A última cláusula fica junto das assinaturas: nunca sobra sozinha numa página. */}
        <View wrap={false}>
        <Clausula n={7}>
          Fica eleito o foro de Imperatriz-MA. As partes leram, conferiram o aparelho juntas e concordam com este contrato.
        </Clausula>

        <View style={s.assinaturas}>
          <View style={[s.assinatura, { marginRight: 18 }]}>
            <Text>{c.dono_nome}</Text>
            <Text style={{ color: COR.suave }}>Consignante</Text>
          </View>
          <View style={[s.assinatura, { marginLeft: 18 }]}>
            <Text>{responsavel || loja.nomeLoja}</Text>
            <Text style={{ color: COR.suave }}>Consignatário · {loja.nomeLoja}</Text>
          </View>
        </View>
        </View>

        <View style={s.rodape} fixed>
          <Text>{codigoConsignacao(c.numero)} · {loja.nomeLoja}</Text>
          <Text>Modelo de contrato: confirme com um advogado antes de usar.</Text>
        </View>
      </Page>
    </Document>
  )
  return pdf(doc).toBlob()
}

function entregarArquivo(blob: Blob, nomeArquivo: string) {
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

export async function baixarContratoConsignacao(c: Consignacao, loja: IdentidadeLoja): Promise<void> {
  const blob = await gerarContratoConsignacao(c, loja)
  entregarArquivo(blob, nomeArquivoContrato(c))
}
