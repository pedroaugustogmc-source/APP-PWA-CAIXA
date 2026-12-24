import { useEffect, useRef } from "react";
import { IconeFechar } from "../icones";

/** Janela que sobe de baixo no celular e fica no centro no computador. */
export function Janela({ titulo, aoFechar, children, rodape }: { titulo: string; aoFechar: () => void; children: React.ReactNode; rodape?: React.ReactNode }) {
  const caixa = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const anterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    caixa.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && aoFechar();
    window.addEventListener("keydown", esc);
    return () => {
      document.body.style.overflow = anterior;
      window.removeEventListener("keydown", esc);
    };
  }, [aoFechar]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={titulo}>
      <button type="button" aria-label={`Fechar ${titulo.toLowerCase()}`} className="absolute inset-0 bg-grafite/40" onClick={aoFechar} />
      <div ref={caixa} tabIndex={-1} className="relative flex max-h-[90dvh] w-full max-w-xl flex-col rounded-t-3xl bg-creme outline-none sm:rounded-3xl">
        <div className="flex items-center justify-between px-5 pb-2 pt-4">
          <h2 className="text-[17px] font-medium">{titulo}</h2>
          <button type="button" onClick={aoFechar} className="grid size-10 place-items-center rounded-full hover:bg-vitrine" aria-label="Fechar">
            <IconeFechar />
          </button>
        </div>
        <div className="overflow-y-auto px-5 pb-4">{children}</div>
        {rodape}
      </div>
    </div>
  );
}
