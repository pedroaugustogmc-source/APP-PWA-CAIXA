import { horasDesde } from "./datas";

/** Depois de quantos dias no site o painel sugere baixar o preço. */
export const DIAS_SUGERIR_BAIXA = 7;
export const DIAS_SUGERIR_MINIMO = 14;

export type SugestaoPreco = {
  /** Dias no site desde que foi publicado. */
  dias: number;
  /** 1: passou de 7 dias (5% a menos). 2: passou de 14 dias (10% a menos). */
  etapa: 1 | 2;
  atual: number;
  /** Preço sugerido, ou null quando o preço já está no que o Pedro pagou (baixar daria prejuízo). */
  sugerido: number | null;
  /** Preço que deixa o lucro mínimo, se o custo estiver cadastrado. */
  minimo: number | null;
  /** Lucro bruto no preço sugerido, se o custo estiver cadastrado. */
  lucro: number | null;
};

const PASSO = 5000; // R$ 50
const paraBaixo = (c: number) => Math.floor(c / PASSO) * PASSO;
const paraCima = (c: number) => Math.ceil(c / PASSO) * PASSO;

/**
 * Sugestão de preço para aparelho parado no site. Só o Pedro vê.
 * - 7 dias ou mais: 5% a menos. 14 dias ou mais: 10% a menos. Sempre arredondado para baixo em R$ 50.
 * - Enquanto o lucro está acima do mínimo, a sugestão para no preço mínimo (custo + lucro mínimo).
 * - Se o lucro já está abaixo do mínimo, continua em porcentagem, mas nunca abaixo do que o Pedro pagou.
 * - Já no que pagou (ou abaixo): não sugere baixar; o aviso continua, sem preço, para refazer fotos e divulgar.
 * - Depois de qualquer mudança de preço, o aviso some por 7 dias.
 */
export function sugestaoParaParado(
  a: { status: string; publicado_em: string | null; preco_centavos: number | null; custo_centavos: number | null; preco_mudou_em?: string | null },
  lucroMinimo: number,
  agora: Date = new Date(),
): SugestaoPreco | null {
  if (a.status !== "disponivel" || !a.preco_centavos || !a.publicado_em) return null;
  const dias = Math.floor(horasDesde(a.publicado_em, agora) / 24);
  if (dias < DIAS_SUGERIR_BAIXA) return null;
  // Depois de mudar o preço, espera mais 7 dias antes de sugerir de novo.
  if (a.preco_mudou_em && horasDesde(a.preco_mudou_em, agora) < DIAS_SUGERIR_BAIXA * 24) return null;
  const atual = a.preco_centavos;
  const etapa: 1 | 2 = dias >= DIAS_SUGERIR_MINIMO ? 2 : 1;
  const porPorcentagem = paraBaixo(atual * (etapa === 1 ? 0.95 : 0.9));
  const custo = a.custo_centavos != null && a.custo_centavos > 0 ? a.custo_centavos : null;
  if (custo === null) {
    return porPorcentagem > 0 && porPorcentagem < atual ? { dias, etapa, atual, sugerido: porPorcentagem, minimo: null, lucro: null } : null;
  }
  const minimo = paraCima(custo + lucroMinimo);
  const piso = atual > minimo ? minimo : paraCima(custo);
  const sugerido = Math.max(porPorcentagem, piso);
  if (sugerido >= atual) return { dias, etapa, atual, sugerido: null, minimo, lucro: atual - custo };
  return { dias, etapa, atual, sugerido, minimo, lucro: sugerido - custo };
}
