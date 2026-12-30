// Preparação das fotos no próprio celular, antes de enviar:
// abre HEIC, corrige a rotação, apaga os metadados (inclusive GPS), recorta no formato vertical 4:5 da vitrine, gera os três tamanhos
// e aplica a marca da PhoneItz nas versões média e grande. Sem filtro nenhum na foto.

import { FONTE_MARCA_WOFF2, SIMBOLO_PNG } from "./marcaArquivos";

/** Símbolo da PhoneItz, recortado do logo original sem redesenhar. Só entra nas fotos da loja PhoneItz. */
const MARCA_SIMBOLO = { src: SIMBOLO_PNG, largura: 423, altura: 702 };
const FONTE_MARCA = "\"PhoneItz Marca\", \"IBM Plex Sans\", system-ui, sans-serif";

let fonteCarregada: Promise<void> | null = null;
/** Registra a fonte da marca uma vez (embutida, não depende de internet). */
function carregarFonte(): Promise<void> {
  if (!fonteCarregada) {
    fonteCarregada = (async () => {
      const face = new FontFace("PhoneItz Marca", `url(${FONTE_MARCA_WOFF2}) format("woff2")`, { weight: "500" });
      await face.load();
      document.fonts.add(face);
    })().catch(() => undefined);
  }
  return fonteCarregada;
}

export const TAMANHOS = { miniatura: 640, media: 1200, grande: 2000 } as const;

const GRAFITE = "#2C2D2B";
const CREME = "#F9F7F2";

export interface FotoPreparada {
  miniatura: Blob;
  media: Blob;
  grande: Blob;
  extensao: "webp" | "jpg";
  tipo: "image/webp" | "image/jpeg";
  largura: number; // da versão grande
  altura: number;
}

function ehHeic(arquivo: File) {
  return /heic|heif/i.test(arquivo.type) || /\.(heic|heif)$/i.test(arquivo.name);
}

/** Abre a imagem já virada do jeito certo. Os metadados ficam para trás (o canvas não os copia). */
export async function abrir(arquivo: File): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(arquivo, { imageOrientation: "from-image" });
  } catch (e) {
    if (ehHeic(arquivo)) {
      throw new Error("Foto em HEIC não abre neste navegador. Mande pelo iPhone (ele converte sozinho) ou salve como JPG antes.");
    }
    throw e;
  }
}

import { aplicarLuz, medirNiveis, NIVEIS_NEUTROS, retanguloDoCorte, type AjusteFoto } from "./padronizarFoto";

/** Formato das fotos no site: vertical 4:5, o mesmo quadro da vitrine. A foto preenche o quadro inteiro. */
export const PROPORCAO_FOTO = 4 / 5;

/**
 * Reduz a foto para caber em `ladoMaior`. Com `proporcao`, recorta antes pelo centro para esse formato,
 * assim a foto cobre o quadro inteiro no site sem faixa vazia e sem a marca ser cortada.
 * O recorte é feito na leitura (nunca cria uma tela do tamanho original), o que funciona até com fotos de 48 MP no iPhone.
 */
function redimensionar(img: ImageBitmap | HTMLCanvasElement, ladoMaior: number, proporcao?: number, corte?: AjusteFoto["recorte"]): HTMLCanvasElement {
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;
  if (proporcao && corte) {
    // Corte escolhido no editor (arrastar e zoom), sempre 4:5 e dentro da foto.
    const r = retanguloDoCorte(img.width, img.height, proporcao, corte);
    sx = r.x;
    sy = r.y;
    sw = r.w;
    sh = r.h;
  } else if (proporcao) {
    const atual = sw / sh;
    if (atual > proporcao * 1.01) {
      const nova = Math.round(sh * proporcao);
      sx = Math.round((sw - nova) / 2);
      sw = nova;
    } else if (atual < proporcao * 0.99) {
      const nova = Math.round(sw / proporcao);
      sy = Math.round((sh - nova) / 2);
      sh = nova;
    }
  }
  const escala = Math.min(1, ladoMaior / Math.max(sw, sh));
  const largura = Math.round(sw * escala);
  const altura = Math.round(sh * escala);
  // Reduz em etapas de no máximo metade, para não serrilhar.
  let origem: ImageBitmap | HTMLCanvasElement = img;
  let recorte = [sx, sy, sw, sh] as const;
  let w = sw;
  let h = sh;
  while (w / 2 > largura) {
    w = Math.round(w / 2);
    h = Math.round(h / 2);
    const etapa = document.createElement("canvas");
    etapa.width = w;
    etapa.height = h;
    const c = etapa.getContext("2d")!;
    c.imageSmoothingQuality = "high";
    c.drawImage(origem, ...recorte, 0, 0, w, h);
    origem = etapa;
    recorte = [0, 0, w, h];
  }
  const tela = document.createElement("canvas");
  tela.width = largura;
  tela.height = altura;
  const ctx = tela.getContext("2d", { alpha: false })!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(origem, ...recorte, 0, 0, largura, altura);
  return tela;
}

