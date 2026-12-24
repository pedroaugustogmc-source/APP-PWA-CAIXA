// Referência oficial dos iPhones (do iPhone 8 ao iPhone Duo), conferida em 04/12/2026.
// Usada nos filtros do site (todas as opções, mesmo sem estoque) e no painel
// (capacidades e cores sugeridas para cada modelo).
// Ao sair um iPhone novo: acrescentar aqui E numa migração do banco (o teste confere os dois).

export interface ModeloApple {
  slug: string;
  nome: string;
  linha: string;
  ordem: number;
  capacidades: number[];
  cores: string[];
}

const C = { gb64: 64, gb128: 128, gb256: 256, gb512: 512, tb1: 1024, tb2: 2048 } as const;
const { gb64, gb128, gb256, gb512, tb1, tb2 } = C;

export const MODELOS_APPLE: ModeloApple[] = [
  { slug: "iphone-8", nome: "iPhone 8", linha: "iPhone 8", ordem: 80, capacidades: [gb64, gb128, gb256], cores: ["Cinza-espacial", "Prateado", "Dourado", "(PRODUCT)RED"] },
  { slug: "iphone-8-plus", nome: "iPhone 8 Plus", linha: "iPhone 8", ordem: 81, capacidades: [gb64, gb128, gb256], cores: ["Cinza-espacial", "Prateado", "Dourado", "(PRODUCT)RED"] },
  { slug: "iphone-x", nome: "iPhone X", linha: "iPhone X", ordem: 100, capacidades: [gb64, gb256], cores: ["Cinza-espacial", "Prateado"] },
  { slug: "iphone-xr", nome: "iPhone XR", linha: "iPhone X", ordem: 101, capacidades: [gb64, gb128, gb256], cores: ["Preto", "Branco", "Azul", "Amarelo", "Coral", "(PRODUCT)RED"] },
  { slug: "iphone-xs", nome: "iPhone XS", linha: "iPhone X", ordem: 102, capacidades: [gb64, gb256, gb512], cores: ["Cinza-espacial", "Prateado", "Dourado"] },
  { slug: "iphone-xs-max", nome: "iPhone XS Max", linha: "iPhone X", ordem: 103, capacidades: [gb64, gb256, gb512], cores: ["Cinza-espacial", "Prateado", "Dourado"] },
  { slug: "iphone-11", nome: "iPhone 11", linha: "iPhone 11", ordem: 110, capacidades: [gb64, gb128, gb256], cores: ["Preto", "Branco", "Verde", "Amarelo", "Roxo", "(PRODUCT)RED"] },
  { slug: "iphone-11-pro", nome: "iPhone 11 Pro", linha: "iPhone 11", ordem: 111, capacidades: [gb64, gb256, gb512], cores: ["Cinza-espacial", "Prateado", "Dourado", "Verde-meia-noite"] },
  { slug: "iphone-11-pro-max", nome: "iPhone 11 Pro Max", linha: "iPhone 11", ordem: 112, capacidades: [gb64, gb256, gb512], cores: ["Cinza-espacial", "Prateado", "Dourado", "Verde-meia-noite"] },
  { slug: "iphone-se-2", nome: "iPhone SE (2ª geração)", linha: "iPhone SE", ordem: 115, capacidades: [gb64, gb128, gb256], cores: ["Preto", "Branco", "(PRODUCT)RED"] },
  { slug: "iphone-12-mini", nome: "iPhone 12 mini", linha: "iPhone 12", ordem: 120, capacidades: [gb64, gb128, gb256], cores: ["Preto", "Branco", "Azul", "Verde", "Roxo", "(PRODUCT)RED"] },
  { slug: "iphone-12", nome: "iPhone 12", linha: "iPhone 12", ordem: 121, capacidades: [gb64, gb128, gb256], cores: ["Preto", "Branco", "Azul", "Verde", "Roxo", "(PRODUCT)RED"] },
  { slug: "iphone-12-pro", nome: "iPhone 12 Pro", linha: "iPhone 12", ordem: 122, capacidades: [gb128, gb256, gb512], cores: ["Grafite", "Prateado", "Dourado", "Azul-pacífico"] },
  { slug: "iphone-12-pro-max", nome: "iPhone 12 Pro Max", linha: "iPhone 12", ordem: 123, capacidades: [gb128, gb256, gb512], cores: ["Grafite", "Prateado", "Dourado", "Azul-pacífico"] },
  { slug: "iphone-se-3", nome: "iPhone SE (3ª geração)", linha: "iPhone SE", ordem: 125, capacidades: [gb64, gb128, gb256], cores: ["Meia-noite", "Estelar", "(PRODUCT)RED"] },
  { slug: "iphone-13-mini", nome: "iPhone 13 mini", linha: "iPhone 13", ordem: 130, capacidades: [gb128, gb256, gb512], cores: ["Meia-noite", "Estelar", "Azul", "Rosa", "Verde", "(PRODUCT)RED"] },
  { slug: "iphone-13", nome: "iPhone 13", linha: "iPhone 13", ordem: 131, capacidades: [gb128, gb256, gb512], cores: ["Meia-noite", "Estelar", "Azul", "Rosa", "Verde", "(PRODUCT)RED"] },
  { slug: "iphone-13-pro", nome: "iPhone 13 Pro", linha: "iPhone 13", ordem: 132, capacidades: [gb128, gb256, gb512, tb1], cores: ["Grafite", "Prateado", "Dourado", "Azul-sierra", "Verde-alpino"] },
  { slug: "iphone-13-pro-max", nome: "iPhone 13 Pro Max", linha: "iPhone 13", ordem: 133, capacidades: [gb128, gb256, gb512, tb1], cores: ["Grafite", "Prateado", "Dourado", "Azul-sierra", "Verde-alpino"] },
  { slug: "iphone-14", nome: "iPhone 14", linha: "iPhone 14", ordem: 140, capacidades: [gb128, gb256, gb512], cores: ["Meia-noite", "Estelar", "Azul", "Roxo", "Amarelo", "(PRODUCT)RED"] },
  { slug: "iphone-14-plus", nome: "iPhone 14 Plus", linha: "iPhone 14", ordem: 141, capacidades: [gb128, gb256, gb512], cores: ["Meia-noite", "Estelar", "Azul", "Roxo", "Amarelo", "(PRODUCT)RED"] },
  { slug: "iphone-14-pro", nome: "iPhone 14 Pro", linha: "iPhone 14", ordem: 142, capacidades: [gb128, gb256, gb512, tb1], cores: ["Preto-espacial", "Prateado", "Dourado", "Roxo-profundo"] },
  { slug: "iphone-14-pro-max", nome: "iPhone 14 Pro Max", linha: "iPhone 14", ordem: 143, capacidades: [gb128, gb256, gb512, tb1], cores: ["Preto-espacial", "Prateado", "Dourado", "Roxo-profundo"] },
  { slug: "iphone-15", nome: "iPhone 15", linha: "iPhone 15", ordem: 150, capacidades: [gb128, gb256, gb512], cores: ["Preto", "Azul", "Verde", "Amarelo", "Rosa"] },
  { slug: "iphone-15-plus", nome: "iPhone 15 Plus", linha: "iPhone 15", ordem: 151, capacidades: [gb128, gb256, gb512], cores: ["Preto", "Azul", "Verde", "Amarelo", "Rosa"] },
  { slug: "iphone-15-pro", nome: "iPhone 15 Pro", linha: "iPhone 15", ordem: 152, capacidades: [gb128, gb256, gb512, tb1], cores: ["Titânio preto", "Titânio branco", "Titânio azul", "Titânio natural"] },
  { slug: "iphone-15-pro-max", nome: "iPhone 15 Pro Max", linha: "iPhone 15", ordem: 153, capacidades: [gb256, gb512, tb1], cores: ["Titânio preto", "Titânio branco", "Titânio azul", "Titânio natural"] },
  { slug: "iphone-16e", nome: "iPhone 16e", linha: "iPhone 16", ordem: 159, capacidades: [gb128, gb256, gb512], cores: ["Preto", "Branco"] },
  { slug: "iphone-16", nome: "iPhone 16", linha: "iPhone 16", ordem: 160, capacidades: [gb128, gb256, gb512], cores: ["Preto", "Branco", "Rosa", "Verde-acinzentado", "Ultramarino"] },
  { slug: "iphone-16-plus", nome: "iPhone 16 Plus", linha: "iPhone 16", ordem: 161, capacidades: [gb128, gb256, gb512], cores: ["Preto", "Branco", "Rosa", "Verde-acinzentado", "Ultramarino"] },
  { slug: "iphone-16-pro", nome: "iPhone 16 Pro", linha: "iPhone 16", ordem: 162, capacidades: [gb128, gb256, gb512, tb1], cores: ["Titânio preto", "Titânio branco", "Titânio natural", "Titânio deserto"] },
  { slug: "iphone-16-pro-max", nome: "iPhone 16 Pro Max", linha: "iPhone 16", ordem: 163, capacidades: [gb256, gb512, tb1], cores: ["Titânio preto", "Titânio branco", "Titânio natural", "Titânio deserto"] },
  { slug: "iphone-17e", nome: "iPhone 17e", linha: "iPhone 17", ordem: 169, capacidades: [gb256, gb512], cores: ["Preto", "Branco", "Rosa-pálido"] },
  { slug: "iphone-17", nome: "iPhone 17", linha: "iPhone 17", ordem: 170, capacidades: [gb256, gb512], cores: ["Preto", "Branco", "Azul-névoa", "Sálvia", "Lavanda"] },
  { slug: "iphone-air", nome: "iPhone Air", linha: "iPhone Air", ordem: 171, capacidades: [gb256, gb512, tb1], cores: ["Preto-espacial", "Branco-nuvem", "Dourado-claro", "Azul-céu"] },
  { slug: "iphone-17-pro", nome: "iPhone 17 Pro", linha: "iPhone 17", ordem: 172, capacidades: [gb256, gb512, tb1], cores: ["Prateado", "Laranja-cósmico", "Azul-intenso"] },
  { slug: "iphone-17-pro-max", nome: "iPhone 17 Pro Max", linha: "iPhone 17", ordem: 173, capacidades: [gb256, gb512, tb1, tb2], cores: ["Prateado", "Laranja-cósmico", "Azul-intenso"] },
  { slug: "iphone-18-pro", nome: "iPhone 18 Pro", linha: "iPhone 18", ordem: 182, capacidades: [gb256, gb512, tb1, tb2], cores: ["Preto", "Prateado", "Glacial", "Bordô"] },
  { slug: "iphone-18-pro-max", nome: "iPhone 18 Pro Max", linha: "iPhone 18", ordem: 183, capacidades: [gb256, gb512, tb1, tb2], cores: ["Preto", "Prateado", "Glacial", "Bordô"] },
  { slug: "iphone-duo", nome: "iPhone Duo", linha: "iPhone Duo", ordem: 185, capacidades: [gb256, gb512, tb1, tb2], cores: ["Céu noturno", "Branco-estrela"] },
];

