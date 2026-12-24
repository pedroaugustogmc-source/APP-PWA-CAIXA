import { registrarEvento } from "../../lib/eventos-navegador";
import { IconeInstagram, IconeWhatsapp } from "../icones";

const estilos = {
  cheio:
    "bg-grafite text-creme hover:bg-black active:bg-black h-12 px-5 text-[15px] font-medium rounded-full",
  contorno:
    "border border-linha-forte text-grafite hover:border-grafite active:bg-vitrine h-9 px-3.5 text-[13.5px] font-medium rounded-full",
  link: "text-grafite underline underline-offset-4 decoration-linha-forte hover:decoration-grafite text-[15px] font-medium",
};

export function BotaoWhatsapp({
  href,
  aparelhoId,
  children,
  variante = "cheio",
  className = "",
  icone = true,
  canal = "whatsapp",
}: {
  href: string;
  aparelhoId?: string;
  children: React.ReactNode;
  variante?: keyof typeof estilos;
  className?: string;
  icone?: boolean;
  canal?: "whatsapp" | "instagram";
}) {
  const Icone = canal === "whatsapp" ? IconeWhatsapp : IconeInstagram;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => registrarEvento("whatsapp", aparelhoId)}
      className={`inline-flex items-center justify-center gap-2 transition-colors ${estilos[variante]} ${className}`}
    >
      {icone && <Icone className={variante === "cheio" ? "size-5" : "size-[18px]"} />}
      {children}
    </a>
  );
}
