// Preparo do vídeo no celular, antes de enviar (mesmo do painel antigo do site da PhoneItz).
//
// Regra combinada em 04/12/2026: o vídeo não pode perder qualidade.
// - Vídeo em H.264 até Full HD (1920 px no lado maior) e até 45 MB: vai do jeito que está.
//   Só troca a "embalagem" para MP4 com o índice no começo (toca logo, em qualquer celular).
//   Os quadros não são recomprimidos: zero perda.
// - Vídeo em HEVC (padrão do iPhone), em 4K ou grande demais: vira Full HD H.264 com taxa alta
//   (até 10 Mbps). HEVC não toca em parte dos Android e computadores; 4K passa do limite de
//   50 MB por arquivo do plano gratuito. Na tela de celular a diferença não aparece.
// - O som original é mantido (copiado, sem recomprimir, quando já é AAC).
// - A marca PhoneItz vai só na capa. Pôr no vídeo obrigaria a recomprimir tudo.

import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  CanvasSink,
  Conversion,
  Input,
  Mp4OutputFormat,
  Output,
  Quality,
  canEncodeVideo,
} from "mediabunny";

export const LIMITES_VIDEO = {
  /** Segundos. */
  duracaoMaxima: 60,
  /** Bytes do arquivo final. O bucket aceita 45 MB; fica uma folga. */
  bytesMaximo: 44 * 1024 * 1024,
  /** Lado maior em pixels (Full HD). */
  ladoMaximo: 1920,
  /** Taxa máxima ao converter (bits por segundo). Full HD a 10 Mbps é qualidade alta. */
  taxaMaxima: 10_000_000,
} as const;

export interface VideoPreparado {
  video: Blob;
  /** Quadro do começo do vídeo, em PNG, para virar a capa (com a marca, pelo mesmo preparo das fotos). */
  quadroCapa: File;
  largura: number;
  altura: number;
  duracao: number;
  /** true quando os quadros foram mantidos exatamente como gravados. */
  semRecompressao: boolean;
  semSom: boolean;
}

export class ErroVideo extends Error {}

function par(n: number) {
  const r = Math.round(n);
  return r % 2 === 0 ? r : r - 1;
}

function pareceVideo(arquivo: File) {
  return arquivo.type.startsWith("video/") || /\.(mov|mp4|m4v)$/i.test(arquivo.name);
}

async function canvasParaPng(tela: HTMLCanvasElement | OffscreenCanvas): Promise<Blob> {
  if ("convertToBlob" in tela) return tela.convertToBlob({ type: "image/png" });
  return new Promise((ok, falha) =>
    tela.toBlob((b) => (b ? ok(b) : falha(new ErroVideo("Não consegui tirar a capa do vídeo."))), "image/png"),
  );
}

/**
 * Prepara o vídeo para envio. `aoProgredir` recebe de 0 a 1.
 * Lança ErroVideo com mensagem pronta para mostrar ao Pedro.
 */
