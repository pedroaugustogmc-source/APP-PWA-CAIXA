import { describe, expect, it } from "vitest";
import { aparelhosParecidos, compararCodigo, precoAntigo } from "../lib/aparelho";
import { duracaoCurta, videoDoAparelho } from "../lib/video";
import {
  calcularParcela,
  formatarReais,
  formatarReaisCurto,
  formatarTaxa,
  lerReais,
  lerTaxa,
  maiorParcelamento,
  tabelaParcelas,
} from "../lib/dinheiro";
import { formatarData, formatarDataPura, hojeEmImperatriz, precisaConferir, tempoDesde } from "../lib/datas";
import {
  faltandoParaPublicar,
  gerarSlugAparelho,
  lerErroPublicacao,
  nomeAparelho,
  proximoCodigo,
  rotuloCapacidade,
} from "../lib/aparelho";
import { linkWhatsapp, mensagemAparelho, normalizarWhatsapp, formatarWhatsapp } from "../lib/whatsapp";
import { aplicarFiltros, contarFiltrosExtras, escreverFiltros, lerFiltros, linhasComContagem, FILTROS_VAZIOS } from "../lib/filtros";
import { familiaDaCor, FAMILIAS_COR, MODELOS_APPLE, tipoDoModelo } from "../lib/catalogo-apple";
import { avisoCombina, dataHoraAviso, detalhesAviso, lerEscolhaModelo, mensagemAviso, rotuloAviso } from "../lib/avisos";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { Aparelho, AparelhoCompleto, Modelo } from "../lib/tipos";

describe("parcelas (o cliente paga a taxa, a loja recebe o preço inteiro)", () => {
  it("exemplo do prompt: R$ 2.390 em 12x com 15%", () => {
    const p = calcularParcela(239000, 1500, 12);
    expect(p.parcela).toBe(23432);
    expect(p.total).toBe(281184);
    expect(p.recebido).toBe(239006);
  });

  it("taxa zero: parcela é o preço dividido, arredondado para cima", () => {
    expect(calcularParcela(100000, 0, 3)).toEqual({ vezes: 3, parcela: 33334, total: 100002, recebido: 100002 });
    expect(calcularParcela(120000, 0, 12).parcela).toBe(10000);
  });

  it("1x com taxa", () => {
    const p = calcularParcela(239000, 399, 1);
    expect(p.recebido).toBeGreaterThanOrEqual(239000);
    expect(p.total - p.recebido).toBeLessThanOrEqual(Math.ceil((p.total * 399) / 10000));
  });

  it("nunca recebe menos que o preço à vista, em milhares de combinações", () => {
    for (let preco = 150000; preco <= 900000; preco += 13337) {
      for (let taxa = 0; taxa <= 2500; taxa += 37) {
        for (let n = 1; n <= 12; n++) {
          const p = calcularParcela(preco, taxa, n);
          expect(p.recebido).toBeGreaterThanOrEqual(preco);
          expect(p.total).toBe(p.parcela * n);
          // e não cobra um centavo a mais que o necessário por parcela
          const umCentavoAMenos = (p.parcela - 1) * n;
          expect(Math.floor((umCentavoAMenos * (10000 - taxa)) / 10000)).toBeLessThan(preco);
        }
      }
    }
  });

  it("a conta errada (preço × (1 + taxa)) daria menos; a nossa não", () => {
    const errado = Math.round(239000 * 1.15);
    expect(Math.floor((errado * 8500) / 10000)).toBeLessThan(239000);
  });

  it("tabela pula parcelas sem taxa e devolve vazia sem preço", () => {
    const taxas = [300, null, 600, null, null, null, null, null, null, null, null, 1500];
    expect(tabelaParcelas(239000, taxas).map((p) => p.vezes)).toEqual([1, 3, 12]);
    expect(tabelaParcelas(null, taxas)).toEqual([]);
    expect(tabelaParcelas(239000, Array(12).fill(null))).toEqual([]);
    expect(maiorParcelamento(239000, taxas)?.vezes).toBe(12);
    expect(maiorParcelamento(239000, Array(12).fill(null))).toBeNull();
  });

  it("recusa valores impossíveis", () => {
    expect(() => calcularParcela(0, 100, 1)).toThrow();
    expect(() => calcularParcela(1000, 10000, 1)).toThrow();
    expect(() => calcularParcela(1000, 100, 13)).toThrow();
    expect(() => calcularParcela(1000.5, 100, 1)).toThrow();
  });
});

