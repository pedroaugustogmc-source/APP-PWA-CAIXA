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
