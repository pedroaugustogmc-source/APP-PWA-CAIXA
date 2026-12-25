// Assistente de desconto (pedido do Pedro, 24/12/2026): quando o cliente pede desconto, até quanto
// dá para baixar sem perder o lucro mínimo, e respostas prontas para negociar no tom do Pedro
// (WhatsApp, primeira pessoa, curto, sem enfeite). Só o painel vê. Quem decide e manda é o Pedro.
//
// Regra, em centavos e em múltiplos de R$ 50:
// - último preço (piso) = custo total + lucro mínimo, para cima (a mesma regra do preço inteligente);
//   aparelho consignado: o mínimo combinado com o dono.
// - 1ª oferta: tira uns 30% da folga (no mínimo R$ 50); 2ª: uns 60%; depois, o último preço.
// - proposta do cliente: no piso ou acima, aceita (com o lucro); abaixo, contraproposta no meio do
//   caminho, nunca abaixo do piso.
// O desconto vale para o Pix à vista. Nada de brinde, prazo ou garantia: isso só com o sim do Pedro.

export interface FatosDoAparelho {
  bateria?: number | null
  todoOriginal?: boolean
  anatel?: boolean
}

export interface EntradaDesconto {
  precoCentavos: number
  /** Custo total; null quando não está cadastrado (aí não dá para calcular o mínimo). */
  custoCentavos: number | null
  lucroMinimoCentavos: number
  /** Aparelho de terceiro: o mínimo vem do dono, e o lucro é a comissão. */
  consignado?: { precoMinimoCentavos: number; lucroCentavos: (precoCentavos: number) => number } | null
  ofertaCentavos?: number | null
  fatos?: FatosDoAparelho
}

export interface PassoDesconto {
  rotulo: string
  preco: number
  lucro: number | null
}

export interface AvaliacaoOferta {
  tipo: 'sem_desconto' | 'aceita' | 'contraproposta'
  oferta: number
  lucro: number | null
  contraproposta: number | null
  lucroContraproposta: number | null
  frase: string
}

export interface ResultadoDesconto {
  piso: number | null
  folga: number | null
  passos: PassoDesconto[]
  avaliacao: AvaliacaoOferta | null
  respostas: { titulo: string; texto: string }[]
  semCusto: boolean
}

const PASSO = 5_000
const paraCima = (c: number) => Math.ceil(c / PASSO) * PASSO
const paraBaixo = (c: number) => Math.floor(c / PASSO) * PASSO
const maisPerto = (c: number) => Math.round(c / PASSO) * PASSO

export function reais(c: number): string {
  return `R$ ${(c / 100).toLocaleString('pt-BR', { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 })}`
}

/** Uma frase só com o que é verdade sobre o aparelho (nada inventado). */
export function fraseDosFatos(f: FatosDoAparelho | undefined): string {
  if (!f) return ''
  const partes: string[] = []
  if (f.bateria !== null && f.bateria !== undefined) partes.push(`tá com ${f.bateria}% de bateria`)
  if (f.todoOriginal) partes.push('é todo original')
  if (f.anatel) partes.push('tem o IMEI conferido na Anatel')
  if (!partes.length) return ''
  const juntas = partes.length === 1 ? partes[0]! : `${partes.slice(0, -1).join(', ')} e ${partes[partes.length - 1]}`
  return `Ele ${juntas}.`
}

export function assistenteDesconto(e: EntradaDesconto): ResultadoDesconto {
  const preco = Math.round(e.precoCentavos)
  const lucroDe = (p: number): number | null =>
    e.consignado ? e.consignado.lucroCentavos(p) : e.custoCentavos !== null && e.custoCentavos > 0 ? p - Math.round(e.custoCentavos) : null
  const piso = e.consignado
    ? Math.round(e.consignado.precoMinimoCentavos)
    : e.custoCentavos !== null && e.custoCentavos > 0
      ? paraCima(Math.round(e.custoCentavos) + Math.max(0, e.lucroMinimoCentavos))
      : null
  const fatos = fraseDosFatos(e.fatos)
  const comFatos = (t: string) => (fatos ? `${t} ${fatos}` : t)

  if (piso === null) {
    return {
      piso: null,
      folga: null,
      passos: [],
      avaliacao: null,
      respostas: [{ titulo: 'Segurar o preço', texto: comFatos(`Esse fica R$ ${(preco / 100).toLocaleString('pt-BR')} no Pix.`) }],
      semCusto: true,
    }
  }

  const folga = preco - piso
  const passos: PassoDesconto[] = []
  if (folga >= PASSO) {
    const p1 = Math.max(piso, preco - Math.max(PASSO, paraBaixo(folga * 0.3)))
    const p2 = Math.max(piso, preco - paraBaixo(folga * 0.6))
    const lista: [string, number][] = [
      ['1ª oferta', p1],
      ['Para fechar hoje', p2],
      ['Último preço', piso],
    ]
    for (const [rotulo, p] of lista) if (!passos.some((x) => x.preco === p) && p < preco) passos.push({ rotulo, preco: p, lucro: lucroDe(p) })
  }

  const respostas: { titulo: string; texto: string }[] = []
  if (!passos.length) {
    respostas.push({ titulo: 'Segurar o preço', texto: comFatos(`Esse já tá no menor preço que eu consigo fazer: ${reais(preco)} no Pix.`) })
  } else {
    const [primeiro, segundo] = passos
    respostas.push({ titulo: primeiro!.rotulo, texto: comFatos(`Consigo fazer por ${reais(primeiro!.preco)} no Pix.`) })
    if (segundo && segundo.preco !== piso) respostas.push({ titulo: segundo.rotulo, texto: `Pra fechar hoje, deixo por ${reais(segundo.preco)} no Pix. Abaixo disso não consigo.` })
    respostas.push({ titulo: 'Último preço', texto: `Meu último preço nele é ${reais(piso)} no Pix. Se quiser, já separo pra você.` })
  }

  let avaliacao: AvaliacaoOferta | null = null
  const oferta = e.ofertaCentavos && e.ofertaCentavos > 0 ? Math.round(e.ofertaCentavos) : null
  if (oferta !== null) {
    if (oferta >= preco) {
      avaliacao = { tipo: 'sem_desconto', oferta, lucro: lucroDe(oferta), contraproposta: null, lucroContraproposta: null, frase: `Fechado, ${reais(preco)} no Pix. Me passa seu nome que eu já separo.` }
    } else if (oferta >= piso) {
      avaliacao = { tipo: 'aceita', oferta, lucro: lucroDe(oferta), contraproposta: null, lucroContraproposta: null, frase: `Fechado, ${reais(oferta)} no Pix. Me passa seu nome que eu já separo.` }
    } else {
      const contra = Math.max(piso, maisPerto((oferta + preco) / 2))
      avaliacao = {
        tipo: 'contraproposta',
        oferta,
        lucro: lucroDe(oferta),
        contraproposta: contra,
        lucroContraproposta: lucroDe(contra),
        frase: `Por ${reais(oferta)} não consigo, mas faço ${reais(contra)} no Pix.`,
      }
    }
  }

  return { piso, folga, passos, avaliacao, respostas, semCusto: false }
}