describe("dinheiro em formato brasileiro", () => {
  it("formata", () => {
    expect(formatarReais(239000)).toBe("R$ 2.390,00");
    expect(formatarReais(23432)).toBe("R$ 234,32");
    expect(formatarReaisCurto(239000)).toBe("R$ 2.390");
    expect(formatarReaisCurto(239050)).toBe("R$ 2.390,50");
  });
  it("lê o que o Pedro digita", () => {
    expect(lerReais("2.390")).toBe(239000);
    expect(lerReais("2390")).toBe(239000);
    expect(lerReais("2.390,5")).toBe(239050);
    expect(lerReais("R$ 2.390,00")).toBe(239000);
    expect(lerReais("2,390.00")).toBeNull();
    expect(lerReais("abc")).toBeNull();
    expect(lerReais("")).toBeNull();
  });
  it("lê e mostra taxa", () => {
    expect(lerTaxa("15")).toBe(1500);
    expect(lerTaxa("4,99%")).toBe(499);
    expect(lerTaxa("3,5")).toBe(350);
    expect(lerTaxa("")).toBeNull();
    expect(lerTaxa("60")).toBe("invalida");
    expect(lerTaxa("1.5")).toBe("invalida");
    expect(formatarTaxa(1500)).toBe("15");
    expect(formatarTaxa(499)).toBe("4,99");
    expect(formatarTaxa(350)).toBe("3,50");
    expect(formatarTaxa(1240)).toBe("12,40");
  });
});

describe("datas no horário de Imperatriz", () => {
  it("data pura não muda de dia", () => {
    expect(formatarDataPura("2026-12-04")).toBe("04/12/2026");
  });
  it("perto da meia-noite usa o horário de Imperatriz, não o de Londres", () => {
    // 04/12 às 23h30 em Imperatriz = 05/12 às 02h30 em UTC
    expect(formatarData("2026-12-05T02:30:00Z")).toBe("04/12/2026");
    expect(hojeEmImperatriz(new Date("2026-12-05T02:30:00Z"))).toBe("2026-12-04");
    expect(hojeEmImperatriz(new Date("2026-12-05T03:30:00Z"))).toBe("2026-12-05");
  });
  it("tempo desde", () => {
    const agora = new Date("2026-12-04T12:00:00Z");
    expect(tempoDesde("2026-12-04T11:30:00Z", agora)).toBe("agora há pouco");
    expect(tempoDesde("2026-12-04T07:00:00Z", agora)).toBe("há 5 horas");
    expect(tempoDesde("2026-12-01T12:00:00Z", agora)).toBe("há 3 dias");
    expect(tempoDesde("2026-12-03T12:00:00Z", agora)).toBe("há 1 dia");
    expect(tempoDesde(null, agora)).toBe("nunca");
  });
});

const modelo14: Modelo = { slug: "iphone-14", nome: "iPhone 14", linha: "iPhone 14", ordem: 140, ativo: true };
const modelo14Pro: Modelo = { slug: "iphone-14-pro", nome: "iPhone 14 Pro", linha: "iPhone 14", ordem: 142, ativo: true };
const modelo13: Modelo = { slug: "iphone-13", nome: "iPhone 13", linha: "iPhone 13", ordem: 131, ativo: true };

