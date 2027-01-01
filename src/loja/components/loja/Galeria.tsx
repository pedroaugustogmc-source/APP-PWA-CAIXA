import { useCallback, useEffect, useRef, useState } from "react";
import { urlFoto, urlVideo } from "../../lib/supabase/config";
import type { Foto } from "../../lib/tipos";
import { duracaoCurta, EVENTO_VER_VIDEO, type VideoAparelho } from "../../lib/video";
import { IconeFechar, IconePlay } from "../icones";
import { FaixaVendido } from "./FaixaVendido";

/**
 * Fotos que passam com o dedo; ao tocar, abre a foto grande (dá para dar zoom com dois dedos).
 * Se o aparelho tiver vídeo, ele entra depois das fotos. Sem vídeo, nada muda.
 */
export function Galeria({ fotos, nome, video = null, vendido = false }: { fotos: Foto[]; nome: string; video?: VideoAparelho | null; vendido?: boolean }) {
  const trilho = useRef<HTMLDivElement>(null);
  const caixa = useRef<HTMLDivElement>(null);
  const faixa = useRef<HTMLDivElement>(null);
  const [atual, setAtual] = useState(0);
  const [aberta, setAberta] = useState<number | null>(null);
  const comVideo = video !== null && fotos.length > 0;
  const total = fotos.length + (comVideo ? 1 : 0);
  const indiceVideo = comVideo ? fotos.length : -1;

  useEffect(() => {
    const el = trilho.current;
    if (!el) return;
    const aoRolar = () => setAtual(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
    el.addEventListener("scroll", aoRolar, { passive: true });
    return () => el.removeEventListener("scroll", aoRolar);
  }, []);

  const irPara = useCallback((i: number) => {
    const el = trilho.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
  }, []);

  // A faixa de miniaturas acompanha a foto (ou o vídeo) que está aberta, sem mexer na rolagem da página.
  useEffect(() => {
    const el = faixa.current;
    const item = el?.children[atual] as HTMLElement | undefined;
    if (!el || !item) return;
    const inicio = item.offsetLeft - el.offsetLeft;
    const fim = inicio + item.offsetWidth;
    if (inicio < el.scrollLeft || fim > el.scrollLeft + el.clientWidth) {
      el.scrollTo({ left: Math.max(0, inicio - (el.clientWidth - item.offsetWidth) / 2), behavior: "smooth" });
    }
  }, [atual]);

  // Botão "Ver vídeo" da página: sobe até a galeria e vai para o vídeo.
  useEffect(() => {
    if (!comVideo) return;
    const ver = () => {
      caixa.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      irPara(indiceVideo);
    };
    window.addEventListener(EVENTO_VER_VIDEO, ver);
    return () => window.removeEventListener(EVENTO_VER_VIDEO, ver);
  }, [comVideo, indiceVideo, irPara]);

  if (fotos.length === 0) {
    return (
      <div className="relative flex aspect-[4/5] items-center justify-center overflow-hidden rounded-3xl bg-vitrine text-[14px] text-suave">
        Fotos em breve
        {vendido && <FaixaVendido />}
      </div>
    );
  }

  return (
    <div ref={caixa} className="scroll-mt-4">
      <div className="relative">
        <div
          ref={trilho}
          className="sem-barra flex snap-x snap-mandatory overflow-x-auto rounded-3xl bg-vitrine"
          aria-label={comVideo ? `Fotos e vídeo do ${nome}` : `Fotos do ${nome}`}
          role="region"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") irPara(Math.min(total - 1, atual + 1));
            if (e.key === "ArrowLeft") irPara(Math.max(0, atual - 1));
          }}
        >
          {fotos.map((f, i) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setAberta(i)}
              className="relative aspect-[4/5] w-full shrink-0 snap-center cursor-zoom-in overflow-hidden"
              aria-label={`Ampliar foto ${i + 1} de ${fotos.length}`}
            >
                            <img
                src={urlFoto(f.caminho_media)}
                srcSet={`${urlFoto(f.caminho_media)} 1200w, ${urlFoto(f.caminho_grande)} 2000w`}
                sizes="(min-width: 1024px) 560px, 100vw"
                width={f.largura}
                height={f.altura}
                alt={`${nome}, foto ${i + 1} de ${fotos.length}`}
                loading={i === 0 ? "eager" : "lazy"}
                fetchPriority={i === 0 ? "high" : "auto"}
                decoding="async"
                className={`h-full w-full object-cover ${vendido ? "opacity-70" : ""}`}
              />
              {vendido && <FaixaVendido />}
            </button>
          ))}
          {comVideo && <SlideVideo video={video} nome={nome} visivel={atual === indiceVideo} />}
        </div>
        {total > 1 && atual !== indiceVideo && (
          <span className="pointer-events-none absolute bottom-3 right-3 rounded-full bg-grafite px-2.5 py-1 text-[12px] font-medium text-creme">
            {atual + 1}/{total}
          </span>
        )}
      </div>

      {total > 1 && (
        <div ref={faixa} className="sem-barra -mx-1 mt-2 flex gap-2 overflow-x-auto px-1 py-1" aria-label="Miniaturas">
          {fotos.map((f, i) => (
            <button
              key={f.id}
              type="button"
              onClick={() => irPara(i)}
              aria-label={`Ver foto ${i + 1}`}
              aria-current={i === atual}
              className={`relative size-16 shrink-0 overflow-hidden rounded-xl bg-vitrine ring-offset-2 ring-offset-creme transition ${
                i === atual ? "ring-2 ring-grafite" : vendido ? "" : "opacity-80 hover:opacity-100"
              }`}
            >
                            <img src={urlFoto(f.caminho_miniatura)} alt="" loading="lazy" className={`h-full w-full object-cover ${vendido ? "opacity-70" : ""}`} />
              {vendido && <FaixaVendido />}
            </button>
          ))}
          {comVideo && (
            <button
              type="button"
              onClick={() => irPara(indiceVideo)}
              aria-label={`Ver vídeo, ${duracaoCurta(video.duracao)}`}
              aria-current={atual === indiceVideo}
              className={`relative size-16 shrink-0 overflow-hidden rounded-xl bg-vitrine ring-offset-2 ring-offset-creme transition ${
                atual === indiceVideo ? "ring-2 ring-grafite" : "opacity-80 hover:opacity-100"
              }`}
            >
                            <img src={urlFoto(video.miniatura)} alt="" loading="lazy" className="h-full w-full object-cover" />
              <span className="absolute inset-0 grid place-items-center bg-grafite/25">
                <span className="grid size-7 place-items-center rounded-full bg-papel/95 text-grafite">
                  <IconePlay className="ml-px size-3.5" />
                </span>
              </span>
            </button>
          )}
        </div>
      )}

      {aberta !== null && <Ampliada fotos={fotos} inicial={aberta} nome={nome} aoFechar={() => setAberta(null)} vendido={vendido} />}
    </div>
  );
}