export const CAPACIDADES_TODAS = [gb64, gb128, gb256, gb512, tb1, tb2] as const;

const porSlug = new Map(MODELOS_APPLE.map((m) => [m.slug, m]));

export function modeloApple(slug: string | null | undefined): ModeloApple | null {
  return (slug && porSlug.get(slug)) || null;
}

/** Linhas (gerações) com os modelos de cada uma, na ordem de lançamento. */
export function linhasApple(): { slug: string; nome: string; ordem: number; modelos: ModeloApple[] }[] {
  const mapa = new Map<string, { slug: string; nome: string; ordem: number; modelos: ModeloApple[] }>();
  for (const m of MODELOS_APPLE) {
    const slug = slugTexto(m.linha);
    if (!mapa.has(slug)) mapa.set(slug, { slug, nome: m.linha, ordem: m.ordem, modelos: [] });
    const l = mapa.get(slug)!;
    l.ordem = Math.min(l.ordem, m.ordem);
    l.modelos.push(m);
  }
  return [...mapa.values()].sort((a, b) => a.ordem - b.ordem);
}

// ---------------------------------------------------------------- Tipos (atravessam as gerações)

export type TipoModelo = "pro-max" | "pro" | "plus" | "padrao" | "mini" | "entrada" | "air" | "dobravel";

