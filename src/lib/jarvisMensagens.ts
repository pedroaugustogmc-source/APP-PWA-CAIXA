import { MODELOS_APPLE } from '../loja/lib/catalogo-apple'

// Textos no jeito do Pedro (pedido do Pedro, 25/12/2026): frase curta, primeira pessoa, sem lista
// com emoji e sem frase de vendedor. Só usa o que está cadastrado: nada de promessa que ele não fez
// (garantia só se ele escreveu a dele no anúncio; troca e parcelamento só se ele disser).

export interface AnuncioJarvis {
  id: string
  codigo: string
  modelo_slug: string
  capacidade_gb: number
  cor: string | null
  condicao: 'seminovo' | 'lacrado'
  bateria_saude: number | null
  estado: string | null
  detalhe_estado: string | null
  preco_centavos: number | null
  status: string
  garantia_texto: string | null
}

export interface ContaParaCobrar {
  cliente_nome: string | null
  descricao: string
  valor: number
  data_vencimento: string
}

/** "R$ 2.590" (sem centavos quando é redondo) ou "R$ 2.590,50". */
export function reaisMensagem(v: number): string {
  const redondo = Math.round(v * 100) % 100 === 0
  return `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: redondo ? 0 : 2, maximumFractionDigits: redondo ? 0 : 2 })}`
}

const gb = (n: number) => (n >= 1024 ? `${n / 1024} TB` : `${n} GB`)
const dataBr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
const primeiroNome = (n: string | null) => (n ?? '').trim().split(/\s+/)[0] ?? ''

export function nomeDoAnuncio(a: Pick<AnuncioJarvis, 'modelo_slug' | 'capacidade_gb'>): string {
  const m = MODELOS_APPLE.find((x) => x.slug === a.modelo_slug)
  return `${m?.nome ?? a.modelo_slug} de ${gb(a.capacidade_gb)}`
}

function corTexto(cor: string | null): string | null {
  if (!cor || /a conferir/i.test(cor)) return null
  return cor.toLowerCase()
}

/** Três jeitos de falar do mesmo aparelho, para não repetir sempre a mesma frase. */
export function mensagemAnuncio(a: AnuncioJarvis, variacao = 0): string {
  const nome = nomeDoAnuncio(a)
  const cor = corTexto(a.cor)
  const preco = a.preco_centavos ? reaisMensagem(a.preco_centavos / 100) : null
  const detalhe = a.detalhe_estado?.trim() ? a.detalhe_estado.trim().replace(/\.$/, '') : null
  const garantia = a.garantia_texto?.trim() ? a.garantia_texto.trim().replace(/\.$/, '') : null
  const v = ((variacao % 3) + 3) % 3

  if (a.condicao === 'lacrado') {
    const frases = [
      `Tenho ${nome} lacrado${cor ? `, ${cor}` : ''}.${preco ? ` Sai por ${preco}.` : ''}`,
      `Chegou ${nome} lacrado na caixa${cor ? `, cor ${cor}` : ''}.${preco ? ` ${preco}.` : ''}`,
      `${nome.charAt(0).toUpperCase()}${nome.slice(1)}, lacrado${cor ? `, ${cor}` : ''}.${preco ? ` Valor: ${preco}.` : ''}`,
    ]
    return [frases[v], garantia ? `Garantia: ${garantia}.` : null, v === 1 ? 'Quer que eu separe pra você?' : 'Se quiser, te mando foto da caixa.'].filter(Boolean).join(' ')
  }

  const bateria = a.bateria_saude ? `bateria em ${a.bateria_saude}%` : null
  const partes = [cor, bateria].filter(Boolean).join(', ')
  const frases = [
    `Tenho aqui um ${nome}${partes ? `, ${partes}` : ''}.`,
    `Chegou ${nome}${cor ? ` ${cor}` : ''}.${bateria ? ` Bateria ${a.bateria_saude}%.` : ''}`,
    `Esse é o ${nome}${cor ? ` na cor ${cor}` : ''}${bateria ? `, com ${a.bateria_saude}% de bateria` : ''}.`,
  ]
  const fechos = ['Quer ver mais foto ou vídeo?', 'Se quiser, te mando um vídeo dele funcionando.', 'Qualquer dúvida me chama aqui.']
  return [
    frases[v],
    detalhe ? `${detalhe.charAt(0).toUpperCase()}${detalhe.slice(1)}.` : null,
    preco ? (v === 2 ? `Valor: ${preco}.` : `Sai por ${preco}.`) : null,
    garantia ? `Garantia: ${garantia}.` : null,
    fechos[v],
  ]
    .filter(Boolean)
    .join(' ')
}

/** Lembrete de pagamento educado, conforme a data: antes, no dia ou atrasado. */
export function mensagemCobranca(c: ContaParaCobrar, hoje: string, variacao = 0): string {
  const nome = primeiroNome(c.cliente_nome)
  const oi = nome ? `Oi, ${nome}` : 'Oi'
  const oque = c.descricao.trim() ? c.descricao.trim().replace(/^(entrada (mensal|avulsa))$/i, 'parcela') : 'parcela'
  const oqueMin = oque.charAt(0).toLowerCase() + oque.slice(1)
  const valor = reaisMensagem(Number(c.valor))
  const v = ((variacao % 2) + 2) % 2
  if (c.data_vencimento < hoje) {
    return v === 0
      ? `${oi}, tudo bem? Passando pra lembrar da ${oqueMin} de ${valor}, que venceu dia ${dataBr(c.data_vencimento)}. Consegue ver pra mim hoje?`
      : `${oi}! A ${oqueMin} de ${valor} ficou em aberto desde ${dataBr(c.data_vencimento)}. Me avisa quando conseguir mandar.`
  }
  if (c.data_vencimento === hoje) {
    return v === 0
      ? `${oi}! Hoje é o dia da ${oqueMin}, ${valor}. Se for no Pix, me manda o comprovante por aqui.`
      : `${oi}, tudo certo? Só lembrando que a ${oqueMin} de ${valor} vence hoje.`
  }
  return v === 0
    ? `${oi}, tudo certo? Só lembrando que dia ${dataBr(c.data_vencimento)} vence a ${oqueMin}, ${valor}.`
    : `${oi}! Passando pra lembrar da ${oqueMin} de ${valor} no dia ${dataBr(c.data_vencimento)}.`
}

/** Link do WhatsApp com o texto pronto (com número quando tem; sem número, a pessoa escolhe o contato). */
export function linkWhatsapp(texto: string, numero?: string | null): string {
  const digitos = (numero ?? '').replace(/\D/g, '')
  const comPais = digitos && digitos.length <= 11 ? `55${digitos}` : digitos
  return `https://wa.me/${comPais}?text=${encodeURIComponent(texto)}`
}
