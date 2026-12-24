// Leitura da loja a partir do banco do app PHONEITZ (plataforma unida).
// O painel do Pedro grava nas tabelas vitrine_*; o site só lê o que está publicado,
// de loja com a vitrine ligada (as regras do banco garantem isso para a chave pública).
// As funções de conversão são puras e testadas em tests/sistema-fonte.test.ts.

import { ordenarFotos } from "./aparelho";
import { CONFIG_VAZIA, type AparelhoCompleto, type Configuracoes, type Foto, type Modelo, type Peca } from "./tipos";

/** Colunas que o site lê de cada aparelho da vitrine, com o modelo e as fotos. */
export const CAMPOS_VITRINE =
  "id, loja_id, codigo, slug, modelo_slug, capacidade_gb, cor, condicao, estado, detalhe_estado, bateria_saude, bateria_ciclos, pecas, face_id_ok, face_id_detalhe, versao, chip, imei_consultado, imei_consultado_em, foto_caixa_ok, acompanha, garantia_texto, preco_centavos, preco_mudou_em, preco_anterior_centavos, video_caminho, video_capa, video_miniatura, video_largura, video_altura, video_duracao, status, publicado_em, reservado_em, vendido_em, conferido_em, excluido_em, criado_em, atualizado_em, modelo:vitrine_modelos(*), fotos:vitrine_fotos(id, vitrine_aparelho_id, ordem, caminho_miniatura, caminho_media, caminho_grande, largura, altura)";

export interface LojaVitrine {
  loja_id: string;
  slug: string;
  nome_publico: string;
  cidade: string | null;
  ativa: boolean;
  whatsapp: string | null;
  mensagem_padrao: string | null;
  instagram: string | null;
  taxas_bp: (number | null)[];
  garantia_padrao: string | null;
  texto_como_comprar: string | null;
  texto_garantia_trocas: string | null;
  mostrar_vendidos: boolean;
  aviso_topo: string | null;
  marca_nas_fotos: boolean;
}

/** Ajustes da vitrine (do painel) no formato que o site já usa. Sem loja no ar, o site fica com o básico. */
export function configDaLoja(loja: LojaVitrine | null): Configuracoes {
  if (!loja) return { ...CONFIG_VAZIA };
  const taxas = Array.from({ length: 12 }, (_, i) => {
    const t = loja.taxas_bp?.[i];
    return typeof t === "number" && Number.isFinite(t) ? t : null;
  });
  return {
    ...CONFIG_VAZIA,
    whatsapp: loja.whatsapp,
    mensagem_padrao: loja.mensagem_padrao,
    instagram: loja.instagram ?? CONFIG_VAZIA.instagram,
    taxas_bp: taxas,
    // Regra do Pedro: a loja não oferece garantia, e o site não escreve nada sobre isso.
    garantia_padrao: null,
    texto_como_comprar: loja.texto_como_comprar,
    texto_garantia_trocas: loja.texto_garantia_trocas,
    mostrar_vendidos: loja.mostrar_vendidos,
    aviso_topo: loja.aviso_topo,
    marca_nas_fotos: loja.marca_nas_fotos,
  };
}

function lerPecas(valor: unknown): Peca[] {
  if (!Array.isArray(valor)) return [];
  return valor.filter((p): p is Peca => !!p && typeof p === "object" && typeof (p as Peca).peca === "string" && typeof (p as Peca).status === "string");
}

/** Um aparelho da vitrine no formato do site. Devolve null se faltar o modelo (linha incompleta). */
export function aparelhoDaVitrine(linha: Record<string, unknown>): AparelhoCompleto | null {
  const modelo = linha.modelo as Modelo | null | undefined;
  if (!modelo || typeof modelo.slug !== "string") return null;
  const fotos: Foto[] = (Array.isArray(linha.fotos) ? (linha.fotos as Record<string, unknown>[]) : []).map((f) => ({
    id: String(f.id),
    aparelho_id: String(f.vitrine_aparelho_id),
    ordem: Number(f.ordem ?? 0),
    caminho_miniatura: String(f.caminho_miniatura),
    caminho_media: String(f.caminho_media),
    caminho_grande: String(f.caminho_grande),
    largura: Number(f.largura),
    altura: Number(f.altura),
  }));
  const { loja_id: _loja, modelo: _m, fotos: _f, ...resto } = linha;
  void _loja;
  void _m;
  void _f;
  const a = resto as unknown as AparelhoCompleto;
  return {
    ...a,
    acompanha: Array.isArray(a.acompanha) ? a.acompanha : [],
    pecas: lerPecas(a.pecas),
    // Mesma regra: nenhum texto de garantia chega ao cliente.
    garantia_texto: null,
    video_duracao: a.video_duracao === null || a.video_duracao === undefined ? null : Number(a.video_duracao),
    modelo,
    fotos: ordenarFotos(fotos),
  };
}

export function aparelhosDaVitrine(linhas: Record<string, unknown>[] | null | undefined): AparelhoCompleto[] {
  return (linhas ?? []).map(aparelhoDaVitrine).filter((a): a is AparelhoCompleto => a !== null);
}