function aparelho(p: Partial<Aparelho> = {}): Aparelho {
  return {
    id: "x",
    codigo: "A05",
    slug: "a05-iphone-14-128gb-preto",
    modelo_slug: "iphone-14",
    capacidade_gb: 128,
    cor: "Preto",
    condicao: "seminovo",
    estado: "marcas_leves",
    detalhe_estado: "risquinho perto da câmera",
    bateria_saude: 89,
    bateria_ciclos: null,
    pecas: [],
    face_id_ok: true,
    face_id_detalhe: null,
    versao: "brasil",
    chip: "fisico_esim",
    imei_consultado: true,
    imei_consultado_em: "2026-12-04",
    foto_caixa_ok: false,
    acompanha: ["cabo"],
    garantia_texto: null,
    preco_centavos: 239000,
    video_caminho: null,
    video_capa: null,
    video_miniatura: null,
    video_largura: null,
    video_altura: null,
    video_duracao: null,
    status: "disponivel",
    publicado_em: "2026-12-04T12:00:00Z",
    reservado_em: null,
    vendido_em: null,
    conferido_em: "2026-12-04T12:00:00Z",
    excluido_em: null,
    criado_em: "2026-12-04T12:00:00Z",
    atualizado_em: "2026-12-04T12:00:00Z",
    ...p,
  };
}

describe("aparelho", () => {
  it("nome, capacidade e endereço", () => {
    expect(nomeAparelho(aparelho(), modelo14)).toBe("iPhone 14 128 GB Preto");
    expect(rotuloCapacidade(1024)).toBe("1 TB");
    const id = "3f9a2c11-1111-4111-8111-111111111111";
    expect(gerarSlugAparelho(id, modelo14, 128, "Preto")).toBe("iphone-14-128gb-preto-3f9a2c");
    expect(gerarSlugAparelho(id, modelo14, 1024, "Azul-sierra")).toBe("iphone-14-1tb-azul-sierra-3f9a2c");
    expect(gerarSlugAparelho(id, { nome: "iPhone SE (3ª geração)" }, 64, "Estelar")).toBe("iphone-se-3-geracao-64gb-estelar-3f9a2c");
    expect(gerarSlugAparelho(id, modelo14, 128, "Preto")).not.toMatch(/a0\d/);
  });
  it("próximo código", () => {
    expect(proximoCodigo([])).toBe("A01");
    expect(proximoCodigo(["A01", "A05", "A03"])).toBe("A06");
    expect(proximoCodigo(["A09"])).toBe("A10");
    expect(proximoCodigo(["A99"])).toBe("A100");
  });
  it("o que falta para publicar bate com a regra do banco", () => {
    expect(faltandoParaPublicar(aparelho(), 3)).toEqual([]);
    expect(faltandoParaPublicar(aparelho({ preco_centavos: null, bateria_saude: null }), 2)).toEqual([
      "preço",
      "saúde da bateria",
      "pelo menos 3 fotos",
    ]);
    expect(faltandoParaPublicar(aparelho({ condicao: "lacrado", estado: null, bateria_saude: null }), 3)).toEqual([
      "foto da caixa lacrada",
    ]);
    expect(faltandoParaPublicar(aparelho({ face_id_ok: false }), 3)).toEqual(["detalhe do Face ID"]);
  });
  it("lê o erro do banco", () => {
    expect(lerErroPublicacao("PUBLICAR_FALTANDO: preço; pelo menos 3 fotos")).toEqual(["preço", "pelo menos 3 fotos"]);
    expect(lerErroPublicacao("outro erro")).toBeNull();
  });
});

