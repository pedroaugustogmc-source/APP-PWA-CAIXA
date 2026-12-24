import { describe, expect, it } from "vitest";
import { sugestaoParaParado } from "../lib/parados";

const agora = new Date("2026-12-12T12:00:00Z");
const ha = (dias: number) => new Date(agora.getTime() - dias * 86_400_000).toISOString();
const MIN = 25000;
// Pagou R$ 2.000; mínimo = R$ 2.250.
const base = { status: "disponivel", preco_centavos: 289000, custo_centavos: 200000 };

describe("aparelho parado no site", () => {
  it("antes de 7 dias, nada", () => {
    expect(sugestaoParaParado({ ...base, publicado_em: ha(6.9) }, MIN, agora)).toBeNull();
  });
  it("7 dias: 5% a menos, arredondado em R$ 50", () => {
    const s = sugestaoParaParado({ ...base, publicado_em: ha(7) }, MIN, agora)!;
    expect(s.etapa).toBe(1);
    expect(s.sugerido).toBe(274500 - 4500); // 5% de 2.890 = 2.745,50 → R$ 2.700
    expect(s.lucro).toBe(70000);
  });
  it("14 dias: 10% a menos", () => {
    const s = sugestaoParaParado({ ...base, publicado_em: ha(14) }, MIN, agora)!;
    expect(s.etapa).toBe(2);
    expect(s.sugerido).toBe(260000); // 2.601 → R$ 2.600
  });
  it("com lucro acima do mínimo, para no preço mínimo", () => {
    const s = sugestaoParaParado({ ...base, preco_centavos: 235000, publicado_em: ha(14) }, MIN, agora)!;
    expect(s.sugerido).toBe(225000); // 10% daria R$ 2.100; segura no mínimo de R$ 2.250
    expect(s.lucro).toBe(25000);
  });
  it("com lucro já abaixo do mínimo, segue em porcentagem, nunca abaixo do que pagou", () => {
    const s = sugestaoParaParado({ ...base, preco_centavos: 225000, publicado_em: ha(9) }, MIN, agora)!;
    expect(s.sugerido).toBe(210000); // 5% de 2.250 = 2.137 → R$ 2.100
    expect(s.lucro).toBe(10000);
    const t = sugestaoParaParado({ ...base, preco_centavos: 210000, publicado_em: ha(20) }, MIN, agora)!;
    expect(t.sugerido).toBe(200000); // 10% daria R$ 1.850; segura no que pagou
    expect(t.lucro).toBe(0);
  });
  it("no que pagou ou abaixo: avisa, mas nunca sugere prejuízo", () => {
    const s = sugestaoParaParado({ ...base, preco_centavos: 200000, publicado_em: ha(20) }, MIN, agora)!;
    expect(s.sugerido).toBeNull();
    expect(s.lucro).toBe(0);
    expect(sugestaoParaParado({ ...base, preco_centavos: 190000, publicado_em: ha(8) }, MIN, agora)!.sugerido).toBeNull();
  });
  it("depois de mudar o preço, espera 7 dias para sugerir de novo", () => {
    expect(sugestaoParaParado({ ...base, publicado_em: ha(9), preco_mudou_em: ha(2) }, MIN, agora)).toBeNull();
    expect(sugestaoParaParado({ ...base, publicado_em: ha(13), preco_mudou_em: ha(6) }, MIN, agora)).toBeNull();
    expect(sugestaoParaParado({ ...base, publicado_em: ha(14), preco_mudou_em: ha(7) }, MIN, agora)!.etapa).toBe(2);
  });
  it("sem custo: 5% e depois 10% a menos", () => {
    expect(sugestaoParaParado({ ...base, custo_centavos: null, publicado_em: ha(9) }, MIN, agora)!.sugerido).toBe(270000);
    const s = sugestaoParaParado({ ...base, custo_centavos: null, publicado_em: ha(15) }, MIN, agora)!;
    expect(s.sugerido).toBe(260000);
    expect(s.lucro).toBeNull();
  });
  it("só disponível, publicado e com preço", () => {
    for (const status of ["reservado", "vendido", "rascunho"]) expect(sugestaoParaParado({ ...base, status, publicado_em: ha(30) }, MIN, agora)).toBeNull();
    expect(sugestaoParaParado({ ...base, publicado_em: null }, MIN, agora)).toBeNull();
    expect(sugestaoParaParado({ ...base, preco_centavos: null, publicado_em: ha(30) }, MIN, agora)).toBeNull();
  });
});
