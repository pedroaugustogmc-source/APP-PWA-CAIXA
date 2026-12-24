import { rotuloCapacidade } from "./aparelho";
import { linhasApple, modeloApple } from "./catalogo-apple";

/** Pedido de "me avise quando chegar", como vem do banco. */
export interface Aviso {
  id: string;
  modelo_slug: string | null;
  linha: string | null; // nome da geração (ex.: "iPhone 14") quando o cliente aceita qualquer versão
  capacidade_gb: number | null;
  nome: string;
  whatsapp: string;
  observacao: string | null;
  criado_em: string;
  avisado_em: string | null;
}

export const DIAS_GUARDANDO_AVISO = 90;

/** "iPhone 14 Pro · 256 GB" ou "iPhone 14 (qualquer versão)". */
export function rotuloAviso(a: Pick<Aviso, "modelo_slug" | "linha" | "capacidade_gb">): string {
  const modelo = a.modelo_slug ? (modeloApple(a.modelo_slug)?.nome ?? a.modelo_slug) : `${a.linha ?? "iPhone"} (qualquer versão)`;
  return a.capacidade_gb ? `${modelo} · ${rotuloCapacidade(a.capacidade_gb)}` : modelo;
}

const DATA_HORA = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Fortaleza",
});

/** "05/12/2026 às 14:20" (horário de Imperatriz). */
export function dataHoraAviso(iso: string): string {
  const partes = Object.fromEntries(DATA_HORA.formatToParts(new Date(iso)).map((p) => [p.type, p.value]));
  return `${partes.day}/${partes.month}/${partes.year} às ${partes.hour}:${partes.minute}`;
}

/** Tudo o que o cliente escolheu no pedido, em linhas "rótulo: valor", para o painel. */
export function detalhesAviso(a: Aviso): { rotulo: string; valor: string }[] {
  const modelo = a.modelo_slug ? modeloApple(a.modelo_slug) : undefined;
  const geracao = modelo?.linha ?? a.linha ?? "iPhone";
  const linhas = [
    { rotulo: "iPhone", valor: geracao },
    { rotulo: "Versão", valor: modelo ? modelo.nome : a.modelo_slug ? a.modelo_slug : "Qualquer uma" },
    { rotulo: "Capacidade", valor: a.capacidade_gb ? rotuloCapacidade(a.capacidade_gb) : "Qualquer" },
    { rotulo: "Pedido em", valor: dataHoraAviso(a.criado_em) },
  ];
  if (a.observacao?.trim()) linhas.push({ rotulo: "Observação", valor: a.observacao.trim() });
  return linhas;
}

/** Nome curto para a mensagem ("um iPhone 14 Pro de 256 GB"). */
function oQuePediu(a: Pick<Aviso, "modelo_slug" | "linha" | "capacidade_gb">): string {
  const modelo = a.modelo_slug ? (modeloApple(a.modelo_slug)?.nome ?? "iPhone") : (a.linha ?? "iPhone");
  return a.capacidade_gb ? `${modelo} de ${rotuloCapacidade(a.capacidade_gb)}` : modelo;
}

/** O aparelho atende ao pedido? (mesmo modelo, ou mesma geração; capacidade, se pediu). */
export function avisoCombina(
  aviso: Pick<Aviso, "modelo_slug" | "linha" | "capacidade_gb">,
  aparelho: { modelo_slug: string; capacidade_gb: number; modelo: { linha: string } },
): boolean {
  if (aviso.modelo_slug && aviso.modelo_slug !== aparelho.modelo_slug) return false;
  if (!aviso.modelo_slug && aviso.linha !== aparelho.modelo.linha) return false;
  if (aviso.capacidade_gb && aviso.capacidade_gb !== aparelho.capacidade_gb) return false;
  return true;
}

/** Mensagem que o Pedro manda ao cliente quando chega o aparelho. */
export function mensagemAviso(aviso: Pick<Aviso, "nome" | "modelo_slug" | "linha" | "capacidade_gb">, link: string): string {
  const primeiroNome = aviso.nome.trim().split(/\s+/)[0];
  return `Oi, ${primeiroNome}! Aqui é da PhoneItz. Chegou o ${oQuePediu(aviso)} que você pediu para avisar: ${link}`;
}

/** Valida o que o cliente escolheu no formulário. Devolve o pedido pronto ou o motivo do erro. */
export function lerEscolhaModelo(
  valor: string,
): { modelo_slug: string | null; linha: string | null } | null {
  if (valor.startsWith("linha:")) {
    const nome = valor.slice(6);
    return linhasApple().some((l) => l.nome === nome) ? { modelo_slug: null, linha: nome } : null;
  }
  return modeloApple(valor) ? { modelo_slug: valor, linha: null } : null;
}

/** Mensagem quando ainda NÃO há aparelho que atenda (não diz que chegou). */
export function mensagemContatoAviso(aviso: Pick<Aviso, "nome" | "modelo_slug" | "linha" | "capacidade_gb">): string {
  const primeiroNome = aviso.nome.trim().split(/\s+/)[0];
  return `Oi, ${primeiroNome}! Aqui é da PhoneItz, sobre o ${oQuePediu(aviso)} que você pediu para avisar.`;
}