describe("WhatsApp", () => {
  it("mensagem pronta com condição, bateria e preço, sem código interno", () => {
    expect(mensagemAparelho(aparelho(), modelo14)).toBe(
      "Oi! Vi no site o iPhone 14 128 GB Preto, seminovo, bateria 89%, por R$ 2.390. Ainda está disponível?",
    );
    expect(mensagemAparelho(aparelho(), modelo14)).not.toMatch(/A05|IMEI/);
    expect(mensagemAparelho(aparelho({ condicao: "lacrado", bateria_saude: null }), modelo14)).toBe(
      "Oi! Vi no site o iPhone 14 128 GB Preto, lacrado, por R$ 2.390. Ainda está disponível?",
    );
    expect(mensagemAparelho({ capacidade_gb: 128, cor: "Preto", preco_centavos: null }, modelo14)).toBe(
      "Oi! Vi no site o iPhone 14 128 GB Preto. Ainda está disponível?",
    );
  });
  it("link codificado", () => {
    expect(linkWhatsapp("5599991234567", "Oi! R$ 2.390?")).toBe("https://wa.me/5599991234567?text=Oi!%20R%24%202.390%3F");
  });
  it("número", () => {
    expect(normalizarWhatsapp("(99) 99123-4567")).toBe("5599991234567");
    expect(normalizarWhatsapp("+55 99 99123-4567")).toBe("5599991234567");
    expect(normalizarWhatsapp("99123-4567")).toBeNull();
    expect(normalizarWhatsapp("(09) 99123-4567")).toBeNull();
    expect(formatarWhatsapp("5599991234567")).toBe("(99) 99123-4567");
  });
});