let formatoSuportado: Promise<"webp" | "jpg"> | null = null;
/** O Safari do iPhone nem sempre grava WebP; se não gravar, usa JPEG. */
function descobrirFormato(): Promise<"webp" | "jpg"> {
  if (!formatoSuportado) {
    formatoSuportado = new Promise((resolver) => {
      const c = document.createElement("canvas");
      c.width = c.height = 2;
      c.toBlob((b) => resolver(b?.type === "image/webp" ? "webp" : "jpg"), "image/webp", 0.8);
    });
  }
  return formatoSuportado;
}

function gravar(tela: HTMLCanvasElement, formato: "webp" | "jpg"): Promise<Blob> {
  return new Promise((resolver, rejeitar) => {
    tela.toBlob(
      (b) => (b ? resolver(b) : rejeitar(new Error("Não foi possível gerar a foto."))),
      formato === "webp" ? "image/webp" : "image/jpeg",
      formato === "webp" ? 0.9 : 0.92,
    );
  });
}

// ---------------------------------------------------------------------------
// Marca nas fotos (padrão aprovado pelo Pedro em 30/11/2026)
// ---------------------------------------------------------------------------

function luminancia([r = 0, g = 0, b = 0]: number[]) {
  const c = [r, g, b].map((v) => {
    const x = v / 255;
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
}
function contraste(a: number[], b: number[]) {
  const [l1, l2] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (l1! + 0.05) / (l2! + 0.05);
}
const RGB_GRAFITE = [44, 45, 43];
const RGB_CREME = [249, 247, 242];

let simbolos: Promise<{ escuro: HTMLCanvasElement; claro: HTMLCanvasElement } | null> | null = null;
/** Carrega o símbolo do logo e prepara a versão clara (grafite vira creme; terracota fica igual). */
function carregarSimbolos() {
  if (!simbolos) {
    simbolos = (async () => {
      const img = new Image();
      img.src = MARCA_SIMBOLO.src;
      await img.decode();
      const escuro = document.createElement("canvas");
      escuro.width = img.naturalWidth;
      escuro.height = img.naturalHeight;
      escuro.getContext("2d")!.drawImage(img, 0, 0);
      const claro = document.createElement("canvas");
      claro.width = escuro.width;
      claro.height = escuro.height;
      const ctx = claro.getContext("2d")!;
      ctx.drawImage(escuro, 0, 0);
      const dados = ctx.getImageData(0, 0, claro.width, claro.height);
      const p = dados.data;
      for (let i = 0; i < p.length; i += 4) {
        if (p[i + 3] === 0) continue;
        const dist = Math.abs(p[i]! - 44) + Math.abs(p[i + 1]! - 45) + Math.abs(p[i + 2]! - 43);
        if (dist < 90) {
          p[i] = 249;
          p[i + 1] = 247;
          p[i + 2] = 242;
        }
      }
      ctx.putImageData(dados, 0, 0);
      return { escuro, claro };
    })().catch(() => null);
  }
  return simbolos;
}

export interface Marca {
  /** Nome que aparece na foto (o nome público da loja). */
  texto: string;
  /** Desenha o símbolo da PhoneItz antes do nome. Só para a loja PhoneItz. */
  simbolo: boolean;
}

async function aplicarMarca(tela: HTMLCanvasElement, marca: Marca) {
  const fonte = FONTE_MARCA;
  const nome = marca.texto.trim().slice(0, 40);
  const ctx = tela.getContext("2d")!;
  const W = tela.width;
  const capP = Math.max(14, Math.round(W * 0.026)); // altura das maiúsculas do nome
  const tamanhoFonte = Math.round(capP / 0.698); // IBM Plex Sans: maiúscula ≈ 0,698 do tamanho
  const margem = Math.round(W * 0.045);
  const simb = marca.simbolo ? await carregarSimbolos() : null;
  const alturaSimbolo = simb ? Math.round(capP * 1.9) : 0;
  const larguraSimbolo = simb ? Math.round((alturaSimbolo * simb.escuro.width) / simb.escuro.height) : 0;
  const espaco = simb ? Math.round(capP * 0.6) : 0;

  const fonteCss = `500 ${tamanhoFonte}px ${fonte}`;
  await carregarFonte();
  try {
    await document.fonts.load(fonteCss, nome);
  } catch {
    // segue com a fonte que estiver disponível
  }
  ctx.font = fonteCss;
  const larguraNome = Math.ceil(ctx.measureText(nome).width);
  const alturaBloco = Math.max(alturaSimbolo, capP);
  const larguraBloco = larguraSimbolo + espaco + larguraNome;
  const x0 = margem;
  const y0 = margem;

  // Mede o fundo onde a marca vai ficar para escolher a versão com mais contraste.
  const amostra = ctx.getImageData(x0, y0, Math.max(1, larguraBloco), Math.max(1, alturaBloco)).data;
  let r = 0,
    g = 0,
    b = 0,
    n = 0,
    soma = 0,
    soma2 = 0;
  for (let i = 0; i < amostra.length; i += 16) {
    const [vr, vg, vb] = [amostra[i]!, amostra[i + 1]!, amostra[i + 2]!];
    r += vr;
    g += vg;
    b += vb;
    const l = 0.299 * vr + 0.587 * vg + 0.114 * vb;
    soma += l;
    soma2 += l * l;
    n++;
  }
  const media = [r / n, g / n, b / n];
  const desvio = Math.sqrt(Math.max(0, soma2 / n - (soma / n) ** 2));
  const cEscuro = contraste(RGB_GRAFITE, media);
  const cClaro = contraste(RGB_CREME, media);
  const usarClaro = cClaro > cEscuro;
  const precisaPlaca = Math.max(cEscuro, cClaro) < 4.5 || desvio > 45;

  if (precisaPlaca) {
    const folga = Math.round(capP * 0.55);
    ctx.fillStyle = CREME;
    const raio = Math.round(capP * 0.35);
    ctx.beginPath();
    ctx.roundRect(x0 - folga, y0 - folga, larguraBloco + folga * 2, alturaBloco + folga * 2, raio);
    ctx.fill();
  }
  const claro = usarClaro && !precisaPlaca;
  const meio = y0 + alturaBloco / 2;
  if (simb) {
    ctx.drawImage(claro ? simb.claro : simb.escuro, x0, meio - alturaSimbolo / 2, larguraSimbolo, alturaSimbolo);
  }
  ctx.fillStyle = claro ? CREME : GRAFITE;
  ctx.textBaseline = "alphabetic";
  ctx.fillText(nome, x0 + larguraSimbolo + espaco, meio + capP / 2);
}

/** Prepara uma foto. Com `marca`, aplica a marca da loja nas versões média e grande. */
export async function prepararFoto(arquivo: File, marca: Marca | null, ajuste?: AjusteFoto): Promise<FotoPreparada> {
  if (arquivo.size > 40 * 1024 * 1024) throw new Error("Foto grande demais (mais de 40 MB).");
  const img = await abrir(arquivo);
  try {
    const formato = await descobrirFormato();
    const grande = redimensionar(img, TAMANHOS.grande, PROPORCAO_FOTO, ajuste?.recorte);
    // Fotos padronizadas (25/12/2026): luz automática e brilho fino antes da marca, para a marca ficar na cor certa.
    if (ajuste && (ajuste.luz || ajuste.brilho)) aplicarLuz(grande, ajuste.luz ? medirNiveis(grande) : NIVEIS_NEUTROS, ajuste.brilho ?? 0);
    const media = redimensionar(grande, TAMANHOS.media);
    const miniatura = redimensionar(media, TAMANHOS.miniatura);
    if (marca) {
      await aplicarMarca(grande, marca);
      await aplicarMarca(media, marca);
    }
    const [bGrande, bMedia, bMini] = await Promise.all([gravar(grande, formato), gravar(media, formato), gravar(miniatura, formato)]);
    return {
      grande: bGrande,
      media: bMedia,
      miniatura: bMini,
      extensao: formato,
      tipo: formato === "webp" ? "image/webp" : "image/jpeg",
      largura: grande.width,
      altura: grande.height,
    };
  } finally {
    img.close();
  }
}

// ---------------------------------------------------------------------------
// Conferência de compra (pedido do Pedro, 24/12/2026): foto de prova e print para leitura.
// ---------------------------------------------------------------------------

/**
 * Foto de prova: inteira (sem recorte), até 2000 px, sem marca e sem os metadados
 * (o canvas não copia a localização do GPS nem nada do arquivo original).
 */
export async function prepararFotoProva(arquivo: File): Promise<{ blob: Blob; tipo: "image/webp" | "image/jpeg"; extensao: "webp" | "jpg" }> {
  if (arquivo.size > 40 * 1024 * 1024) throw new Error("Foto grande demais (mais de 40 MB).");
  const img = await abrir(arquivo);
  try {
    const formato = await descobrirFormato();
    const tela = redimensionar(img, 2000);
    const blob = await gravar(tela, formato);
    return { blob, tipo: formato === "webp" ? "image/webp" : "image/jpeg", extensao: formato };
  } finally {
    img.close();
  }
}

/**
 * Print pronto para a leitura de texto: tamanho bom para ler (nem miúdo nem enorme), em tons de cinza,
 * só preto e branco (com as cores invertidas quando o print está no modo escuro).
 */
export async function prepararPrintParaLeitura(arquivo: File): Promise<HTMLCanvasElement> {
  if (arquivo.size > 40 * 1024 * 1024) throw new Error("Imagem grande demais (mais de 40 MB).");
  const img = await abrir(arquivo);
  try {
    const maior = Math.max(img.width, img.height);
    const alvo = maior < 1200 ? Math.min(2400, maior * 2) : Math.min(2400, maior);
    const tela = document.createElement("canvas");
    const escala = alvo / maior;
    tela.width = Math.round(img.width * escala);
    tela.height = Math.round(img.height * escala);
    const ctx = tela.getContext("2d", { alpha: false, willReadFrequently: true })!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, tela.width, tela.height);
    const dados = ctx.getImageData(0, 0, tela.width, tela.height);
    const p = dados.data;
    let soma = 0;
    for (let i = 0; i < p.length; i += 4) {
      const y = 0.299 * p[i]! + 0.587 * p[i + 1]! + 0.114 * p[i + 2]!;
      p[i] = p[i + 1] = p[i + 2] = y;
      soma += y;
    }
    const escuro = soma / (p.length / 4) < 110;
    // Separa texto e fundo com um corte fixo: o iPhone escreve o valor em cinza-claro sobre fundo claro,
    // e o leitor pulava esse texto (ex.: "88%" da Saúde da Bateria). No modo escuro, inverte antes.
    for (let i = 0; i < p.length; i += 4) {
      const y = escuro ? 255 - p[i]! : p[i]!;
      p[i] = p[i + 1] = p[i + 2] = y < 200 ? 0 : 255;
    }
    ctx.putImageData(dados, 0, 0);
    return tela;
  } finally {
    img.close();
  }
}
