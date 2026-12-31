// Leitura do IMEI pela câmera e sugestão do modelo.
// O modelo sai do começo do IMEI (os 8 primeiros números, o "TAC"), comparando
// com os aparelhos que a loja JÁ cadastrou: nada de tabela inventada.
import { imeiValido, modeloDoAparelho } from './integracoes'
import { MODELOS_APPLE, type ModeloApple } from '../loja/lib/catalogo-apple'

/** Acha um IMEI válido (15 números, dígito verificador certo) no texto lido de um código. */
export function imeiDoTexto(texto: string): string | null {
  const blocos = texto.match(/\d[\d\s-]{13,}\d/g) ?? []
  for (const bloco of blocos) {
    const d = bloco.replace(/\D/g, '')
    for (let i = 0; i + 15 <= d.length; i++) {
      const candidato = d.slice(i, i + 15)
      if (imeiValido(candidato)) return candidato
    }
  }
  return null
}

/**
 * Acha o IMEI no texto que a câmera LEU (número escrito na tela ou na etiqueta), linha por linha.
 * Mais rígido que o do código de barras: só aceita 15 números em blocos inteiros da mesma linha
 * ("35 693803 564380 9" ou "356938035643809"), com o dígito verificador certo. Nunca recorta
 * 15 números do meio de uma sequência maior, que é onde a leitura de texto inventa número.
 */
export function imeiDoTextoLido(texto: string): string | null {
  const achados: string[] = []
  for (const linha of texto.split(/\r?\n/)) {
    const blocos = (linha.replace(/[Oo]/g, '0').match(/\d+/g) ?? []).filter((b) => b.length <= 15)
    for (let i = 0; i < blocos.length; i++) {
      let junto = ''
      for (let j = i; j < blocos.length && junto.length < 15; j++) {
        junto += blocos[j]
        if (junto.length === 15 && imeiValido(junto)) achados.push(junto)
      }
    }
  }
  // Mais de um IMEI diferente na mesma imagem (ex.: IMEI e IMEI2 juntos): devolve o primeiro.
  return achados[0] ?? null
}

/**
 * A leitura de texto só vale quando o mesmo número aparece duas vezes nas últimas leituras
 * (o IMEI ainda passa pelo dígito verificador). Antes exigia duas seguidas: com a imagem
 * alternando entre recortes e tratamentos, "duas nas últimas quatro" acha mais rápido sem perder a segurança.
 */
export class ConfirmacaoDeLeitura {
  private recentes: string[] = []
  ver(imei: string | null): string | null {
    if (!imei) {
      this.recentes = [...this.recentes, ''].slice(-4)
      return null
    }
    const viu = this.recentes.includes(imei)
    this.recentes = [...this.recentes, imei].slice(-4)
    return viu ? imei : null
  }
}

/**
 * Prepara a imagem para o leitor de número: tons de cinza, inverte tela escura (modo escuro do iPhone,
 * letra branca no fundo preto) e deixa preto e branco pelo limiar de Otsu. Mexe direto nos pixels.
 */
export function prepararParaLeitura(px: Uint8ClampedArray, inverter: 'auto' | 'sim' | 'nao' = 'auto'): void {
  const n = px.length / 4
  if (!n) return
  const cinza = new Uint8Array(n)
  const hist = new Array<number>(256).fill(0)
  let soma = 0
  for (let i = 0; i < n; i++) {
    const g = Math.round(px[i * 4]! * 0.299 + px[i * 4 + 1]! * 0.587 + px[i * 4 + 2]! * 0.114)
    cinza[i] = g
    hist[g] = hist[g]! + 1
    soma += g
  }
  const inverte = inverter === 'sim' || (inverter === 'auto' && soma / n < 110)
  // Otsu: o limiar que melhor separa letra e fundo.
  let total = 0
  for (let t = 0; t < 256; t++) total += t * hist[t]!
  let pesoFundo = 0
  let somaFundo = 0
  let melhor = 0
  let limiar = 128
  for (let t = 0; t < 256; t++) {
    pesoFundo += hist[t]!
    if (!pesoFundo) continue
    const pesoFrente = n - pesoFundo
    if (!pesoFrente) break
    somaFundo += t * hist[t]!
    const m1 = somaFundo / pesoFundo
    const m2 = (total - somaFundo) / pesoFrente
    const v = pesoFundo * pesoFrente * (m1 - m2) * (m1 - m2)
    if (v > melhor) {
      melhor = v
      limiar = t
    }
  }
  for (let i = 0; i < n; i++) {
    let b = cinza[i]! > limiar ? 255 : 0
    if (inverte) b = 255 - b
    px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = b
    px[i * 4 + 3] = 255
  }
}

export const tacDo = (imei: string) => imei.replace(/\D/g, '').slice(0, 8)

export interface AparelhoConhecido {
  id?: string
  nome: string | null
  modelo: string | null
  imei: string | null
  imei2: string | null
}

/** O modelo do catálogo que bate com o nome/versão de um aparelho cadastrado. */
export function modeloDoCatalogo(a: { nome?: string | null; modelo?: string | null }): ModeloApple | null {
  const nome = modeloDoAparelho({ nome: a.nome, modelo: a.modelo }).toLowerCase()
  if (!nome) return null
  // O nome mais comprido primeiro: "iPhone 13 Pro Max" antes de "iPhone 13".
  const porTamanho = [...MODELOS_APPLE].sort((x, y) => y.nome.length - x.nome.length)
  return porTamanho.find((m) => nome === m.nome.toLowerCase() || nome.startsWith(`${m.nome.toLowerCase()} `)) ?? null
}

export interface SugestaoModelo {
  modelo: ModeloApple
  /** Nome do aparelho da loja que tem o mesmo começo de IMEI. */
  igualA: string
  vezes: number
}

/** Sugere o modelo pelo começo do IMEI, se a loja já teve um aparelho igual. */
export function sugerirModeloPeloImei(imei: string, conhecidos: AparelhoConhecido[]): SugestaoModelo | null {
  const tac = tacDo(imei)
  if (tac.length !== 8) return null
  const contagem = new Map<string, { modelo: ModeloApple; igualA: string; vezes: number }>()
  for (const a of conhecidos) {
    const tacs = [a.imei, a.imei2].filter(Boolean).map((x) => tacDo(x!))
    if (!tacs.includes(tac)) continue
    const m = modeloDoCatalogo(a)
    if (!m) continue
    const atual = contagem.get(m.slug)
    contagem.set(m.slug, { modelo: m, igualA: atual?.igualA ?? (a.nome ?? m.nome), vezes: (atual?.vezes ?? 0) + 1 })
  }
  const lista = [...contagem.values()].sort((x, y) => y.vezes - x.vezes)
  // Dois modelos diferentes com o mesmo começo de IMEI: não arrisca.
  if (lista.length === 0 || (lista.length > 1 && lista[0]!.vezes === lista[1]!.vezes)) return null
  return lista[0]!
}

/** Já existe um aparelho com esse IMEI? (evita cadastrar o mesmo duas vezes) */
export function imeiRepetido(imei: string, conhecidos: AparelhoConhecido[], ignorarId?: string): AparelhoConhecido | null {
  const d = imei.replace(/\D/g, '')
  return conhecidos.find((a) => a.id !== ignorarId && (a.imei === d || a.imei2 === d)) ?? null
}