describe("filtros do catálogo", () => {
  const lista: AparelhoCompleto[] = [
    { ...aparelho({ id: "1", codigo: "A01", preco_centavos: 239000, publicado_em: "2026-12-01T00:00:00Z" }), modelo: modelo14, fotos: [] },
    { ...aparelho({ id: "2", codigo: "A02", modelo_slug: "iphone-13", preco_centavos: 199000, bateria_saude: 82, pecas: [{ peca: "tela", status: "nao_original" }], publicado_em: "2026-12-03T00:00:00Z" }), modelo: modelo13, fotos: [] },
    { ...aparelho({ id: "3", codigo: "A03", modelo_slug: "iphone-14-pro", condicao: "lacrado", bateria_saude: null, versao: "importado", preco_centavos: 450000, publicado_em: "2026-12-02T00:00:00Z" }), modelo: modelo14Pro, fotos: [] },
  ];
  const codigos = (l: AparelhoCompleto[]) => l.map((a) => a.codigo);

  it("lê do endereço e ignora lixo", () => {
    const f = lerFiltros(new URLSearchParams("cat=lacrado&cap=999,256,128&ordem=menor&linha=iphone-14&bateria=85&tipo=pro,xyz&cor=azul,neon&de=3000&ate=2000&x=1"));
    expect(f).toMatchObject({
      cat: "lacrado",
      caps: [128, 256],
      ordem: "menor",
      linha: "iphone-14",
      bateria: 85,
      tipos: ["pro"],
      cores: ["azul"],
      precoMin: 2000,
      precoMax: 3000,
    });
    expect(escreverFiltros(f)).toBe("?cat=lacrado&linha=iphone-14&tipo=pro&cap=128,256&cor=azul&de=2000&ate=3000&bateria=85&ordem=menor");
    expect(lerFiltros(new URLSearchParams(escreverFiltros(f).slice(1)))).toEqual(f);
    expect(escreverFiltros(FILTROS_VAZIOS)).toBe("");
    expect(lerFiltros(new URLSearchParams("ate=-5&de=abc&cap=2048")).caps).toEqual([2048]);
    expect(lerFiltros(new URLSearchParams("ate=-5&de=abc")).precoMax).toBeNull();
    expect(lerFiltros(new URLSearchParams("bateria=abaixo-80")).bateria).toBe("abaixo-80");
    expect(escreverFiltros({ ...FILTROS_VAZIOS, bateria: "abaixo-80" })).toBe("?bateria=abaixo-80");
    expect(lerFiltros(new URLSearchParams("bateria=70")).bateria).toBeNull();
  });
  it("filtra e ordena", () => {
    expect(codigos(aplicarFiltros(lista, FILTROS_VAZIOS))).toEqual(["A02", "A03", "A01"]);
    expect(codigos(aplicarFiltros(lista, { ...FILTROS_VAZIOS, ordem: "menor" }))).toEqual(["A02", "A01", "A03"]);
    expect(codigos(aplicarFiltros(lista, { ...FILTROS_VAZIOS, ordem: "bateria" }))).toEqual(["A03", "A01", "A02"]);
    expect(codigos(aplicarFiltros(lista, { ...FILTROS_VAZIOS, cat: "seminovo" }))).toEqual(["A02", "A01"]);
    expect(codigos(aplicarFiltros(lista, { ...FILTROS_VAZIOS, linha: "iphone-14" }))).toEqual(["A03", "A01"]);
    expect(codigos(aplicarFiltros(lista, { ...FILTROS_VAZIOS, originais: true }))).toEqual(["A03", "A01"]);
    expect(codigos(aplicarFiltros(lista, { ...FILTROS_VAZIOS, bateria: 85 }))).toEqual(["A03", "A01"]);
    expect(codigos(aplicarFiltros(lista, { ...FILTROS_VAZIOS, bateria: 80 }))).toEqual(["A02", "A03", "A01"]);
    expect(codigos(aplicarFiltros(lista, { ...FILTROS_VAZIOS, bateria: "abaixo-80" }))).toEqual([]);
    const comFraca = [...lista, { ...aparelho({ id: "4", codigo: "A04", bateria_saude: 76, publicado_em: "2026-12-04T00:00:00Z" }), modelo: modelo14, fotos: [] }];
    expect(codigos(aplicarFiltros(comFraca, { ...FILTROS_VAZIOS, bateria: "abaixo-80" }))).toEqual(["A04"]);
    expect(codigos(aplicarFiltros(comFraca, { ...FILTROS_VAZIOS, bateria: 80 }))).toEqual(["A02", "A03", "A01"]);
    expect(codigos(aplicarFiltros(lista, { ...FILTROS_VAZIOS, precoMax: 2500 }))).toEqual(["A02", "A01"]);
    expect(codigos(aplicarFiltros(lista, { ...FILTROS_VAZIOS, precoMin: 2000, precoMax: 3000 }))).toEqual(["A01"]);
    expect(codigos(aplicarFiltros(lista, { ...FILTROS_VAZIOS, precoMin: 4000 }))).toEqual(["A03"]);
    expect(codigos(aplicarFiltros(lista, { ...FILTROS_VAZIOS, versao: "importado" }))).toEqual(["A03"]);
    expect(codigos(aplicarFiltros(lista, { ...FILTROS_VAZIOS, tipos: ["pro"] }))).toEqual(["A03"]);
    expect(codigos(aplicarFiltros(lista, { ...FILTROS_VAZIOS, tipos: ["pro", "padrao"] }))).toEqual(["A02", "A03", "A01"]);
    expect(codigos(aplicarFiltros(lista, { ...FILTROS_VAZIOS, caps: [128, 256] }))).toEqual(["A02", "A03", "A01"]);
    expect(codigos(aplicarFiltros(lista, { ...FILTROS_VAZIOS, caps: [512] }))).toEqual([]);
    expect(codigos(aplicarFiltros(lista, { ...FILTROS_VAZIOS, cores: ["preto"] }))).toEqual(["A02", "A03", "A01"]);
    expect(codigos(aplicarFiltros(lista, { ...FILTROS_VAZIOS, cores: ["azul"] }))).toEqual([]);
    expect(codigos(aplicarFiltros(lista, { ...FILTROS_VAZIOS, chip: "so_esim" }))).toEqual([]);
    expect(contarFiltrosExtras({ ...FILTROS_VAZIOS, caps: [128, 256], cores: ["preto"], precoMin: 2000 })).toBe(3);
  });
  it("mostra todas as gerações, da mais nova para a mais antiga, com a quantidade", () => {
    const linhas = linhasComContagem(lista);
    expect(linhas.map((l) => l.nome)).toEqual([
      "iPhone Duo", "iPhone 18", "iPhone Air", "iPhone 17", "iPhone 16", "iPhone 15", "iPhone 14",
      "iPhone 13", "iPhone 12", "iPhone SE", "iPhone 11", "iPhone X", "iPhone 8",
    ]);
    expect(linhas.find((l) => l.nome === "iPhone 14")!.quantidade).toBe(2);
    expect(linhas.find((l) => l.nome === "iPhone 13")!.quantidade).toBe(1);
    expect(linhas.length).toBe(new Set(MODELOS_APPLE.map((m) => m.linha)).size);
    expect(linhas.find((l) => l.nome === "iPhone 14")!.modelos.map((m) => [m.nome, m.quantidade])).toEqual([
      ["iPhone 14", 1],
      ["iPhone 14 Plus", 0],
      ["iPhone 14 Pro", 1],
      ["iPhone 14 Pro Max", 0],
    ]);
    expect(linhas.at(-1)!.nome).toBe("iPhone 8");
    expect(linhas.some((l) => l.nome === "iPhone Duo" && l.quantidade === 0)).toBe(true);
  });
});

