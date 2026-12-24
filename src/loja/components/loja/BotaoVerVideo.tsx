import { duracaoCurta, EVENTO_VER_VIDEO } from "../../lib/video";
import { IconePlay } from "../icones";

/** Atalho para o vídeo, que fica depois das fotos na galeria. Só existe quando o aparelho tem vídeo. */
export function BotaoVerVideo({ duracao }: { duracao: number }) {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(EVENTO_VER_VIDEO))}
      className="inline-flex h-10 items-center gap-2 rounded-full border border-linha bg-papel px-4 text-[14px] font-medium hover:border-linha-forte"
    >
      <IconePlay className="size-[15px]" />
      Ver vídeo
      <span className="font-normal tabular-nums text-suave">{duracaoCurta(duracao)}</span>
    </button>
  );
}
