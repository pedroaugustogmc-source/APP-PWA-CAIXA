// Conferência de compra com prova + leitura por print (pedido do Pedro, 24/12/2026).
// "O QUINTO (5) E O SEGUNDO (2) QUERO QUE APAREÇA SÓ PRA MIM." Nada daqui aparece para o cliente.
import { imeiValido } from './luhn'
import { MODELOS_APPLE, type ModeloApple } from '../loja/lib/catalogo-apple'

// ---------------------------------------------------------------------
// Checklist
// ---------------------------------------------------------------------
export type ItemConferencia = 'face_id' | 'anatel' | 'tela' | 'sobre' | 'bateria' | 'icloud' | 'recibo' | 'outra'

export interface DefinicaoItem {
  chave: ItemConferencia
  titulo: string
  dica: string
  obrigatorio: boolean
}

/** Na ordem em que o Pedro confere no encontro. Os 3 obrigatórios são a prova mínima para concluir. */
export const ITENS_CONFERENCIA: DefinicaoItem[] = [
  { chave: 'face_id', titulo: 'Face ID funcionando', dica: 'Foto ou vídeo curto desbloqueando com o rosto, ou o print de Ajustes › Face ID e Código.', obrigatorio: true },
  { chave: 'anatel', titulo: 'IMEI regular na Anatel', dica: 'Print da consulta no site da Anatel com o resultado e a data.', obrigatorio: true },
  { chave: 'tela', titulo: 'Tela conferida', dica: 'Foto da tela ligada, com fundo branco, sem manchas nem pixel morto.', obrigatorio: true },
  { chave: 'sobre', titulo: 'Tela Sobre', dica: 'Print de Ajustes › Geral › Sobre (modelo, capacidade, IMEI). Também serve para preencher o cadastro.', obrigatorio: false },
  { chave: 'bateria', titulo: 'Saúde da bateria', dica: 'Print de Ajustes › Bateria › Saúde da Bateria.', obrigatorio: false },
  { chave: 'icloud', titulo: 'iCloud e Buscar desligados', dica: 'Print de Ajustes › seu nome › Buscar, com "Buscar iPhone" desligado.', obrigatorio: false },
  { chave: 'recibo', titulo: 'Recibo de compra assinado', dica: 'Foto do recibo com os dados do vendedor, o IMEI e a assinatura.', obrigatorio: false },
  { chave: 'outra', titulo: 'Outras fotos', dica: 'Qualquer outra prova: caixa, nota fiscal, documento do vendedor.', obrigatorio: false },
]

export const OBRIGATORIOS: ItemConferencia[] = ITENS_CONFERENCIA.filter((i) => i.obrigatorio).map((i) => i.chave)

export const TITULO_ITEM: Record<ItemConferencia, string> = Object.fromEntries(ITENS_CONFERENCIA.map((i) => [i.chave, i.titulo])) as Record<
  ItemConferencia,
  string
>

/** O que falta para concluir: item obrigatório sem o "conferido" ou sem foto. */
export function faltaParaConcluir(itens: Partial<Record<ItemConferencia, boolean>>, fotosPorItem: Partial<Record<ItemConferencia, number>>): ItemConferencia[] {
  return OBRIGATORIOS.filter((k) => itens[k] !== true || !(fotosPorItem[k] ?? 0))
}

/** Lê a mensagem do banco ("CONFERENCIA_FALTANDO: face_id, tela") em títulos legíveis. */
export function faltaDoErro(mensagem: string | null | undefined): string[] {
  const m = /CONFERENCIA_FALTANDO:\s*([a-z_,\s]+)/.exec(mensagem ?? '')
  if (!m) return []
  return (m[1] ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s): s is ItemConferencia => s in TITULO_ITEM)
    .map((k) => TITULO_ITEM[k])
}