describe("referência oficial dos iPhones", () => {
  it("cada cor oficial cai numa família conhecida (nenhuma em Outras)", () => {
    const semFamilia = MODELOS_APPLE.flatMap((m) => m.cores).filter((c) => familiaDaCor(c) === "outra");
    expect(semFamilia).toEqual([]);
    expect(familiaDaCor("Meia-noite")).toBe("preto");
    expect(familiaDaCor("Verde-meia-noite")).toBe("verde");
    expect(familiaDaCor("Céu noturno")).toBe("azul");
    expect(familiaDaCor("(PRODUCT)RED")).toBe("vermelho");
    expect(familiaDaCor("Titânio branco")).toBe("branco");
    expect(familiaDaCor("Titânio deserto")).toBe("natural");
    expect(familiaDaCor("Bordô")).toBe("vermelho");
    expect(familiaDaCor("Sálvia")).toBe("verde");
    expect(familiaDaCor("cor inventada")).toBe("outra");
    expect(new Set(FAMILIAS_COR.map((f) => f.slug)).size).toBe(FAMILIAS_COR.length);
  });
  it("tipos de modelo", () => {
    expect(tipoDoModelo("iphone-15-pro-max")).toBe("pro-max");
    expect(tipoDoModelo("iphone-14-pro")).toBe("pro");
    expect(tipoDoModelo("iphone-14-plus")).toBe("plus");
    expect(tipoDoModelo("iphone-xs-max")).toBe("plus");
    expect(tipoDoModelo("iphone-13-mini")).toBe("mini");
    expect(tipoDoModelo("iphone-16e")).toBe("entrada");
    expect(tipoDoModelo("iphone-se-3")).toBe("entrada");
    expect(tipoDoModelo("iphone-air")).toBe("air");
    expect(tipoDoModelo("iphone-duo")).toBe("dobravel");
    expect(tipoDoModelo("iphone-xr")).toBe("padrao");
  });
  it("todo modelo da referência existe no banco (migrações), com o mesmo nome e geração", () => {
    const pasta = join(__dirname, "..", "..", "..", "supabase", "migrations");
    const sql = readdirSync(pasta).sort().map((a) => readFileSync(join(pasta, a), "utf8")).join("\n");
    for (const m of MODELOS_APPLE) {
      expect(sql, m.slug).toContain(`('${m.slug}', '${m.nome}', '${m.linha}', ${m.ordem},`);
    }
    expect(sql).toMatch(/capacidade_gb in \(64, 128, 256, 512, 1024, 2048\)/);
  });
  it("capacidades e slugs sem repetição", () => {
    expect(new Set(MODELOS_APPLE.map((m) => m.slug)).size).toBe(MODELOS_APPLE.length);
    for (const m of MODELOS_APPLE) expect([...m.capacidades].sort((a, b) => a - b)).toEqual(m.capacidades);
  });
});


