// Consignação (pedido do Pedro, 24/12/2026): vender o iPhone de outra pessoa e ficar com uma comissão.
// Contas puras, sem banco e sem tela. O banco (0052) faz a mesma conta na hora da venda: aqui é para mostrar antes.
//
// Regras do projeto (editáveis em Consignados › Regras):
// - comissão de 10% do preço de venda, com mínimo de R$ 200;
// - prazo de 21 dias; no máximo 2 aparelhos e R$ 6.000 somados ao mesmo tempo;
// - repasse ao dono em até 1 dia útil depois da venda;
// - o que sobra para o Pedro: comissão − R$ 20 de preparo − 3% do preço para a reserva de garantia.

export const PREPARO_CONSIGNADO = 20
export const GARANTIA_PCT = 3

export interface RegraComissao {
  comissao_pct: number
  comissao_minima: number
}

export interface RegrasConsignacao extends RegraComissao {
  prazo_dias: number
  max_aparelhos: number
  max_valor: number
}

export const REGRAS_PADRAO: RegrasConsignacao = { comissao_pct: 10, comissao_minima: 200, prazo_dias: 21, max_aparelhos: 2, max_valor: 6000 }

const centavos = (v: number) => Math.round(v * 100)
const reaisDe = (c: number) => c / 100

/** Comissão da loja na venda por `preco` (reais). Igual ao banco: % do preço, com mínimo, nunca acima do preço. */
export function comissaoConsignado(preco: number, r: RegraComissao): number {
  const pct = centavos((preco * r.comissao_pct) / 100)
  return reaisDe(Math.min(centavos(preco), Math.max(pct, centavos(r.comissao_minima))))
}

/** Quanto o dono recebe se vender por `preco`. */
export function repasseConsignado(preco: number, r: RegraComissao): number {
  return reaisDe(centavos(preco) - centavos(comissaoConsignado(preco, r)))
}

/** O que sobra para o Pedro: comissão − preparo − reserva de garantia (3% do preço). */
export function sobraConsignado(preco: number, r: RegraComissao): number {
  return reaisDe(centavos(comissaoConsignado(preco, r)) - centavos(PREPARO_CONSIGNADO) - centavos((preco * GARANTIA_PCT) / 100))
}

/** Teto de compra do projeto: 0,97 × preço de venda − 290 (R$ 40 de preparo + R$ 250 de lucro mínimo), para baixo de 5 em 5. */
export function tetoDeCompra(precoVenda: number): number {
  return Math.max(0, Math.floor((0.97 * precoVenda - 290) / 5) * 5)
}

/** Lucro comprando por `pago` e vendendo por `venda`: venda − R$ 40 − 3% − pago (conta do projeto). */
export function lucroComprando(venda: number, pago: number): number {
  return reaisDe(centavos(venda) - centavos(40) - centavos((venda * GARANTIA_PCT) / 100) - centavos(pago))
}

export interface OfertaDupla {
  /** Base de venda usada na conta: mediana do mercado, se houver; senão, o preço de anúncio. */
  baseVenda: number
  usouMercado: boolean
  compraAte: number
  lucroCompra: number
  vendePor: number
  donoRecebe: number
  sobraConsignado: number
  /** Frase pronta para mandar ao dono. */
  frase: string
  /** Qual compensa mais para o Pedro e por quê. */
  conselho: string
}

const real = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 })

/** "Compro agora por R$ X ou vendo para você por R$ Y e você recebe R$ Z": quando cada uma compensa mais. */
export function ofertaDupla(precoAnuncio: number, r: RegraComissao, medianaMercado?: number | null): OfertaDupla {
  const usouMercado = !!medianaMercado && medianaMercado > 0
  const baseVenda = usouMercado ? medianaMercado! : precoAnuncio
  const compraAte = tetoDeCompra(baseVenda)
  const lucroCompra = lucroComprando(baseVenda, compraAte)
  const donoRecebe = repasseConsignado(precoAnuncio, r)
  const sobra = sobraConsignado(precoAnuncio, r)
  const frase = `Compro agora por ${real(compraAte)}, à vista. Ou vendo para você por ${real(precoAnuncio)} e você recebe ${real(donoRecebe)} quando vender.`
  const diferenca = lucroCompra - sobra
  const conselho =
    compraAte <= 0
      ? 'Comprar não dá lucro nesse preço: só consignação.'
      : diferenca > 100
        ? `Comprar rende cerca de ${real(Math.round(diferenca))} a mais, mas usa ${real(compraAte)} do caixa e o risco fica com você.`
        : `Consignar rende quase o mesmo (${real(sobra)}) sem usar caixa e sem risco de ficar com o aparelho: prefira consignar.`
  return { baseVenda, usouMercado, compraAte, lucroCompra, vendePor: precoAnuncio, donoRecebe, sobraConsignado: sobra, frase, conselho }
}