/**
 * O vídeo só começa a baixar quando o cliente toca no play (economiza internet dele e do site).
 * Se o vídeo não tocar neste aparelho, aparece um aviso curto no lugar, sem quebrar a página.
 */
function SlideVideo({ video, nome, visivel }: { video: VideoAparelho; nome: string; visivel: boolean }) {
  const [tocando, setTocando] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const player = useRef<HTMLVideoElement>(null);

  // Ao passar para uma foto, o vídeo pausa.
  useEffect(() => {
    if (!visivel) player.current?.pause();
  }, [visivel]);

  return (
    <div className="relative aspect-[4/5] w-full shrink-0 snap-center bg-grafite">
      {falhou ? (
        <div className="flex h-full flex-col items-center justify-center gap-2 px-8 text-center text-creme">
          <p className="text-[15px] font-medium">Não deu para tocar o vídeo aqui.</p>
          <p className="text-[13.5px] text-creme/70">Tente de novo mais tarde ou peça o vídeo no WhatsApp.</p>
        </div>
      ) : tocando ? (
        <video
          ref={player}
          src={urlVideo(video.caminho)}
          poster={urlFoto(video.capa)}
          width={video.largura}
          height={video.altura}
          controls
          autoPlay
          playsInline
          preload="auto"
          onError={() => setFalhou(true)}
          aria-label={`Vídeo do ${nome}`}
          className="h-full w-full object-contain"
        />
      ) : (
        <button type="button" onClick={() => setTocando(true)} className="group relative block h-full w-full">
          <span className="sr-only">Assistir ao vídeo do {nome}. </span>
                    <img src={urlFoto(video.capa)} alt="" loading="lazy" decoding="async" className="h-full w-full object-contain" />
          <span className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent" />
          <span className="absolute left-1/2 top-1/2 grid size-[68px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-papel/95 text-grafite shadow-[0_8px_30px_rgba(0,0,0,0.25)] transition duration-300 group-hover:scale-105">
            <IconePlay className="ml-1 size-7" />
          </span>
          <span className="absolute bottom-3 left-3 rounded-full bg-grafite/80 px-2.5 py-1 text-[12px] font-medium tabular-nums text-creme">
            Vídeo · {duracaoCurta(video.duracao)}
          </span>
        </button>
      )}
    </div>
  );
}

function Ampliada({ fotos, inicial, nome, aoFechar, vendido }: { fotos: Foto[]; inicial: number; nome: string; aoFechar: () => void; vendido: boolean }) {
  const caixa = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const anterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const el = caixa.current;
    if (el) {
      el.scrollTo({ left: inicial * el.clientWidth });
      el.focus();
    }
    const esc = (e: KeyboardEvent) => e.key === "Escape" && aoFechar();
    window.addEventListener("keydown", esc);
    return () => {
      document.body.style.overflow = anterior;
      window.removeEventListener("keydown", esc);
    };
  }, [inicial, aoFechar]);

  return (
    <div className="fixed inset-0 z-50 bg-black" role="dialog" aria-modal="true" aria-label={`Fotos ampliadas do ${nome}`}>
      <div ref={caixa} tabIndex={-1} className="sem-barra flex h-full snap-x snap-mandatory overflow-x-auto outline-none">
        {fotos.map((f, i) => (
          <div key={f.id} className="flex h-full w-full shrink-0 snap-center items-center justify-center" style={{ touchAction: "pan-x pinch-zoom" }}>
            {/* a caixa tem o formato exato da foto, para a faixa ficar no mesmo lugar */}
            <div className="relative overflow-hidden" style={{ aspectRatio: `${f.largura} / ${f.altura}`, width: `min(100%, calc(100dvh * ${f.largura / f.altura}))` }}>
              <img
                src={urlFoto(f.caminho_grande)}
                alt={`${nome}, foto ${i + 1} de ${fotos.length}`}
                loading={Math.abs(i - inicial) <= 1 ? "eager" : "lazy"}
                decoding="async"
                className={`h-full w-full object-contain ${vendido ? "opacity-70" : ""}`}
              />
              {vendido && <FaixaVendido />}
            </div>
          </div>
        ))}
      </div>
      <button
        type="button"
        onClick={aoFechar}
        className="absolute right-3 top-[max(0.75rem,env(safe-area-inset-top))] grid size-11 place-items-center rounded-full bg-white/15 text-white backdrop-blur hover:bg-white/25"
        aria-label="Fechar fotos"
      >
        <IconeFechar />
      </button>
    </div>
  );
}
