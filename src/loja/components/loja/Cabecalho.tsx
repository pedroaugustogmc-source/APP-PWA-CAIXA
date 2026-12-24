import { linkContato, linkInstagram } from "../../lib/contato";
import type { Configuracoes } from "../../lib/tipos";
import { MENSAGEM_GERAL } from "../../lib/whatsapp";
import { IconeInstagram } from "../icones";
import { Marca } from "../Marca";
import { BotaoWhatsapp } from "./BotaoWhatsapp";

export function Cabecalho({ config }: { config: Configuracoes }) {
  return (
    <>
      {config.aviso_topo && (
        <div className="bg-grafite px-5 py-2 text-center text-[13px] leading-snug text-creme">{config.aviso_topo}</div>
      )}
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5 pt-[env(safe-area-inset-top)]">
        <Marca />
        <div className="flex items-center gap-1.5">
          <a
            href={linkInstagram(config)}
            target="_blank"
            rel="noopener noreferrer"
            className="grid size-10 place-items-center rounded-full text-grafite hover:bg-vitrine"
            aria-label="Instagram da PhoneItz"
          >
            <IconeInstagram />
          </a>
          {config.whatsapp && (
            <BotaoWhatsapp href={linkContato(config, MENSAGEM_GERAL)} variante="contorno">
              WhatsApp
            </BotaoWhatsapp>
          )}
        </div>
      </header>
    </>
  );
}