describe("vídeo do aparelho", () => {
  const sem = { video_caminho: null, video_capa: null, video_miniatura: null, video_largura: null, video_altura: null, video_duracao: null };

  it("sem vídeo devolve null (o site não mostra nada de vídeo)", () => {
    expect(videoDoAparelho(sem)).toBeNull();
    expect(videoDoAparelho({ ...sem, video_caminho: "x/a.mp4" })).toBeNull();
  });

  it("com vídeo completo devolve os dados, com a duração como número", () => {
    const v = videoDoAparelho({
      video_caminho: "x/a.mp4",
      video_capa: "x/a-video-capa.webp",
      video_miniatura: "x/a-video-miniatura.webp",
      video_largura: 1080,
      video_altura: 1920,
      video_duracao: "32.4" as unknown as number,
    });
    expect(v).toEqual({ caminho: "x/a.mp4", capa: "x/a-video-capa.webp", miniatura: "x/a-video-miniatura.webp", largura: 1080, altura: 1920, duracao: 32.4 });
  });

  it("duração curta no formato 0:32", () => {
    expect(duracaoCurta(32.4)).toBe("0:32");
    expect(duracaoCurta(60)).toBe("1:00");
    expect(duracaoCurta(75)).toBe("1:15");
    expect(duracaoCurta(4.6)).toBe("0:05");
  });
});

describe("pedidos de aviso", () => {
  const ap14 = { modelo_slug: "iphone-14", capacidade_gb: 128, modelo: { linha: "iPhone 14" } };
  const ap14Pro = { modelo_slug: "iphone-14-pro", capacidade_gb: 256, modelo: { linha: "iPhone 14" } };
  it("descreve o pedido", () => {
    expect(rotuloAviso({ modelo_slug: "iphone-14-pro", linha: null, capacidade_gb: 256 })).toBe("iPhone 14 Pro · 256 GB");
    expect(rotuloAviso({ modelo_slug: null, linha: "iPhone 13", capacidade_gb: null })).toBe("iPhone 13 (qualquer versão)");
    // Tudo o que o cliente escolheu aparece no painel (horário de Imperatriz, UTC-3).
    const base = { id: "1", nome: "Ana", whatsapp: "5599991234567", observacao: null, avisado_em: null, criado_em: "2026-12-05T17:20:00Z" };
    expect(dataHoraAviso("2026-12-05T17:20:00Z")).toBe("05/12/2026 às 14:20");
    expect(detalhesAviso({ ...base, modelo_slug: "iphone-15-pro-max", linha: null, capacidade_gb: 1024 })).toEqual([
      { rotulo: "iPhone", valor: "iPhone 15" },
      { rotulo: "Versão", valor: "iPhone 15 Pro Max" },
      { rotulo: "Capacidade", valor: "1 TB" },
      { rotulo: "Pedido em", valor: "05/12/2026 às 14:20" },
    ]);
    expect(detalhesAviso({ ...base, modelo_slug: null, linha: "iPhone 13", capacidade_gb: null, observacao: " azul de preferência " }).map((d) => d.valor)).toEqual([
      "iPhone 13",
      "Qualquer uma",
      "Qualquer",
      "05/12/2026 às 14:20",
      "azul de preferência",
    ]);
    expect(rotuloAviso({ modelo_slug: "iphone-duo", linha: null, capacidade_gb: 2048 })).toBe("iPhone Duo · 2 TB");
  });
  it("sabe quando um aparelho atende ao pedido", () => {
    expect(avisoCombina({ modelo_slug: "iphone-14", linha: null, capacidade_gb: 128 }, ap14)).toBe(true);
    expect(avisoCombina({ modelo_slug: "iphone-14", linha: null, capacidade_gb: 256 }, ap14)).toBe(false);
    expect(avisoCombina({ modelo_slug: "iphone-14", linha: null, capacidade_gb: null }, ap14Pro)).toBe(false);
    expect(avisoCombina({ modelo_slug: null, linha: "iPhone 14", capacidade_gb: null }, ap14Pro)).toBe(true);
    expect(avisoCombina({ modelo_slug: null, linha: "iPhone 13", capacidade_gb: null }, ap14)).toBe(false);
  });
  it("mensagem pronta para o cliente, com o primeiro nome e o link", () => {
    expect(mensagemAviso({ nome: "  Ana  Souza ", modelo_slug: "iphone-14", linha: null, capacidade_gb: 128 }, "https://phoneitz.netlify.app/aparelho/x")).toBe(
      "Oi, Ana! Aqui é da PhoneItz. Chegou o iPhone 14 de 128 GB que você pediu para avisar: https://phoneitz.netlify.app/aparelho/x",
    );
  });
  it("lê a escolha do formulário e recusa modelo inventado", () => {
    expect(lerEscolhaModelo("iphone-15-pro")).toEqual({ modelo_slug: "iphone-15-pro", linha: null });
    expect(lerEscolhaModelo("linha:iPhone 14")).toEqual({ modelo_slug: null, linha: "iPhone 14" });
    expect(lerEscolhaModelo("linha:iPhone 99")).toBeNull();
    expect(lerEscolhaModelo("iphone-99")).toBeNull();
    expect(lerEscolhaModelo("")).toBeNull();
  });
});