export const TIPOS: { valor: TipoModelo; rotulo: string }[] = [
  { valor: "pro-max", rotulo: "Pro Max" },
  { valor: "pro", rotulo: "Pro" },
  { valor: "plus", rotulo: "Plus e XS Max" },
  { valor: "padrao", rotulo: "Padrão" },
  { valor: "mini", rotulo: "mini" },
  { valor: "entrada", rotulo: "SE e linha e" },
  { valor: "air", rotulo: "Air" },
  { valor: "dobravel", rotulo: "Dobrável" },
];

export function tipoDoModelo(slug: string): TipoModelo {
  if (slug === "iphone-duo") return "dobravel";
  if (slug === "iphone-air") return "air";
  if (slug.startsWith("iphone-se") || /^iphone-\d+e$/.test(slug)) return "entrada";
  if (slug.endsWith("-pro-max")) return "pro-max";
  if (slug.endsWith("-pro")) return "pro";
  if (slug.endsWith("-plus") || slug === "iphone-xs-max") return "plus";
  if (slug.endsWith("-mini")) return "mini";
  return "padrao";
}

// ---------------------------------------------------------------- Cores agrupadas por família

export interface FamiliaCor {
  slug: string;
  nome: string;
  amostra: string; // cor da bolinha
}

export const FAMILIAS_COR: FamiliaCor[] = [
  { slug: "preto", nome: "Preto e grafite", amostra: "#26262a" },
  { slug: "branco", nome: "Branco e estelar", amostra: "#f6f4ee" },
  { slug: "prata", nome: "Prata e glacial", amostra: "#d6d8dc" },
  { slug: "natural", nome: "Titânio natural e deserto", amostra: "#c4b39c" },
  { slug: "dourado", nome: "Dourado", amostra: "#e5cfa4" },
  { slug: "azul", nome: "Azul", amostra: "#4f6d8f" },
  { slug: "verde", nome: "Verde e sálvia", amostra: "#8fa58c" },
  { slug: "roxo", nome: "Roxo e lavanda", amostra: "#b4a2d0" },
  { slug: "rosa", nome: "Rosa e coral", amostra: "#efc3c9" },
  { slug: "vermelho", nome: "Vermelho e bordô", amostra: "#a3262f" },
  { slug: "amarelo", nome: "Amarelo", amostra: "#f0d76f" },
  { slug: "laranja", nome: "Laranja", amostra: "#de7a35" },
  { slug: "outra", nome: "Outras cores", amostra: "conic-gradient(#de7a35,#f0d76f,#8fa58c,#4f6d8f,#b4a2d0,#de7a35)" },
];

