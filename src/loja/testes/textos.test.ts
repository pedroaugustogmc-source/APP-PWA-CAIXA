import { describe, expect, it } from "vitest";
import { textoComoComprar, textoComoComprarPadrao, textoComoComprarParaSalvar } from "../lib/textos";

describe("Como comprar", () => {
  it("sem texto no painel, usa o padrão com o canal certo", () => {
    expect(textoComoComprar({ whatsapp: "5599999999999", texto_como_comprar: null })).toContain("“Chamar no WhatsApp”");
    expect(textoComoComprar({ whatsapp: null, texto_como_comprar: "  " })).toContain("“Chamar no Instagram”");
  });
  it("texto do painel vale quando preenchido", () => {
    expect(textoComoComprar({ whatsapp: null, texto_como_comprar: "Meu texto" })).toBe("Meu texto");
  });
  it("padrão salvo sem mudança vira vazio; texto mudado é guardado", () => {
    const p = textoComoComprarPadrao({ whatsapp: "x" });
    expect(textoComoComprarParaSalvar(p.replace(/\n/g, "\r\n"))).toBeNull();
    expect(textoComoComprarParaSalvar(p + "\n\nEntrego também em Davinópolis.")).not.toBeNull();
    expect(textoComoComprarParaSalvar(null)).toBeNull();
  });
  it("padrão não promete garantia nem prazo", () => {
    const p = textoComoComprarPadrao({ whatsapp: "x" }).toLowerCase();
    expect(p).not.toMatch(/garantia|lacrad|dias úteis|em até \d+ (h|dias)/);
  });
});
