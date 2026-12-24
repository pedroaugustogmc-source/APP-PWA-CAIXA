import type { Aparelho } from "./tipos";

export interface VideoAparelho {
  caminho: string;
  capa: string;
  miniatura: string;
  largura: number;
  altura: number;
  duracao: number;
}

/** O vídeo do aparelho, ou null quando ele não tem (aí o site não mostra nada de vídeo). */
export function videoDoAparelho(
  a: Pick<Aparelho, "video_caminho" | "video_capa" | "video_miniatura" | "video_largura" | "video_altura" | "video_duracao">,
): VideoAparelho | null {
  if (!a.video_caminho || !a.video_capa || !a.video_miniatura || !a.video_largura || !a.video_altura || !a.video_duracao) return null;
  return {
    caminho: a.video_caminho,
    capa: a.video_capa,
    miniatura: a.video_miniatura,
    largura: a.video_largura,
    altura: a.video_altura,
    duracao: Number(a.video_duracao),
  };
}

/** 32 → "0:32"; 75 → "1:15". */
export function duracaoCurta(segundos: number): string {
  const t = Math.max(0, Math.round(segundos));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}

/** Evento que o botão "Ver vídeo" dispara para a galeria ir até o vídeo. */
export const EVENTO_VER_VIDEO = "phoneitz:ver-video";
