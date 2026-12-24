import { paraSlug, semPecaTrocada } from "./aparelho";
import {
  CAPACIDADES_TODAS,
  FAIXAS_PRECO,
  FAMILIAS_COR,
  familiaDaCor,
  linhasApple,
  TIPOS,
  tipoDoModelo,
  type TipoModelo,
} from "./catalogo-apple";
import type { AparelhoCompleto, Chip, Condicao, Versao } from "./tipos";

export type Ordem = "recentes" | "menor" | "maior" | "bateria";

export interface Filtros {
  cat: Condicao | null;
  linha: string | null; // slug da linha (geração), ex.: "iphone-14"
  modelo: string | null; // slug do modelo (versão), ex.: "iphone-14-pro"
  tipos: TipoModelo[]; // Pro Max, Pro, Plus...: atravessa as gerações
  caps: number[];
  cores: string[]; // famílias de cor
  precoMin: number | null; // reais inteiros
  precoMax: number | null;
  bateria: FaixaBateria | null;
  originais: boolean;
  versao: Versao | null;
  chip: Chip | null;
  ordem: Ordem;
}

export const FILTROS_VAZIOS: Filtros = {
  cat: null,
  linha: null,
  modelo: null,
  tipos: [],
  caps: [],
  cores: [],
  precoMin: null,
  precoMax: null,
  bateria: null,
  originais: false,
  versao: null,
  chip: null,
  ordem: "recentes",
};

export const BATERIAS_MINIMAS = [80, 85, 90, 95] as const;
/** "abaixo-80": seminovos com saúde da bateria menor que 80%. Os números são o mínimo, em %. */
export const FAIXAS_BATERIA = ["abaixo-80", ...BATERIAS_MINIMAS] as const;
export type FaixaBateria = (typeof FAIXAS_BATERIA)[number];
export const BATERIA_ABAIXO = "abaixo-80" as const;

export function rotuloFaixaBateria(b: FaixaBateria): string {
  return b === BATERIA_ABAIXO ? "Abaixo de 80%" : `${b}% ou mais`;
}

function lerFaixaBateria(valor: string | null): FaixaBateria | null {
  if (valor === BATERIA_ABAIXO) return BATERIA_ABAIXO;
  const n = Number(valor);
  return (BATERIAS_MINIMAS as readonly number[]).includes(n) ? (n as FaixaBateria) : null;
}
export const PRECO_MAXIMO_ACEITO = 100_000; // reais

type Leitor = { get(nome: string): string | null };

const TIPOS_VALIDOS = new Set<string>(TIPOS.map((t) => t.valor));
const FAMILIAS_VALIDAS = new Set(FAMILIAS_COR.map((f) => f.slug));

function lista(texto: string | null): string[] {
  return texto ? [...new Set(texto.split(",").map((x) => x.trim()).filter(Boolean))] : [];
}

function reais(texto: string | null): number | null {
  if (!texto || !/^\d{1,6}$/.test(texto)) return null;
  const n = Number(texto);
  return n > 0 && n <= PRECO_MAXIMO_ACEITO ? n : null;
}

/** Lê os filtros do endereço da página, ignorando valores inválidos. */
export function lerFiltros(params: Leitor): Filtros {
  const cat = params.get("cat");
  const versao = params.get("versao");
  const chip = params.get("chip");
  const ordem = params.get("ordem");
  const slug = (v: string | null) => (v && /^[a-z0-9-]{1,60}$/.test(v) ? v : null);
  let precoMin = reais(params.get("de"));
  let precoMax = reais(params.get("ate"));
  if (precoMin !== null && precoMax !== null && precoMin > precoMax) [precoMin, precoMax] = [precoMax, precoMin];
  return {
    cat: cat === "seminovo" || cat === "lacrado" ? cat : null,
    linha: slug(params.get("linha")),
    modelo: slug(params.get("modelo")),
    tipos: lista(params.get("tipo")).filter((t): t is TipoModelo => TIPOS_VALIDOS.has(t)),
    caps: lista(params.get("cap"))
      .map(Number)
      .filter((c) => (CAPACIDADES_TODAS as readonly number[]).includes(c))
      .sort((a, b) => a - b),
    cores: lista(params.get("cor")).filter((c) => FAMILIAS_VALIDAS.has(c)),
    precoMin,
    precoMax,
    bateria: lerFaixaBateria(params.get("bateria")),
    originais: params.get("originais") === "1",
    versao: versao === "brasil" || versao === "importado" ? versao : null,
    chip: chip === "fisico_esim" || chip === "so_esim" ? chip : null,
    ordem: ordem === "menor" || ordem === "maior" || ordem === "bateria" ? ordem : "recentes",
  };
}

/** Escreve os filtros no endereço (só o que está ligado). */
export function escreverFiltros(f: Filtros, extras: Record<string, string> = {}): string {
  const p = new URLSearchParams();
  if (f.cat) p.set("cat", f.cat);
  if (f.linha) p.set("linha", f.linha);
  if (f.modelo) p.set("modelo", f.modelo);
  if (f.tipos.length) p.set("tipo", f.tipos.join(","));
  if (f.caps.length) p.set("cap", f.caps.join(","));
  if (f.cores.length) p.set("cor", f.cores.join(","));
  if (f.precoMin) p.set("de", String(f.precoMin));
  if (f.precoMax) p.set("ate", String(f.precoMax));
  if (f.bateria) p.set("bateria", String(f.bateria));
  if (f.originais) p.set("originais", "1");
  if (f.versao) p.set("versao", f.versao);
  if (f.chip) p.set("chip", f.chip);
  if (f.ordem !== "recentes") p.set("ordem", f.ordem);
  for (const [k, v] of Object.entries(extras)) p.set(k, v);
  const s = p.toString().replace(/%2C/g, ",");
  return s ? `?${s}` : "";
}

