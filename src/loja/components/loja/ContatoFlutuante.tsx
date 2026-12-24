import { useEffect, useState } from "react";
import { registrarEvento } from "../../lib/eventos-navegador";
import { IconeWhatsapp } from "../icones";

/**
 * Botão redondo do WhatsApp no canto da tela. Aparece depois que o cliente rola a página
 * (no topo o cabeçalho já tem o botão) e some perto do rodapé, que também tem o contato.
 */
export function ContatoFlutuante({ href }: { href: string }) {
  const [visivel, setVisivel] = useState(false);

  useEffect(() => {
    const ver = () => {
      const rodape = document.querySelector("footer");
      const pertoDoFim = rodape ? rodape.getBoundingClientRect().top < window.innerHeight - 40 : false;
      setVisivel(window.scrollY > 480 && !pertoDoFim);
    };
    ver();
    window.addEventListener("scroll", ver, { passive: true });
    window.addEventListener("resize", ver);
    return () => {
      window.removeEventListener("scroll", ver);
      window.removeEventListener("resize", ver);
    };
  }, []);

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => registrarEvento("whatsapp")}
      aria-label="Chamar no WhatsApp"
      tabIndex={visivel ? 0 : -1}
      aria-hidden={!visivel}
      className={`fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] right-5 z-30 grid size-14 place-items-center rounded-full bg-grafite text-creme shadow-[0_6px_24px_rgba(0,0,0,0.22)] transition-all duration-200 hover:bg-black ${
        visivel ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-3 opacity-0"
      }`}
    >
      <IconeWhatsapp className="size-6" />
    </a>
  );
}
