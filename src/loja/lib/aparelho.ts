import type { Acompanha, Aparelho, AparelhoCompleto, Chip, Estado, Modelo, PecaNome, PecaStatus, Versao } from "./tipos";

export { CAPACIDADES_TODAS as CAPACIDADES } from "./catalogo-apple";

export function rotuloCapacidade(gb: number): string {
  return gb >= 1024 ? `${gb / 1024} TB` : `${gb} GB`;
}

// Estado do seminovo (pedido do Pedro, 24/12/2026): só "Seminovo" e "Semizero".
export const ROTULO_ESTADO: Record<Estado, string> = {
  impecavel: "Semizero",
  marcas_leves: "Seminovo",
  marcas_visiveis: "Seminovo",
};

export const ROTULO_VERSAO: Record<Versao, string> = {
  brasil: "Brasil",
  importado: "Importado",
};

export const ROTULO_CHIP: Record<Chip, string> = {
  fisico_esim: "Chip físico e eSIM",
  so_esim: "Só eSIM (não aceita chip físico)",
};

export const ROTULO_ACOMPANHA: Record<Acompanha, string> = {
  caixa: "Caixa",
  cabo: "Carregador",
  pelicula: "Película",
  recibo: "Recibo de compra",
};

export const ROTULO_PECA: Record<PecaNome, string> = {
  tela: "Tela",
  bateria: "Bateria",
  camera_traseira: "Câmera traseira",
  camera_frontal: "Câmera frontal e Face ID",
  tampa_traseira: "Tampa traseira",
  alto_falante: "Alto-falante",
  outra: "Outra peça",
};

export const ROTULO_PECA_STATUS: Record<PecaStatus, string> = {
  original: "peça original",
  nao_original: "peça paralela",
  usada: "peça original usada",
  desconhecida: "peça desconhecida",
};

export const ROTULO_STATUS = {
  rascunho: "Rascunho",
  disponivel: "Disponível",
  reservado: "Reservado",
  vendido: "Vendido",
} as const;

/** "iPhone 14 128 GB Preto" */
export function nomeAparelho(a: Pick<Aparelho, "capacidade_gb" | "cor">, modelo: Pick<Modelo, "nome">): string {
  return `${modelo.nome} ${rotuloCapacidade(a.capacidade_gb)} ${a.cor}`.replace(/\s+/g, " ").trim();
}

/**
 * Outros aparelhos para mostrar embaixo da página de um: primeiro o mesmo modelo, depois a mesma linha
 * (iPhone 15, 15 Plus, 15 Pro...), depois o preço mais perto.
 */
export function aparelhosParecidos<T extends Pick<Aparelho, "id" | "modelo_slug" | "preco_centavos"> & { modelo: Pick<Modelo, "linha"> }>(
  atual: T,
  lista: T[],
  quantos = 4,
): T[] {
  const preco = atual.preco_centavos ?? 0;
  const grupo = (x: T) => (x.modelo_slug === atual.modelo_slug ? 0 : x.modelo.linha === atual.modelo.linha ? 1 : 2);
  return lista
    .filter((x) => x.id !== atual.id)
    .sort((x, y) => grupo(x) - grupo(y) || Math.abs((x.preco_centavos ?? 0) - preco) - Math.abs((y.preco_centavos ?? 0) - preco))
    .slice(0, quantos);
}

export function semPecaTrocada(a: Pick<Aparelho, "condicao" | "pecas">): boolean {
  return a.condicao === "lacrado" || a.pecas.length === 0;
}

