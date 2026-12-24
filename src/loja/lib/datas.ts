// Datas sempre no horário de Imperatriz (Maranhão = America/Fortaleza, UTC−3, sem horário de verão).

export const FUSO = "America/Fortaleza";

const formatoData = new Intl.DateTimeFormat("pt-BR", {
  timeZone: FUSO,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

const formatoDataHora = new Intl.DateTimeFormat("pt-BR", {
  timeZone: FUSO,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** "2026-12-04" (data pura, sem fuso) → "04/12/2026". Não passa por fuso, então nunca muda de dia. */
export function formatarDataPura(data: string | null): string {
  if (!data) return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(data);
  if (!m) return "";
  return `${m[3]}/${m[2]}/${m[1]}`;
}

/** Momento (timestamp) → "04/12/2026" no horário de Imperatriz. */
export function formatarData(momento: string | Date | null): string {
  if (!momento) return "";
  return formatoData.format(new Date(momento));
}

/** Momento → "04/12/2026, 14:30" no horário de Imperatriz. */
export function formatarDataHora(momento: string | Date | null): string {
  if (!momento) return "";
  return formatoDataHora.format(new Date(momento));
}

/** Hoje em Imperatriz, no formato "2026-12-04" (para campos de data). */
export function hojeEmImperatriz(agora: Date = new Date()): string {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: FUSO,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(agora);
  return partes; // en-CA já sai como AAAA-MM-DD
}

/** Quantas horas se passaram desde um momento. */
export function horasDesde(momento: string | null, agora: Date = new Date()): number {
  if (!momento) return Infinity;
  return (agora.getTime() - new Date(momento).getTime()) / 3_600_000;
}

/** Aparelho disponível no site precisa ser conferido (se continua com o Pedro) depois deste prazo. */
export const DIAS_PARA_CONFERIR = 5;

/** Disponível e sem conferência há mais de DIAS_PARA_CONFERIR dias (ou nunca conferido). */
export function precisaConferir(a: { status: string; conferido_em: string | null }, agora: Date = new Date()): boolean {
  return a.status === "disponivel" && horasDesde(a.conferido_em, agora) > DIAS_PARA_CONFERIR * 24;
}

/** "há 3 dias", "há 5 horas", "agora há pouco". */
export function tempoDesde(momento: string | null, agora: Date = new Date()): string {
  const horas = horasDesde(momento, agora);
  if (!Number.isFinite(horas)) return "nunca";
  if (horas < 1) return "agora há pouco";
  if (horas < 24) {
    const h = Math.floor(horas);
    return `há ${h} ${h === 1 ? "hora" : "horas"}`;
  }
  const d = Math.floor(horas / 24);
  return `há ${d} ${d === 1 ? "dia" : "dias"}`;
}

/** "há 3 min", "há 2 horas", "há 1 dia": para leituras que acontecem a cada poucos minutos. */
export function minutosDesde(momento: string | null, agora: Date = new Date()): string {
  const horas = horasDesde(momento, agora);
  if (!Number.isFinite(horas)) return "nunca";
  const min = Math.floor(horas * 60);
  if (min < 1) return "agora há pouco";
  if (min < 60) return `há ${min} min`;
  return tempoDesde(momento, agora);
}

/** Data para nome de arquivo, no horário de Imperatriz: "10-12-2026". */
export function dataArquivo(d: Date): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: FUSO }).formatToParts(d).map((x) => [x.type, x.value]),
  );
  return `${p.day}-${p.month}-${p.year}`;
}