describe("ordem dos códigos", () => {
  it("A01, A02 … A09, A10, A100", () => {
    expect(["A10", "A100", "A02", "a03", "A01", "A09"].sort(compararCodigo)).toEqual(["A01", "A02", "a03", "A09", "A10", "A100"]);
  });
});

describe("confira se continuam com você", () => {
  const agora = new Date("2026-12-11T12:00:00Z");
  const dias = (n: number) => new Date(agora.getTime() - n * 86_400_000).toISOString();
  it("só entra disponível conferido há mais de 5 dias", () => {
    expect(precisaConferir({ status: "disponivel", conferido_em: dias(4.9) }, agora)).toBe(false);
    expect(precisaConferir({ status: "disponivel", conferido_em: dias(5) }, agora)).toBe(false);
    expect(precisaConferir({ status: "disponivel", conferido_em: dias(5.1) }, agora)).toBe(true);
    expect(precisaConferir({ status: "disponivel", conferido_em: null }, agora)).toBe(true);
    expect(precisaConferir({ status: "reservado", conferido_em: dias(30) }, agora)).toBe(false);
  });
});

describe("preço antigo riscado", () => {
  it("só aparece se for maior que o atual e o aparelho estiver à venda", () => {
    expect(precoAntigo({ status: "disponivel", preco_centavos: 220000, preco_anterior_centavos: 239900 })).toBe(239900);
    expect(precoAntigo({ status: "disponivel", preco_centavos: 239900, preco_anterior_centavos: 239900 })).toBeNull();
    expect(precoAntigo({ status: "vendido", preco_centavos: 220000, preco_anterior_centavos: 239900 })).toBeNull();
    expect(precoAntigo({ status: "disponivel", preco_centavos: 220000 })).toBeNull();
  });
});

describe("aparelhos parecidos", () => {
  const item = (id: string, modelo_slug: string, linha: string, preco: number) => ({ id, modelo_slug, preco_centavos: preco, modelo: { linha } });
  it("mesmo modelo, depois mesma linha, depois preço mais perto; sem o próprio", () => {
    const atual = item("a", "iphone-15-pro", "iPhone 15", 399900);
    const lista = [
      atual,
      item("b", "iphone-14", "iPhone 14", 390000),
      item("c", "iphone-15", "iPhone 15", 330000),
      item("d", "iphone-15-pro", "iPhone 15", 410000),
      item("e", "iphone-13", "iPhone 13", 200000),
      item("f", "iphone-16", "iPhone 16", 420000),
    ];
    expect(aparelhosParecidos(atual, lista).map((x) => x.id)).toEqual(["d", "c", "b", "f"]);
    expect(aparelhosParecidos(atual, [atual])).toEqual([]);
  });
});
