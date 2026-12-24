import type { Configuracoes } from "./tipos";
import { linkWhatsapp } from "./whatsapp";

/**
 * Para onde vai o botão de contato: WhatsApp com a mensagem pronta;
 * se o número ainda não foi preenchido no painel, o direct do Instagram.
 */
export function linkContato(config: Pick<Configuracoes, "whatsapp" | "instagram">, mensagem: string): string {
  if (config.whatsapp) return linkWhatsapp(config.whatsapp, mensagem);
  return `https://ig.me/m/${config.instagram || "phoneitz_"}`;
}

export function linkInstagram(config: Pick<Configuracoes, "instagram">): string {
  return `https://www.instagram.com/${config.instagram || "phoneitz_"}/`;
}