function slugTexto(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** "Meia-noite" → "preto"; "Verde-meia-noite" → "verde"; "Céu noturno" → "azul". */
export function familiaDaCor(nome: string): string {
  const c = slugTexto(nome);
  const tem = (...partes: string[]) => partes.some((p) => c.includes(p));
  if (tem("verde", "salvia")) return "verde";
  if (tem("azul", "ceu", "pacifico", "sierra", "nevoa", "ultramarino")) return "azul";
  if (tem("roxo", "lavanda", "lilas")) return "roxo";
  if (tem("rosa", "coral")) return "rosa";
  if (tem("vermelho", "red", "bordo")) return "vermelho";
  if (tem("amarelo")) return "amarelo";
  if (tem("laranja")) return "laranja";
  if (tem("natural", "deserto")) return "natural";
  if (tem("dourado")) return "dourado";
  if (tem("prata", "prateado", "glacial")) return "prata";
  if (tem("branco", "estelar", "estrela", "nuvem")) return "branco";
  if (tem("preto", "meia-noite", "grafite", "cinza")) return "preto";
  return "outra";
}

// ---------------------------------------------------------------- Faixas de preço (reais)

export const FAIXAS_PRECO: { slug: string; rotulo: string; de: number | null; ate: number | null }[] = [
  { slug: "ate-2000", rotulo: "Até R$ 2.000", de: null, ate: 2000 },
  { slug: "2000-3000", rotulo: "R$ 2.000 a 3.000", de: 2000, ate: 3000 },
  { slug: "3000-4000", rotulo: "R$ 3.000 a 4.000", de: 3000, ate: 4000 },
  { slug: "4000-5000", rotulo: "R$ 4.000 a 5.000", de: 4000, ate: 5000 },
  { slug: "5000-7000", rotulo: "R$ 5.000 a 7.000", de: 5000, ate: 7000 },
  { slug: "7000-10000", rotulo: "R$ 7.000 a 10.000", de: 7000, ate: 10000 },
  { slug: "10000-15000", rotulo: "R$ 10.000 a 15.000", de: 10000, ate: 15000 },
  { slug: "acima-15000", rotulo: "Acima de R$ 15.000", de: 15000, ate: null },
];
