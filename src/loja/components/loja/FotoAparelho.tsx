import { urlFoto } from "../../lib/supabase/config";
import type { Foto } from "../../lib/tipos";

/** Foto do aparelho sempre inteira no quadro (nunca corta o aparelho). */
export function FotoAparelho({
  foto,
  alt,
  tamanhos = "(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw",
  prioridade = false,
  className = "",
}: {
  foto: Foto | null;
  alt: string;
  tamanhos?: string;
  prioridade?: boolean;
  className?: string;
}) {
  if (!foto) {
    return (
      <div className={`flex items-center justify-center bg-vitrine text-suave ${className}`} aria-label="Foto em breve">
        <span className="text-[13px] tracking-wide">Foto em breve</span>
      </div>
    );
  }
  return (
    <div className={`bg-vitrine ${className}`}>
            <img
        src={urlFoto(foto.caminho_miniatura)}
        srcSet={`${urlFoto(foto.caminho_miniatura)} 640w, ${urlFoto(foto.caminho_media)} 1200w`}
        sizes={tamanhos}
        width={foto.largura}
        height={foto.altura}
        alt={alt}
        loading={prioridade ? "eager" : "lazy"}
        fetchPriority={prioridade ? "high" : "auto"}
        decoding="async"
        className="h-full w-full object-cover"
      />
    </div>
  );
}