/** Próximo dia útil (segunda a sexta) depois de uma data AAAA-MM-DD. Igual ao banco. */
export function proximoDiaUtil(iso: string): string {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`)
  const dow = d.getUTCDay() // 0 domingo ... 6 sábado
  d.setUTCDate(d.getUTCDate() + (dow === 5 ? 3 : dow === 6 ? 2 : 1))
  return d.toISOString().slice(0, 10)
}

export function somarDias(iso: string, dias: number): string {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + dias)
  return d.toISOString().slice(0, 10)
}

/** Dias de `hoje` até `data` (negativo = já passou). */
export function diasAte(data: string, hoje: string): number {
  return Math.round((Date.parse(`${data.slice(0, 10)}T12:00:00Z`) - Date.parse(`${hoje.slice(0, 10)}T12:00:00Z`)) / 86_400_000)
}

export function codigoConsignacao(numero: number): string {
  return `CS-${String(numero).padStart(4, '0')}`
}

/** CPF com os dígitos verificadores certos (recusa 000.000.000-00 e parecidos). */
export function cpfValido(cpf: string): boolean {
  const d = cpf.replace(/\D/g, '')
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false
  const dv = (n: number) => {
    let soma = 0
    for (let i = 0; i < n; i++) soma += Number(d[i]) * (n + 1 - i)
    const r = (soma * 10) % 11
    return r === 10 ? 0 : r
  }
  return dv(9) === Number(d[9]) && dv(10) === Number(d[10])
}

export function formatarCpf(cpf: string): string {
  const d = cpf.replace(/\D/g, '')
  return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : cpf
}

export function formatarTelefone(tel: string): string {
  const d = tel.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '')
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return tel
}

/** Link do WhatsApp para o dono (Brasil), com a mensagem pronta. */
export function linkWhatsApp(tel: string, mensagem: string): string | null {
  let d = tel.replace(/\D/g, '')
  if (d.length === 10 || d.length === 11) d = `55${d}`
  if (d.length < 12 || d.length > 13) return null
  return `https://wa.me/${d}?text=${encodeURIComponent(mensagem)}`
}

// ---------- Conferência de procedência ----------
export type ChaveProcedencia = 'imei_anatel' | 'sem_icloud' | 'documento_conferido' | 'face_id' | 'pecas_ok'
export const ITENS_PROCEDENCIA: { chave: ChaveProcedencia; rotulo: string; dica: string }[] = [
  { chave: 'imei_anatel', rotulo: 'IMEI regular na Anatel', dica: 'Consulte em Celular Legal (anatel.gov.br) e confira que não tem restrição.' },
  { chave: 'sem_icloud', rotulo: 'Buscar iPhone desligado e sem conta iCloud', dica: 'Ajustes › [nome] › Buscar: desligado. Se tiver conta, o dono sai na sua frente.' },
  { chave: 'documento_conferido', rotulo: 'Documento com foto do dono conferido', dica: 'Nome igual ao do comprovante ou da nota.' },
  { chave: 'face_id', rotulo: 'Face ID funcionando', dica: 'Cadastre um rosto e teste.' },
  { chave: 'pecas_ok', rotulo: 'Sem "peça desconhecida"', dica: 'Ajustes › Geral › Sobre: tela, bateria e câmera sem aviso.' },
]
export type OrigemComprovada = 'nota_fiscal' | 'comprovante_compra' | 'caixa_e_documento' | 'declaracao'
export const ORIGENS: { valor: OrigemComprovada; rotulo: string }[] = [
  { valor: 'nota_fiscal', rotulo: 'Nota fiscal no nome do dono' },
  { valor: 'comprovante_compra', rotulo: 'Comprovante de compra (loja, site ou recibo)' },
  { valor: 'caixa_e_documento', rotulo: 'Caixa original com o mesmo IMEI' },
  { valor: 'declaracao', rotulo: 'Declaração de procedência assinada (no contrato)' },
]
export const ROTULO_ORIGEM: Record<OrigemComprovada, string> = Object.fromEntries(ORIGENS.map((o) => [o.valor, o.rotulo])) as Record<OrigemComprovada, string>

export type Procedencia = Record<ChaveProcedencia, boolean> & { origem: OrigemComprovada | '' }

export function procedenciaCompleta(p: Procedencia): boolean {
  return ITENS_PROCEDENCIA.every((i) => p[i.chave]) && p.origem !== ''
}

// ---------- Situação de cada consignação ----------
export type StatusConsignacao = 'na_loja' | 'vendido' | 'repassado' | 'devolvido'
export const ROTULO_STATUS: Record<StatusConsignacao, string> = {
  na_loja: 'Na loja',
  vendido: 'Vendido · falta repassar',
  repassado: 'Repassado ao dono',
  devolvido: 'Devolvido ao dono',
}

export interface Limites {
  qtd: number
  soma: number
  cabeQtd: boolean
  cabeValor: boolean
}

/** Cabe mais um aparelho de `preco` nos limites? (o banco confere de novo ao salvar) */
export function limites(naLoja: { preco_anuncio: number }[], preco: number, r: Pick<RegrasConsignacao, 'max_aparelhos' | 'max_valor'>): Limites {
  const qtd = naLoja.length
  const soma = naLoja.reduce((t, c) => t + Number(c.preco_anuncio), 0)
  return { qtd, soma, cabeQtd: qtd + 1 <= r.max_aparelhos, cabeValor: soma + (preco || 0) <= r.max_valor }
}

/** Aparelho consignado parado no site: baixa de 5% (7 dias) ou 10% (14 dias), nunca abaixo do mínimo do dono. */
export function sugestaoParadoConsignado(
  s: { dias: number; atual: number; sugeridoPorcentagem: number | null },
  minimoCentavos: number,
  r: RegraComissao,
): { sugerido: number | null; lucro: number } {
  const alvo = s.sugeridoPorcentagem === null ? null : Math.max(s.sugeridoPorcentagem, minimoCentavos)
  const sugerido = alvo !== null && alvo < s.atual ? alvo : null
  const preco = (sugerido ?? s.atual) / 100
  return { sugerido, lucro: Math.round(comissaoConsignado(preco, r) * 100) }
}
