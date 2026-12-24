// Dinheiro sempre em centavos inteiros. Nada de conta com vírgula flutuante.

const formatoBRL = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** R$ 2.390,00 (com espaço normal, não o espaço especial do Intl). */
export function formatarReais(centavos: number): string {
  return formatoBRL.format(centavos / 100).replace(/ /g, " ");
}

/** R$ 2.390 quando não tem centavos; R$ 2.390,50 quando tem. */
export function formatarReaisCurto(centavos: number): string {
  if (centavos % 100 === 0) {
    const inteiro = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 }).format(centavos / 100);
    return `R$ ${inteiro}`;
  }
  return formatarReais(centavos);
}

/**
 * Lê um valor digitado ("2.390", "2390,50", "R$ 2.390,00") e devolve centavos.
 * Devolve null se não for um valor válido.
 */
export function lerReais(texto: string): number | null {
  const limpo = texto.replace(/R\$/gi, "").replace(/\s/g, "");
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(limpo)) return null;
  const [inteiro, decimal = ""] = limpo.replace(/\./g, "").split(",");
  const centavos = Number(inteiro) * 100 + Number(decimal.padEnd(2, "0"));
  return Number.isSafeInteger(centavos) ? centavos : null;
}

/**
 * Lê uma taxa digitada ("15", "15,5", "4,99%") e devolve em centésimos de ponto
 * percentual (15% = 1500). Null se inválida. Vazio = null (não preenchida).
 */
export function lerTaxa(texto: string): number | null | "invalida" {
  const limpo = texto.replace("%", "").replace(/\s/g, "");
  if (limpo === "") return null;
  if (!/^\d{1,2}(,\d{1,2})?$/.test(limpo)) return "invalida";
  const [inteiro, decimal = ""] = limpo.split(",");
  const bp = Number(inteiro) * 100 + Number(decimal.padEnd(2, "0"));
  return bp >= 0 && bp <= 5000 ? bp : "invalida";
}

export function formatarTaxa(bp: number): string {
  const inteiro = Math.floor(bp / 100);
  const decimal = bp % 100;
  // Sempre com duas casas, como no app da InfinitePay (12,40%, não 12,4%).
  return decimal === 0 ? `${inteiro}` : `${inteiro},${String(decimal).padStart(2, "0")}`;
}

export interface Parcela {
  vezes: number;
  /** valor de cada parcela, em centavos */
  parcela: number;
  /** total que o cliente paga no cartão, em centavos (= parcela × vezes) */
  total: number;
  /** o que sobra para a loja depois da taxa, em centavos (nunca menor que o preço à vista) */
  recebido: number;
}

/**
 * O cliente paga a taxa e a loja recebe o preço à vista inteiro.
 * valor bruto = preço ÷ (1 − taxa); parcela = bruto ÷ vezes, arredondada para cima no centavo;
 * total = parcela × vezes. Conta feita com inteiros exatos (BigInt).
 */
export function calcularParcela(precoCentavos: number, taxaBp: number, vezes: number): Parcela {
  if (!Number.isSafeInteger(precoCentavos) || precoCentavos <= 0) throw new Error("preço inválido");
  if (!Number.isInteger(taxaBp) || taxaBp < 0 || taxaBp >= 10000) throw new Error("taxa inválida");
  if (!Number.isInteger(vezes) || vezes < 1 || vezes > 12) throw new Error("parcelas inválidas");

  const numerador = BigInt(precoCentavos) * 10000n;
  const denominador = BigInt(10000 - taxaBp) * BigInt(vezes);
  const parcela = (numerador + denominador - 1n) / denominador; // divisão arredondando para cima
  const total = parcela * BigInt(vezes);
  // A maquininha desconta a taxa do total; a loja recebe o resto (arredondado para baixo, pior caso).
  const recebido = (total * BigInt(10000 - taxaBp)) / 10000n;
  return { vezes, parcela: Number(parcela), total: Number(total), recebido: Number(recebido) };
}

/**
 * Tabela de 1x a 12x. Parcelas sem taxa preenchida ficam de fora.
 * Devolve lista vazia se nenhuma taxa foi preenchida ou se o preço não existe.
 */
export function tabelaParcelas(precoCentavos: number | null, taxasBp: (number | null)[]): Parcela[] {
  if (!precoCentavos || precoCentavos <= 0) return [];
  const tabela: Parcela[] = [];
  for (let i = 0; i < 12; i++) {
    const taxa = taxasBp[i];
    if (taxa === null || taxa === undefined) continue;
    tabela.push(calcularParcela(precoCentavos, taxa, i + 1));
  }
  return tabela;
}

/** Maior parcelamento disponível (para o cartão do catálogo), ou null. */
export function maiorParcelamento(precoCentavos: number | null, taxasBp: (number | null)[]): Parcela | null {
  const tabela = tabelaParcelas(precoCentavos, taxasBp);
  return tabela[tabela.length - 1] ?? null;
}
