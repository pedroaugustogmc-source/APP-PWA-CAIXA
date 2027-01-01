// Melhorias da Loja aprovadas pelo Pedro (25/12/2026). Só usa o que ele já preencheu no painel:
// nenhuma garantia, prazo ou promessa é escrita aqui.
import { ROTULO_ACOMPANHA, garantiaDoAparelho, nomeAparelho } from './aparelho'
import { formatarReais, type Parcela } from './dinheiro'
import type { AparelhoCompleto, Configuracoes } from './tipos'

/** Vendido nas últimas 48 horas: fica no catálogo com a faixa "Vendido" e depois sai sozinho. */
export function vendidosNas48h<T extends { vendido_em: string | null }>(vendidos: T[], agora: number): T[] {
  return vendidos.filter((a) => {
    if (!a.vendido_em) return false
    const idade = agora - Date.parse(a.vendido_em)
    return idade >= 0 && idade <= 48 * 3_600_000
  })
}

export function fraseDoPix(precoCentavos: number, maior: Parcela | null): string | null {
  if (!maior || maior.vezes < 2) return null
  const diferenca = maior.total - precoCentavos
  // Centavos de arredondamento não são desconto.
  if (diferenca < 100) return null
  return `No Pix você paga ${formatarReais(diferenca)} a menos do que em ${maior.vezes}x no cartão.`
}

export interface Pergunta {
  pergunta: string
  resposta: string
}

export function perguntasFrequentes(
  a: AparelhoCompleto,
  config: Pick<Configuracoes, 'taxas_bp' | 'garantia_padrao' | 'texto_como_comprar'>,
  maior: Parcela | null,
): Pergunta[] {
  const saida: Pergunta[] = []
  const garantia = garantiaDoAparelho(a, config.garantia_padrao)
  if (garantia) saida.push({ pergunta: 'Tem garantia?', resposta: garantia })
  saida.push({
    pergunta: 'Posso parcelar?',
    resposta: maior && maior.vezes > 1 ? `Sim, em até ${maior.vezes}x no cartão. No Pix vale o preço à vista.` : 'Sim, no cartão. No Pix vale o preço à vista.',
  })
  saida.push({ pergunta: 'O que vem junto?', resposta: a.acompanha.length ? a.acompanha.map((x) => ROTULO_ACOMPANHA[x]).join(', ') : 'Só o aparelho.' })
  if (a.condicao === 'seminovo' && a.bateria_saude) saida.push({ pergunta: 'Como está a bateria?', resposta: `Saúde da bateria em ${a.bateria_saude}%.` })
  const como = config.texto_como_comprar?.trim()
  if (como) saida.push({ pergunta: 'Como compro?', resposta: como })
  return saida
}

export function mensagemNegociar(a: AparelhoCompleto): string {
  return `Oi! Tenho interesse no ${nomeAparelho(a, a.modelo)} do site. Queria conversar sobre o valor.`
}

export interface PedidoDeVenda {
  modelo: string
  capacidade: string
  bateria: string
  estado: string
  quer: 'vender' | 'consignar'
}

export function mensagemVender(p: PedidoDeVenda): string {
  const linhas = [
    p.quer === 'consignar' ? 'Oi! Quero que vocês vendam meu iPhone para mim.' : 'Oi! Quero vender meu iPhone.',
    `Modelo: ${p.modelo.trim()}`,
    p.capacidade ? `Capacidade: ${p.capacidade}` : '',
    p.bateria.trim() ? `Saúde da bateria: ${p.bateria.replace(/\D/g, '')}%` : '',
    p.estado.trim() ? `Estado: ${p.estado.trim()}` : '',
    'Mando as fotos em seguida.',
  ]
  return linhas.filter(Boolean).join('\n')
}

export function tituloDoModelo(nome: string): { titulo: string; descricao: string } {
  return {
    titulo: `${nome} seminovo em Imperatriz`,
    descricao: `${nome} à venda na PhoneItz, em Imperatriz-MA. Veja preço, bateria, fotos e parcelamento de cada aparelho.`,
  }
}
