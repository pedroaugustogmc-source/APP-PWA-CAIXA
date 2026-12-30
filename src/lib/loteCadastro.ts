// Cadastro em lote por prints da tela Sobre (aprovado pelo Pedro, 25/12/2026, noite).
// Cada print da tela Sobre (com IMEI) vira um aparelho; o print da Saúde da Bateria que vem logo depois
// completa a bateria do mesmo aparelho. O Pedro só confere e põe custo e data.
import type { LeituraPrint } from './conferenciaCompra'
import type { ModeloApple } from '../loja/lib/catalogo-apple'
import { imeiValido } from './integracoes'

export interface LinhaLote {
  chave: string
  modelo: ModeloApple | null
  capacidadeGb: number | null
  bateria: number | null
  ciclos: number | null
  imei: string | null
  imei2: string | null
  serie: string | null
  /** Quais prints formaram a linha (1 = primeiro). */
  prints: number[]
}

export function agruparLeituras(porArquivo: LeituraPrint[]): { linhas: LinhaLote[]; ignorados: number[] } {
  const linhas: LinhaLote[] = []
  const ignorados: number[] = []
  porArquivo.forEach((l, i) => {
    const n = i + 1
    if (l.imei) {
      const repetida = linhas.find((x) => x.imei === l.imei)
      if (repetida) {
        // O mesmo aparelho em dois prints (ex.: Sobre em duas partes): junta.
        repetida.modelo ??= l.modelo
        repetida.capacidadeGb ??= l.capacidadeGb
        repetida.bateria ??= l.bateria
        repetida.ciclos ??= l.ciclos
        repetida.imei2 ??= l.imei2
        repetida.serie ??= l.serie
        repetida.prints.push(n)
        return
      }
      linhas.push({ chave: `p${n}`, modelo: l.modelo, capacidadeGb: l.capacidadeGb, bateria: l.bateria, ciclos: l.ciclos, imei: l.imei, imei2: l.imei2, serie: l.serie, prints: [n] })
      return
    }
    const ultima = linhas.at(-1)
    if ((l.bateria !== null || l.ciclos !== null) && ultima && ultima.bateria === null) {
      ultima.bateria = l.bateria
      ultima.ciclos ??= l.ciclos
      ultima.prints.push(n)
      return
    }
    ignorados.push(n)
  })
  return { linhas, ignorados }
}

export interface ConferenciaLinha {
  ok: boolean
  problemas: string[]
}

export function conferirLinha(
  l: { modelo: ModeloApple | null; capacidadeGb: number | null; imei: string | null; custo: number; dataCompra: string },
  e: { imeisNoEstoque: Set<string>; imeisNoLote: string[]; hoje: string },
): ConferenciaLinha {
  const problemas: string[] = []
  if (!l.modelo) problemas.push('Escolha o modelo')
  if (!l.capacidadeGb) problemas.push('Escolha a capacidade')
  if (!l.imei || !imeiValido(l.imei)) problemas.push('IMEI inválido')
  else if (e.imeisNoEstoque.has(l.imei)) problemas.push('Esse IMEI já está cadastrado')
  else if (e.imeisNoLote.filter((x) => x === l.imei).length > 1) problemas.push('IMEI repetido no lote')
  if (!(l.custo > 0)) problemas.push('Ponha quanto pagou')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(l.dataCompra) || l.dataCompra > e.hoje) problemas.push('Data da compra inválida')
  return { ok: problemas.length === 0, problemas }
}

export function nomeDoAparelhoLote(modelo: ModeloApple, capacidadeGb: number | null, cor: string | null): string {
  const cap = capacidadeGb ? (capacidadeGb >= 1024 ? ` ${capacidadeGb / 1024} TB` : ` ${capacidadeGb} GB`) : ''
  return `${modelo.nome.toUpperCase()}${cap}${cor?.trim() ? ` ${cor.trim().toUpperCase()}` : ''}`
}