// ---------------------------------------------------------------------
// Leitura por print (tela "Sobre" e "Saúde da Bateria" do iPhone)
// ---------------------------------------------------------------------
export interface LeituraPrint {
  modelo: ModeloApple | null
  capacidadeGb: number | null
  bateria: number | null
  imei: string | null
  imei2: string | null
  serie: string | null
  ciclos: number | null
}

export const LEITURA_VAZIA: LeituraPrint = { modelo: null, capacidadeGb: null, bateria: null, imei: null, imei2: null, serie: null, ciclos: null }

const CAPACIDADES = [64, 128, 256, 512, 1024]

/** Tira acentos e deixa minúsculo, para comparar o que a leitura de texto devolve (ela erra acento). */
function simples(t: string): string {
  return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

/** Modelos do catálogo do mais comprido para o mais curto, para "iPhone 13 Pro Max" ganhar de "iPhone 13". */
const MODELOS_POR_TAMANHO = [...MODELOS_APPLE].sort((a, b) => b.nome.length - a.nome.length)

function modeloNoTexto(trecho: string): ModeloApple | null {
  const t = ` ${simples(trecho).replace(/[^a-z0-9()ªº ]+/g, ' ').replace(/\s+/g, ' ')} `
  for (const m of MODELOS_POR_TAMANHO) {
    const nome = simples(m.nome).replace(/[^a-z0-9()ªº ]+/g, ' ').replace(/\s+/g, ' ').trim()
    if (t.includes(` ${nome} `)) return m
  }
  return null
}

/** Os IMEIs válidos de uma linha (15 números em blocos inteiros, dígito verificador certo). */
function imeisDaLinha(linha: string): string[] {
  const blocos = (linha.replace(/[Oo]/g, '0').match(/\d+/g) ?? []).filter((b) => b.length <= 15)
  const achados: string[] = []
  for (let i = 0; i < blocos.length; i++) {
    let junto = ''
    for (let j = i; j < blocos.length && junto.length < 15; j++) {
      junto += blocos[j]
      if (junto.length === 15 && imeiValido(junto)) achados.push(junto)
    }
  }
  return achados
}

/**
 * Lê o texto de um print do iPhone (tela Sobre ou Saúde da Bateria, em português ou inglês).
 * Só devolve o que achou com segurança; o resto fica null para o Pedro preencher.
 */
export function lerPrintDoIphone(texto: string): LeituraPrint {
  const r: LeituraPrint = { ...LEITURA_VAZIA }
  const linhas = texto.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  const imeis: string[] = []

  for (let i = 0; i < linhas.length; i++) {
    const linha = linhas[i] ?? ''
    const s = simples(linha)
    const seguinte = linhas[i + 1] ?? ''

    // Modelo: "Nome do Modelo iPhone 13" / "Model Name iPhone 13" (às vezes o valor vem na linha de baixo).
    if (!r.modelo && /(nome do modelo|model name)/.test(s)) {
      r.modelo = modeloNoTexto(linha) ?? modeloNoTexto(seguinte)
    }

    // Bateria: "Capacidade Máxima 88%" / "Maximum Capacity 88%".
    if (r.bateria === null && /(capacidade m.?.?xima|maximum capacity)/.test(s)) {
      const n = /(\d{2,3})\s*%?/.exec(linha.replace(/.*?(xima|capacity)/i, '')) ?? /(\d{2,3})\s*%?/.exec(seguinte)
      const v = n ? Number(n[1]) : NaN
      if (v >= 50 && v <= 100) r.bateria = v
    } else if (r.capacidadeGb === null && /^(capacidade|capacity)\b/.test(s) && !/(xima|maximum)/.test(s)) {
      // Capacidade: "Capacidade 128 GB" / "Capacity 1 TB" (nunca "Disponível", que é o espaço livre).
      const alvo = `${linha} ${/\d/.test(linha) ? '' : seguinte}`
      const m = /(\d{1,4})\s*([GT])\s*[B8]/i.exec(alvo)
      if (m) {
        const gb = (m[2] ?? '').toUpperCase() === 'T' ? Number(m[1]) * 1024 : Number(m[1])
        if (CAPACIDADES.includes(gb)) r.capacidadeGb = gb
      }
    }

    // Ciclos: "Contagem de Ciclos 145" / "Cycle Count 145".
    if (r.ciclos === null && /(contagem de ciclos|cycle count)/.test(s)) {
      const m = /(\d{1,4})/.exec(linha.replace(/.*?(ciclos|count)/i, '')) ?? /(\d{1,4})/.exec(seguinte)
      if (m) r.ciclos = Number(m[1])
    }

    // Número de série: "Número de Série F2LXK0A1N72Q" / "Serial Number ...".
    if (!r.serie && /(n.?mero de s.?rie|serial number)/.test(s)) {
      const resto = linha.replace(/.*?(s.?rie|number)/i, '').trim() || seguinte
      const m = /\b([A-Z0-9]{8,12})\b/.exec(resto.toUpperCase())
      const serie = m?.[1]
      if (serie && /[A-Z]/.test(serie) && /\d/.test(serie)) r.serie = serie
    }

    // IMEI: em qualquer linha que fale de IMEI, ou na linha seguinte.
    if (/\bimei/.test(s)) {
      for (const im of [...imeisDaLinha(linha), ...(imeisDaLinha(linha).length ? [] : imeisDaLinha(seguinte))]) {
        if (!imeis.includes(im)) imeis.push(im)
      }
    }
  }

  // Sem a palavra "IMEI" por perto (leitura falhou no rótulo): aceita um número válido solto.
  if (imeis.length === 0) {
    for (const l of linhas) for (const im of imeisDaLinha(l)) if (!imeis.includes(im)) imeis.push(im)
  }
  r.imei = imeis[0] ?? null
  r.imei2 = imeis[1] ?? null

  // Modelo sem o rótulo: só aceita se aparecer um nome de iPhone completo.
  if (!r.modelo) {
    for (const l of linhas) {
      if (/iphone/i.test(l) && !/\bde\b/i.test(l)) {
        const m = modeloNoTexto(l)
        if (m) {
          r.modelo = m
          break
        }
      }
    }
  }
  if (r.modelo && r.capacidadeGb !== null && !r.modelo.capacidades.includes(r.capacidadeGb)) {
    // Capacidade que esse modelo nunca teve: leitura errada; melhor não preencher.
    r.capacidadeGb = null
  }
  return r
}

/** Junta a leitura de dois prints (ex.: Sobre + Saúde da Bateria). O primeiro que achou vale. */
export function juntarLeituras(a: LeituraPrint, b: LeituraPrint): LeituraPrint {
  // IMEIs diferentes dos dois prints, na ordem em que apareceram (nunca o mesmo número duas vezes).
  const imeis = [a.imei, a.imei2, b.imei, b.imei2].filter((x, i, l): x is string => !!x && l.indexOf(x) === i)
  return {
    modelo: a.modelo ?? b.modelo,
    capacidadeGb: a.capacidadeGb ?? b.capacidadeGb,
    bateria: a.bateria ?? b.bateria,
    imei: imeis[0] ?? null,
    imei2: imeis[1] ?? null,
    serie: a.serie ?? b.serie,
    ciclos: a.ciclos ?? b.ciclos,
  }
}

export function leituraVazia(l: LeituraPrint): boolean {
  return !l.modelo && l.capacidadeGb === null && l.bateria === null && !l.imei && !l.serie && l.ciclos === null
}

/** Resumo do que foi lido, em uma linha, para o Pedro conferir. */
export function resumoLeitura(l: LeituraPrint): string {
  const partes: string[] = []
  if (l.modelo) partes.push(l.modelo.nome)
  if (l.capacidadeGb) partes.push(l.capacidadeGb >= 1024 ? `${l.capacidadeGb / 1024} TB` : `${l.capacidadeGb} GB`)
  if (l.bateria !== null) partes.push(`bateria ${l.bateria}%`)
  if (l.ciclos !== null) partes.push(`${l.ciclos} ciclos`)
  if (l.imei) partes.push(`IMEI final ${l.imei.slice(-4)}`)
  if (l.imei2) partes.push(`IMEI 2 final ${l.imei2.slice(-4)}`)
  if (l.serie) partes.push(`série ${l.serie}`)
  return partes.join(' · ')
}

export interface DiferencaCadastro {
  campo: 'modelo' | 'capacidade' | 'bateria' | 'imei'
  noCadastro: string
  noPrint: string
}

/** Compara o que o print mostra com o que está no cadastro. Diferença é sinal de alerta. */
export function compararComCadastro(
  l: LeituraPrint,
  cad: { modelo: string | null; capacidade_gb: number | null; bateria_saude: number | null; imei: string | null; imei2?: string | null },
): DiferencaCadastro[] {
  const dif: DiferencaCadastro[] = []
  const cadModelo = cad.modelo ? modeloNoTexto(cad.modelo) : null
  if (l.modelo && cadModelo && cadModelo.slug !== l.modelo.slug) dif.push({ campo: 'modelo', noCadastro: cad.modelo ?? '', noPrint: l.modelo.nome })
  if (l.capacidadeGb && cad.capacidade_gb && cad.capacidade_gb !== l.capacidadeGb) dif.push({ campo: 'capacidade', noCadastro: `${cad.capacidade_gb} GB`, noPrint: `${l.capacidadeGb} GB` })
  if (l.bateria !== null && cad.bateria_saude !== null && cad.bateria_saude !== undefined && cad.bateria_saude !== l.bateria) {
    dif.push({ campo: 'bateria', noCadastro: `${cad.bateria_saude}%`, noPrint: `${l.bateria}%` })
  }
  const cadImeis = [cad.imei, cad.imei2].map((x) => (x ?? '').replace(/\D/g, '')).filter(Boolean)
  if (l.imei && cadImeis.length && !cadImeis.includes(l.imei)) dif.push({ campo: 'imei', noCadastro: `final ${(cadImeis[0] ?? '').slice(-4)}`, noPrint: `final ${l.imei.slice(-4)}` })
  return dif
}

// ---------------------------------------------------------------------
// Fileiras da tela: o leitor às vezes devolve o valor antes do rótulo ("128 GB" e depois "Capacidade")
// porque o número fica um pouco mais alto. Pela posição de cada trecho lido, junta na mesma linha
// o que está na mesma fileira da tela, da esquerda para a direita: "Capacidade  128 GB".
// ---------------------------------------------------------------------
export interface TrechoLido {
  texto: string
  x0: number
  y0: number
  x1: number
  y1: number
}

export function juntarFileiras(trechos: TrechoLido[]): string {
  const validos = trechos.filter((t) => t.texto.trim() && t.y1 > t.y0)
  if (!validos.length) return ''
  const alturas = validos.map((t) => t.y1 - t.y0).sort((a, b) => a - b)
  const alturaTipica = alturas[Math.floor(alturas.length / 2)] ?? 1
  const porCentro = [...validos].sort((a, b) => (a.y0 + a.y1) / 2 - (b.y0 + b.y1) / 2)
  const fileiras: TrechoLido[][] = []
  for (const t of porCentro) {
    const centro = (t.y0 + t.y1) / 2
    const atual = fileiras[fileiras.length - 1]
    const centroAtual = atual ? atual.reduce((s, x) => s + (x.y0 + x.y1) / 2, 0) / atual.length : null
    if (atual && centroAtual !== null && Math.abs(centro - centroAtual) < alturaTipica * 0.6) atual.push(t)
    else fileiras.push([t])
  }
  return fileiras
    .map((f) =>
      f
        .sort((a, b) => a.x0 - b.x0)
        .map((t) => t.texto.trim())
        .join('  '),
    )
    .join('\n')
}
