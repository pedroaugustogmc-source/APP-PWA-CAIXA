import { FONTE_SISTEMA, SUPABASE_CHAVE_PUBLICA, SUPABASE_URL } from "./supabase/config";

type Origem = "bio" | "story" | "whatsapp" | "direto" | "outro";
const CHAVE = "phoneitz-origem";

function ler(chave: string): string | null {
  try {
    return window.sessionStorage.getItem(chave);
  } catch {
    return null;
  }
}
function gravar(chave: string, valor: string) {
  try {
    window.sessionStorage.setItem(chave, valor);
  } catch {
    // navegador sem armazenamento (modo privado antigo): segue sem guardar
  }
}

/** Guarda de onde a pessoa veio (?ref=bio, ?ref=story, ?ref=whatsapp) na primeira página que ela abre. */
export function guardarOrigem() {
  if (ler(CHAVE)) return;
  const ref = new URLSearchParams(window.location.search).get("ref");
  let origem: Origem = "direto";
  if (ref === "bio" || ref === "story" || ref === "whatsapp") origem = ref;
  else if (document.referrer && !document.referrer.startsWith(window.location.origin)) origem = "outro";
  gravar(CHAVE, origem);
}

function origemAtual(): Origem {
  const o = ler(CHAVE);
  return o === "bio" || o === "story" || o === "whatsapp" || o === "outro" ? o : "direto";
}

/** Conta uma visita ou um toque no WhatsApp. Anônimo: não guarda nada sobre a pessoa. */
export function registrarEvento(tipo: "visita" | "whatsapp", aparelhoId?: string) {
  if (!SUPABASE_URL || !SUPABASE_CHAVE_PUBLICA) return;
  if (tipo === "visita" && aparelhoId) {
    const chave = `phoneitz-visita-${aparelhoId}`;
    if (ler(chave)) return; // uma visita por aparelho por sessão
    gravar(chave, "1");
  }
  let tabela = "eventos";
  let corpo: Record<string, unknown> = { tipo, origem: origemAtual(), aparelho_id: aparelhoId ?? null };
  if (FONTE_SISTEMA) {
    const loja = document.querySelector<HTMLElement>("main[data-loja]")?.dataset.loja;
    if (!loja) return; // loja escondida: não há o que contar
    tabela = "vitrine_eventos";
    corpo = { loja_id: loja, tipo, origem: origemAtual(), vitrine_aparelho_id: aparelhoId ?? null };
  }
  try {
    void fetch(`${SUPABASE_URL}/rest/v1/${tabela}`, {
      method: "POST",
      keepalive: true,
      headers: {
        apikey: SUPABASE_CHAVE_PUBLICA,
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify(corpo),
    }).catch(() => undefined);
  } catch {
    // contagem é opcional: nunca atrapalha a pessoa
  }
}
