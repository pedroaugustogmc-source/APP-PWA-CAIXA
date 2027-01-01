import { useRef, useState } from "react";
import type { Foto } from "../../lib/tipos";
import { IconeSeta } from "../icones";
import { FotoAparelho } from "./FotoAparelho";

const MAXIMO = 4;

/**
 * Fotos do cartão do catálogo: no celular o cliente arrasta para o lado; no computador aparecem setas ao passar o mouse.
 * Tocar na foto abre o aparelho (o cartão inteiro é o link). Arrastar e as setas são só atalhos de toque e mouse:
 * quem usa teclado ou leitor de tela abre o cartão e vê todas as fotos na galeria da página do aparelho,
 * por isso o trilho fica escondido para eles (o nome do aparelho continua no cartão).
 */
export function FotosCartao({
  fotos,
  alt,
  prioridade,
  apagado,
}: {
  fotos: Foto[];
  alt: string;
  prioridade: boolean;
  apagado: boolean;
}) {
  const lista = fotos.slice(0, MAXIMO);
  const trilho = useRef<HTMLDivElement>(null);
  const [atual, setAtual] = useState(0);
  const estilo = `aspect-[4/5] w-full shrink-0 snap-center ${apagado ? "opacity-55 grayscale-[35%]" : ""}`;

  if (lista.length <= 1) {
    return (
      <FotoAparelho
        foto={lista[0] ?? null}
        alt={alt}
        prioridade={prioridade}
        className={`aspect-[4/5] transition duration-500 ease-out group-hover:scale-[1.015] ${apagado ? "opacity-55 grayscale-[35%]" : ""}`}
      />
    );
  }

  const irPara = (e: React.MouseEvent, passo: number) => {
    e.preventDefault();
    e.stopPropagation();
    const el = trilho.current;
    if (!el) return;
    const destino = Math.min(lista.length - 1, Math.max(0, atual + passo));
    el.scrollTo({ left: destino * el.clientWidth, behavior: "smooth" });
  };

  const seta = "absolute z-10 top-1/2 hidden size-8 -translate-y-1/2 place-items-center rounded-full bg-papel/95 text-grafite shadow-sm transition-opacity [@media(hover:hover)]:grid opacity-0 group-hover:opacity-100";

  return (
    <div className="relative" aria-hidden="true">
      <div
        ref={trilho}
        onScroll={(e) => {
          const el = e.currentTarget;
          setAtual(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
        }}
        className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {lista.map((f, i) => (
          <FotoAparelho key={f.id} foto={f} alt="" prioridade={prioridade && i === 0} className={estilo} />
        ))}
      </div>
      {atual > 0 && (
        <span onClick={(e) => irPara(e, -1)} className={`${seta} left-2.5`}>
          <IconeSeta className="size-4 rotate-180" />
        </span>
      )}
      {atual < lista.length - 1 && (
        <span onClick={(e) => irPara(e, 1)} className={`${seta} right-2.5`}>
          <IconeSeta className="size-4" />
        </span>
      )}
      <span className="pointer-events-none absolute inset-x-0 bottom-2.5 flex justify-center">
        <span className="flex gap-1 rounded-full bg-grafite/35 px-1.5 py-1 backdrop-blur-sm">
          {lista.map((f, i) => (
            <span key={f.id} className={`h-1.5 rounded-full transition-all ${i === atual ? "w-3.5 bg-papel" : "w-1.5 bg-papel/60"}`} />
          ))}
        </span>
      </span>
    </div>
  );
}
