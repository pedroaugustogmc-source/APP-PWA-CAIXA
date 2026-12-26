/** Ferramentas da Loja, cada uma com página e linha própria em Loja › Mais (pedido do Pedro, 24/12/2026). */
export type FerramentaLoja = 'parcelas' | 'imei' | 'nota-fiscal' | 'depreciacao' | 'membros'

export const FERRAMENTAS_LOJA: Record<FerramentaLoja, { titulo: string; descricao: string }> = {
  'nota-fiscal': { titulo: 'Nota fiscal', descricao: 'Comprovante de venda em PDF, gerado aqui, com o histórico das notas' },
  parcelas: { titulo: 'Simulador de parcelas', descricao: 'Parcelas de 1x a 12x com a taxa da maquininha embutida' },
  imei: { titulo: 'Restrição de IMEI', descricao: 'Consulta oficial da Anatel antes de comprar ou aceitar na troca' },
  depreciacao: { titulo: 'Depreciação de modelos', descricao: 'Quanto cada modelo perde por mês, para o valor na troca' },
  membros: { titulo: 'Membros da loja', descricao: 'Vendedores cadastram e vendem, sem ver o financeiro' },
}