export async function prepararVideo(
  arquivo: File,
  aoProgredir: (fracao: number) => void,
  sinal?: AbortSignal,
): Promise<VideoPreparado> {
  if (!pareceVideo(arquivo)) throw new ErroVideo("Esse arquivo não é um vídeo.");

  const entrada = new Input({ source: new BlobSource(arquivo), formats: ALL_FORMATS });
  try {
    let faixa;
    try {
      faixa = await entrada.getPrimaryVideoTrack();
    } catch {
      throw new ErroVideo("Não consegui abrir esse vídeo. Tente outro arquivo.");
    }
    if (!faixa) throw new ErroVideo("Não encontrei imagem nesse arquivo.");

    const duracao = await entrada.computeDuration();
    if (!(duracao > 0)) throw new ErroVideo("Não consegui ler a duração do vídeo.");
    if (duracao > LIMITES_VIDEO.duracaoMaxima + 0.5) {
      throw new ErroVideo(
        `O vídeo tem ${Math.round(duracao)} segundos e o limite é ${LIMITES_VIDEO.duracaoMaxima}. ` +
          "Corte no app Fotos (Editar, depois arraste as pontas) e envie de novo.",
      );
    }

    const larguraOriginal = faixa.displayWidth;
    const alturaOriginal = faixa.displayHeight;
    const ladoMaior = Math.max(larguraOriginal, alturaOriginal);
    const faixaSom = await entrada.getPrimaryAudioTrack();
    const somCopiavel = !faixaSom || faixaSom.codec === "aac";

    // Caminho sem perda: já está em H.264, até Full HD, e cabe no limite.
    const semRecompressao =
      faixa.codec === "avc" && ladoMaior <= LIMITES_VIDEO.ladoMaximo && arquivo.size <= LIMITES_VIDEO.bytesMaximo * 0.97 && somCopiavel;

    let largura = larguraOriginal;
    let altura = alturaOriginal;
    let taxa = 0;
    if (!semRecompressao) {
      const escala = Math.min(1, LIMITES_VIDEO.ladoMaximo / ladoMaior);
      largura = par(larguraOriginal * escala);
      altura = par(alturaOriginal * escala);
      // Taxa alta, mas que garante caber no limite mesmo num vídeo de 60 segundos.
      const orcamento = (LIMITES_VIDEO.bytesMaximo * 8 * 0.92) / duracao - 192_000;
      taxa = Math.floor(Math.min(LIMITES_VIDEO.taxaMaxima, orcamento));
      const consegue = await canEncodeVideo("avc", { width: largura, height: altura, bitrate: taxa }).catch(() => false);
      if (!consegue) {
        throw new ErroVideo(
          "Este navegador não consegue preparar esse vídeo. Atualize o iPhone ou, no iPhone, vá em Ajustes > Câmera > Formatos, " +
            "escolha \"Mais Compatível\" e grave em 1080p.",
        );
      }
    }

    const saida = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target: new BufferTarget() });
    const conversao = await Conversion.init({
      input: entrada,
      output: saida,
      showWarnings: false,
      video: semRecompressao
        ? {}
        : {
            codec: "avc",
            ...(largura >= altura ? { width: largura } : { height: altura }),
            quality: new Quality({ bitrate: taxa, bitrateMode: "variable" }),
            keyFrameInterval: 2,
            forceTranscode: true,
          },
      audio: somCopiavel ? {} : { codec: "aac", quality: new Quality({ bitrate: 160_000 }) },
    });

    const descartadas = conversao.discardedTracks;
    if (descartadas.some((d) => d.track.type === "video") || !conversao.isValid) {
      throw new ErroVideo(
        "Não consegui converter esse vídeo neste aparelho. No iPhone, vá em Ajustes > Câmera > Formatos, escolha \"Mais Compatível\", grave em 1080p e tente de novo.",
      );
    }
    const semSom = !faixaSom || descartadas.some((d) => d.track.type === "audio");

    conversao.onProgress = (p) => aoProgredir(Math.max(0, Math.min(1, p)));
    const cancelar = () => void conversao.cancel();
    sinal?.addEventListener("abort", cancelar, { once: true });
    try {
      await conversao.execute();
    } catch (e) {
      if (sinal?.aborted) throw new ErroVideo("Envio cancelado.");
      throw new ErroVideo(`Não consegui preparar o vídeo (${(e as Error).message || "erro desconhecido"}).`);
    } finally {
      sinal?.removeEventListener("abort", cancelar);
    }

    const buffer = (saida.target as BufferTarget).buffer;
    if (!buffer) throw new ErroVideo("O vídeo saiu vazio. Tente de novo.");
    const video = new Blob([buffer], { type: "video/mp4" });
    if (video.size > LIMITES_VIDEO.bytesMaximo) {
      throw new ErroVideo("Mesmo preparado, o vídeo ficou grande demais. Corte um pedaço no app Fotos e envie de novo.");
    }

    // Capa: um quadro do comecinho (meio segundo, ou o meio de um vídeo muito curto).
    const pia = new CanvasSink(faixa, { poolSize: 0 });
    const quadro = await pia.getCanvas(Math.min(0.5, duracao / 2)).catch(() => null);
    if (!quadro) throw new ErroVideo("Não consegui tirar a capa do vídeo.");
    const png = await canvasParaPng(quadro.canvas);

    return {
      video,
      quadroCapa: new File([png], "capa-video.png", { type: "image/png" }),
      largura: semRecompressao ? larguraOriginal : largura,
      altura: semRecompressao ? alturaOriginal : altura,
      duracao,
      semRecompressao,
      semSom,
    };
  } finally {
    entrada.dispose();
  }
}

/** Envia com barra de progresso (o envio padrão não informa o andamento). */
export function enviarComProgresso(
  url: string,
  arquivo: Blob,
  cabecalhos: Record<string, string>,
  aoProgredir: (fracao: number) => void,
  sinal?: AbortSignal,
): Promise<void> {
  return new Promise((ok, falha) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    for (const [k, v] of Object.entries(cabecalhos)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => e.lengthComputable && aoProgredir(e.loaded / e.total);
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return ok();
      let motivo = `código ${xhr.status}`;
      try {
        motivo = JSON.parse(xhr.responseText).message ?? motivo;
      } catch {
        // resposta sem JSON
      }
      falha(new ErroVideo(`O envio falhou (${motivo}).`));
    };
    xhr.onerror = () => falha(new ErroVideo("A internet caiu durante o envio. Tente de novo."));
    xhr.onabort = () => falha(new ErroVideo("Envio cancelado."));
    sinal?.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send(arquivo);
  });
}
