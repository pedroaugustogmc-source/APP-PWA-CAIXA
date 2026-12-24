import { useState } from "react";
import { IconeCheck, IconeCompartilhar } from "../icones";

export function BotaoCompartilhar({ titulo, texto }: { titulo: string; texto: string }) {
  const [copiado, setCopiado] = useState(false);

  const compartilhar = async () => {
    const url = window.location.href.split("?")[0] ?? window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: titulo, text: texto, url });
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return; // a pessoa desistiu
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2200);
    } catch {
      window.prompt("Copie o link:", url);
    }
  };

  return (
    <button
      type="button"
      onClick={compartilhar}
      className="inline-flex h-10 items-center gap-2 rounded-full border border-linha bg-papel px-4 text-[14px] font-medium hover:border-linha-forte"
    >
      {copiado ? <IconeCheck className="size-[18px]" /> : <IconeCompartilhar className="size-[18px]" />}
      {copiado ? "Link copiado" : "Compartilhar"}
    </button>
  );
}
