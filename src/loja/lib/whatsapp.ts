import { nomeAparelho } from "./aparelho";
import { formatarReaisCurto } from "./dinheiro";
import type { Aparelho, Modelo } from "./tipos";

/**
 * Valida e normaliza um número digitado ("(99) 99123-4567", "99991234567", "+55 99 ...").
 * Devolve "5599991234567" ou null se não for um celular brasileiro válido.
 */
export function normalizarWhatsapp(texto: string): string | null {
  let digitos = texto.replace(/\D/g, "");
  if (digitos.length === 10 || digitos.length === 11) digitos = `55${digitos}`;
  if (!/^55[1-9][0-9]9?[0-9]{8}$/.test(digitos)) return null;
  return digitos;
}

/** "5599991234567" → "(99) 99123-4567" */
export function formatarWhatsapp(numero: string): string {
  const local = numero.replace(/^55/, "");
  const ddd = local.slice(0, 2);
  const resto = local.slice(2);
  return resto.length === 9
    ? `(${ddd}) ${resto.slice(0, 5)}-${resto.slice(5)}`
    : `(${ddd}) ${resto.slice(0, 4)}-${resto.slice(4)}`;
}

/** Link que abre o WhatsApp com a mensagem pronta. */
export function linkWhatsapp(numero: string, mensagem: string): string {
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensagem)}`;
}

/**
 * "Oi! Vi no site o iPhone 14 128 GB Preto, seminovo, bateria 89%, por R$ 2.390. Ainda está disponível?"
 * Condição e bateria ajudam a saber qual aparelho é quando há dois parecidos.
 * O código interno (A05) e o IMEI nunca vão para o cliente (decisão do Pedro em 04/12).
 */
export function mensagemAparelho(
  a: Pick<Aparelho, "capacidade_gb" | "cor" | "preco_centavos"> & Partial<Pick<Aparelho, "condicao" | "bateria_saude">>,
  modelo: Pick<Modelo, "nome">,
): string {
  const nome = nomeAparelho(a, modelo);
  const partes = [
    nome,
    a.condicao === "lacrado" ? "lacrado" : a.condicao === "seminovo" ? "seminovo" : null,
    a.condicao === "seminovo" && a.bateria_saude ? `bateria ${a.bateria_saude}%` : null,
  ].filter(Boolean);
  const preco = a.preco_centavos ? `, por ${formatarReaisCurto(a.preco_centavos)}` : "";
  return `Oi! Vi no site o ${partes.join(", ")}${preco}. Ainda está disponível?`;
}

export const MENSAGEM_TROCA = "Oi! Quero avaliar meu iPhone na troca.";

export function mensagemProcura(modelo?: string): string {
  return modelo
    ? `Oi! Estou procurando um ${modelo}. Me avisa quando chegar?`
    : "Oi! Estou procurando um iPhone. Me avisa quando chegar o modelo que eu quero?";
}

export const MENSAGEM_GERAL = "Oi! Vi o site da PhoneItz e quero saber dos iPhones disponíveis.";