/** Tira acentos e deixa só letras, números e hífen. */
export function paraSlug(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Endereço do aparelho, sem o código interno: "iphone-14-128gb-preto-3f9a2c".
 * O final vem do identificador do aparelho, para dois aparelhos iguais não terem o mesmo endereço.
 */
export function gerarSlugAparelho(id: string, modelo: Pick<Modelo, "nome">, capacidadeGb: number, cor: string): string {
  const cap = capacidadeGb >= 1024 ? `${capacidadeGb / 1024}tb` : `${capacidadeGb}gb`;
  const final = id
    .replace(/[^0-9a-f]/gi, "")
    .slice(0, 6)
    .toLowerCase();
  return paraSlug(`${modelo.nome} ${cap} ${cor} ${final}`);
}

/** Ordem dos códigos: A01, A02 … A09, A10, A100 (número como número, não como texto). */
export function compararCodigo(a: string, b: string): number {
  return a.localeCompare(b, "pt-BR", { numeric: true, sensitivity: "base" });
}

/** Próximo código livre: maior número usado + 1, com o mesmo prefixo. */
export function proximoCodigo(codigosUsados: string[], prefixo = "A"): string {
  let maior = 0;
  for (const c of codigosUsados) {
    const m = /^([A-Z]{1,3})(\d{2,4})$/.exec(c);
    if (m && m[1] === prefixo) maior = Math.max(maior, Number(m[2]));
  }
  return `${prefixo}${String(maior + 1).padStart(2, "0")}`;
}

/**
 * O que falta para publicar (mesma regra do banco, para mostrar antes de tentar).
 * Lista vazia = pode publicar.
 */
export function faltandoParaPublicar(a: Aparelho, qtdFotos: number): string[] {
  const faltando: string[] = [];
  if (!a.preco_centavos) faltando.push("preço");
  if (!a.versao) faltando.push("versão (Brasil ou importado)");
  if (!a.chip) faltando.push("chip");
  if (!a.imei_consultado || !a.imei_consultado_em) faltando.push("IMEI consultado na Anatel, com a data");
  if (a.condicao === "seminovo") {
    if (!a.estado) faltando.push("estado");
    if (!a.detalhe_estado?.trim()) faltando.push("detalhe do estado");
    if (a.bateria_saude === null) faltando.push("saúde da bateria");
    if (a.face_id_ok === null) faltando.push("Face ID");
    if (a.face_id_ok === false && !a.face_id_detalhe?.trim()) faltando.push("detalhe do Face ID");
  } else if (!a.foto_caixa_ok) {
    faltando.push("foto da caixa lacrada");
  }
  if (qtdFotos < 3) faltando.push("pelo menos 3 fotos");
  return faltando;
}

/** Transforma o erro do banco "PUBLICAR_FALTANDO: a; b" numa lista legível. */
export function lerErroPublicacao(mensagem: string): string[] | null {
  const m = /PUBLICAR_FALTANDO:\s*(.+)$/.exec(mensagem);
  return m
    ? (m[1] ?? "")
        .split(";")
        .map((s) => s.trim())
        .filter(Boolean)
    : null;
}

/** Garantia que vale para o aparelho: a dele, senão a padrão, senão nenhuma. */
export function garantiaDoAparelho(a: Pick<Aparelho, "garantia_texto">, padrao: string | null): string | null {
  const propria = a.garantia_texto?.trim();
  if (propria) return propria;
  const geral = padrao?.trim();
  return geral || null;
}

export function ordenarFotos<T extends { ordem: number }>(fotos: T[]): T[] {
  return [...fotos].sort((x, y) => x.ordem - y.ordem);
}

export function capa(a: Pick<AparelhoCompleto, "fotos">) {
  return ordenarFotos(a.fotos)[0] ?? null;
}

/** Preço antigo para mostrar riscado ("de R$ 2.399 por R$ 2.200"), só se for maior que o atual e o aparelho estiver à venda. */
export function precoAntigo(a: { status: string; preco_centavos: number | null; preco_anterior_centavos?: number | null }): number | null {
  const antes = a.preco_anterior_centavos ?? null;
  if (a.status === "vendido" || !a.preco_centavos || !antes || antes <= a.preco_centavos) return null;
  return antes;
}