/** Quantos grupos de filtro da janela "Filtros" estão ligados. */
export function contarFiltrosExtras(f: Filtros): number {
  return [
    f.tipos.length,
    f.caps.length,
    f.cores.length,
    f.precoMin !== null || f.precoMax !== null,
    f.bateria,
    f.originais,
    f.versao,
    f.chip,
  ].filter(Boolean).length;
}

export function algumFiltroLigado(f: Filtros): boolean {
  return Boolean(f.cat || f.linha || f.modelo || contarFiltrosExtras(f));
}

export function alternar<T>(lista: T[], item: T): T[] {
  return lista.includes(item) ? lista.filter((x) => x !== item) : [...lista, item];
}

export function aplicarFiltros(lista: AparelhoCompleto[], f: Filtros): AparelhoCompleto[] {
  const filtrados = lista.filter((a) => {
    if (f.cat && a.condicao !== f.cat) return false;
    if (f.linha && paraSlug(a.modelo.linha) !== f.linha) return false;
    if (f.modelo && a.modelo_slug !== f.modelo) return false;
    if (f.tipos.length && !f.tipos.includes(tipoDoModelo(a.modelo_slug))) return false;
    if (f.caps.length && !f.caps.includes(a.capacidade_gb)) return false;
    if (f.cores.length && !f.cores.includes(familiaDaCor(a.cor))) return false;
    if (f.precoMin !== null || f.precoMax !== null) {
      if (a.preco_centavos === null) return false;
      if (f.precoMin !== null && a.preco_centavos < f.precoMin * 100) return false;
      if (f.precoMax !== null && a.preco_centavos > f.precoMax * 100) return false;
    }
    if (f.bateria === BATERIA_ABAIXO) {
      // Lacrado sai com 100%; seminovo sem a saúde informada não entra.
      if (a.condicao !== "seminovo" || a.bateria_saude === null || a.bateria_saude >= 80) return false;
    } else if (f.bateria && a.condicao === "seminovo" && (a.bateria_saude ?? 0) < f.bateria) return false;
    if (f.originais && !semPecaTrocada(a)) return false;
    if (f.versao && a.versao !== f.versao) return false;
    if (f.chip && a.chip !== f.chip) return false;
    return true;
  });
  const porData = (a: AparelhoCompleto) => new Date(a.publicado_em ?? a.criado_em).getTime();
  const bateria = (a: AparelhoCompleto) => (a.condicao === "lacrado" ? 101 : (a.bateria_saude ?? 0));
  return filtrados.sort((x, y) => {
    if (f.ordem === "menor") return (x.preco_centavos ?? 0) - (y.preco_centavos ?? 0);
    if (f.ordem === "maior") return (y.preco_centavos ?? 0) - (x.preco_centavos ?? 0);
    if (f.ordem === "bateria") return bateria(y) - bateria(x) || porData(y) - porData(x);
    return porData(y) - porData(x);
  });
}

/** Faixa de preço (das prontas) que corresponde ao filtro, se houver. */
export function faixaAtual(f: Pick<Filtros, "precoMin" | "precoMax">): string | null {
  return FAIXAS_PRECO.find((x) => x.de === f.precoMin && x.ate === f.precoMax)?.slug ?? null;
}

/**
 * Todas as gerações e versões (do iPhone 8 ao Duo), da mais nova para a mais antiga, com quantos
 * aparelhos há em cada uma. As sem estoque continuam aparecendo, para o cliente poder pedir o
 * modelo pelo WhatsApp.
 */
export function linhasComContagem(lista: AparelhoCompleto[]) {
  const porLinha = new Map<string, number>();
  const porModelo = new Map<string, number>();
  for (const a of lista) {
    const l = paraSlug(a.modelo.linha);
    porLinha.set(l, (porLinha.get(l) ?? 0) + 1);
    porModelo.set(a.modelo_slug, (porModelo.get(a.modelo_slug) ?? 0) + 1);
  }
  const linhas = linhasApple().map((l) => ({
    slug: l.slug,
    nome: l.nome,
    ordem: l.ordem,
    quantidade: porLinha.get(l.slug) ?? 0,
    modelos: l.modelos.map((m) => ({ slug: m.slug, nome: m.nome, quantidade: porModelo.get(m.slug) ?? 0 })),
  }));
  // Linha de aparelho que não está na referência (modelo novo cadastrado só no banco): entra também.
  for (const a of lista) {
    const slug = paraSlug(a.modelo.linha);
    if (!linhas.some((l) => l.slug === slug)) {
      linhas.push({ slug, nome: a.modelo.linha, ordem: a.modelo.ordem, quantidade: porLinha.get(slug) ?? 0, modelos: [] });
    }
    const linha = linhas.find((l) => l.slug === slug)!;
    if (!linha.modelos.some((m) => m.slug === a.modelo_slug)) {
      linha.modelos.push({ slug: a.modelo_slug, nome: a.modelo.nome, quantidade: porModelo.get(a.modelo_slug) ?? 0 });
    }
  }
  return linhas.sort((x, y) => y.ordem - x.ordem);
}

/** Quantos aparelhos sobram para cada opção, mantendo os outros filtros escolhidos. */
export function contarOpcao(lista: AparelhoCompleto[], f: Filtros, mudanca: Partial<Filtros>): number {
  return aplicarFiltros(lista, { ...f, ...mudanca }).length;
}
