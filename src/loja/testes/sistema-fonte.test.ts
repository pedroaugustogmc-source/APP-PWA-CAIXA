import { describe, expect, it } from "vitest";
import { aparelhoDaVitrine, aparelhosDaVitrine, CAMPOS_VITRINE, configDaLoja, type LojaVitrine } from "../lib/dados-sistema";

const loja: LojaVitrine = {
  loja_id: "6967b712-e6b4-4ab7-937e-b6d1b0416c8c",
  slug: "phoneitz",
  nome_publico: "PhoneItz",
  cidade: "Imperatriz",
  ativa: true,
  whatsapp: "5599981234567",
  mensagem_padrao: null,
  instagram: "phoneitz.itz",
  taxas_bp: [315, 590, null, null, null, null, null, null, null, null, null, 1590],
  garantia_padrao: "90 dias de garantia",
  texto_como_comprar: "Chama no WhatsApp.",
  texto_garantia_trocas: null,
  mostrar_vendidos: true,
  aviso_topo: "Entrega em Imperatriz",
  marca_nas_fotos: true,
};

// Linha como o banco do sistema devolve (PostgREST com modelo e fotos embutidos).
const linha = {
  id: "v1",
  loja_id: loja.loja_id,
  codigo: "A06",
  slug: "iphone-14-128gb-branco-abc123",
  modelo_slug: "iphone-14",
  capacidade_gb: 128,
  cor: "Branco",
  condicao: "seminovo",
  estado: "marcas_leves",
  detalhe_estado: "risquinho perto da câmera",
  bateria_saude: 85,
  bateria_ciclos: null,
  pecas: [{ peca: "bateria", status: "original" }, { lixo: true }],
  face_id_ok: true,
  face_id_detalhe: null,
  versao: "brasil",
  chip: "fisico_esim",
  imei_consultado: true,
  imei_consultado_em: "2026-12-20",
  foto_caixa_ok: false,
  acompanha: ["cabo"],
  garantia_texto: "qualquer coisa",
  preco_centavos: 289000,
  preco_mudou_em: null,
  preco_anterior_centavos: null,
  video_caminho: null,
  video_capa: null,
  video_miniatura: null,
  video_largura: null,
  video_altura: null,
  video_duracao: null,
  status: "disponivel",
  publicado_em: "2026-12-23T12:00:00Z",
  reservado_em: null,
  vendido_em: null,
  conferido_em: "2026-12-23T12:00:00Z",
  excluido_em: null,
  criado_em: "2026-12-23T03:00:00Z",
  atualizado_em: "2026-12-23T12:00:00Z",
  modelo: { slug: "iphone-14", nome: "iPhone 14", linha: "iPhone 14", ordem: 140, ativo: true },
  fotos: [
    { id: "f2", vitrine_aparelho_id: "v1", ordem: 1, caminho_miniatura: "L/v1/b-p.webp", caminho_media: "L/v1/b-m.webp", caminho_grande: "L/v1/b-g.webp", largura: 1600, altura: 2000 },
    { id: "f1", vitrine_aparelho_id: "v1", ordem: 0, caminho_miniatura: "L/v1/a-p.webp", caminho_media: "L/v1/a-m.webp", caminho_grande: "L/v1/a-g.webp", largura: 1600, altura: 2000 },
  ],
};

describe("loja lida do banco do sistema", () => {
  it("ajustes do painel viram as configurações do site", () => {
    const c = configDaLoja(loja);
    expect(c.whatsapp).toBe("5599981234567");
    expect(c.instagram).toBe("phoneitz.itz");
    expect(c.taxas_bp).toHaveLength(12);
    expect(c.taxas_bp[0]).toBe(315);
    expect(c.taxas_bp[11]).toBe(1590);
    expect(c.taxas_bp[2]).toBeNull();
    expect(c.mostrar_vendidos).toBe(true);
    expect(c.aviso_topo).toBe("Entrega em Imperatriz");
  });

  it("nunca leva texto de garantia para o cliente (regra do Pedro)", () => {
    expect(configDaLoja(loja).garantia_padrao).toBeNull();
    expect(aparelhoDaVitrine(linha)?.garantia_texto).toBeNull();
  });

  it("não expõe dados do vendedor que ficam só no painel", () => {
    const c = configDaLoja(loja);
    expect(c.vendedor_nome).toBeNull();
    expect(c.vendedor_documento).toBeNull();
    expect(c.vendedor_endereco).toBeNull();
    expect(c.vendedor_email).toBeNull();
  });

  it("loja escondida ou inexistente: site com o básico, sem cair", () => {
    const c = configDaLoja(null);
    expect(c.whatsapp).toBeNull();
    expect(c.taxas_bp).toHaveLength(12);
  });

  it("taxas com lixo ou tamanho errado viram 12 posições válidas", () => {
    const c = configDaLoja({ ...loja, taxas_bp: [315, Number.NaN] as (number | null)[] });
    expect(c.taxas_bp).toHaveLength(12);
    expect(c.taxas_bp[0]).toBe(315);
    expect(c.taxas_bp[1]).toBeNull();
  });

  it("aparelho da vitrine no formato do site, fotos em ordem e com o id do aparelho", () => {
    const a = aparelhoDaVitrine(linha)!;
    expect(a.id).toBe("v1");
    expect(a.modelo.nome).toBe("iPhone 14");
    expect(a.fotos.map((f) => f.id)).toEqual(["f1", "f2"]);
    expect(a.fotos.every((f) => f.aparelho_id === "v1")).toBe(true);
    expect(a.pecas).toEqual([{ peca: "bateria", status: "original" }]);
    expect(a.preco_centavos).toBe(289000);
    expect("loja_id" in a).toBe(false);
  });

  it("linha sem modelo é descartada em vez de quebrar a página", () => {
    expect(aparelhoDaVitrine({ ...linha, modelo: null })).toBeNull();
    expect(aparelhosDaVitrine([linha, { ...linha, id: "v2", modelo: null }]).map((a) => a.id)).toEqual(["v1"]);
    expect(aparelhosDaVitrine(null)).toEqual([]);
  });

  it("duração do vídeo vem como número", () => {
    expect(aparelhoDaVitrine({ ...linha, video_duracao: "12.5" })?.video_duracao).toBe(12.5);
  });

  it("o site não pede custo, IMEI nem nada do estoque", () => {
    const colunas = CAMPOS_VITRINE.replace(/\([^)]*\)/g, "").split(",").map((c) => c.trim().split(":")[0]);
    for (const proibido of ["custo", "custo_compra", "imei", "aparelho_id", "numero_serie", "cliente_id", "lucro"]) {
      expect(colunas).not.toContain(proibido);
    }
    expect(CAMPOS_VITRINE).not.toMatch(/custo|lucro|serie/);
    expect(CAMPOS_VITRINE).toContain("modelo:vitrine_modelos(*)");
    expect(CAMPOS_VITRINE).toContain("fotos:vitrine_fotos(");
  });
});
