export type Status = "rascunho" | "disponivel" | "reservado" | "vendido";
export type Condicao = "seminovo" | "lacrado";
export type Estado = "impecavel" | "marcas_leves" | "marcas_visiveis";
export type Versao = "brasil" | "importado";
export type Chip = "fisico_esim" | "so_esim";
export type Acompanha = "caixa" | "cabo" | "pelicula" | "recibo";

export type PecaNome = "tela" | "bateria" | "camera_traseira" | "camera_frontal" | "tampa_traseira" | "alto_falante" | "outra";

export type PecaStatus = "original" | "nao_original" | "usada" | "desconhecida";

export interface Peca {
  peca: PecaNome;
  status: PecaStatus;
  nota?: string;
}

export interface Modelo {
  slug: string;
  nome: string;
  linha: string;
  ordem: number;
  ativo: boolean;
}

export interface Foto {
  id: string;
  aparelho_id: string;
  ordem: number;
  caminho_miniatura: string;
  caminho_media: string;
  caminho_grande: string;
  largura: number;
  altura: number;
}

export interface Aparelho {
  id: string;
  codigo: string;
  slug: string;
  modelo_slug: string;
  capacidade_gb: number;
  cor: string;
  condicao: Condicao;
  estado: Estado | null;
  detalhe_estado: string | null;
  bateria_saude: number | null;
  bateria_ciclos: number | null;
  pecas: Peca[];
  face_id_ok: boolean | null;
  face_id_detalhe: string | null;
  versao: Versao | null;
  chip: Chip | null;
  imei_consultado: boolean;
  imei_consultado_em: string | null;
  foto_caixa_ok: boolean;
  acompanha: Acompanha[];
  garantia_texto: string | null;
  preco_centavos: number | null;
  /** Vídeo opcional: sem vídeo, todos ficam null e o site não mostra nada. */
  video_caminho: string | null;
  video_capa: string | null;
  video_miniatura: string | null;
  video_largura: number | null;
  video_altura: number | null;
  video_duracao: number | null;
  status: Status;
  publicado_em: string | null;
  reservado_em: string | null;
  vendido_em: string | null;
  conferido_em: string | null;
  /** Quando o preço mudou pela última vez (só no painel). */
  preco_mudou_em?: string | null;
  /** Preço antes da última baixa, para o "de R$ X" riscado. O banco só guarda quando é verdade. */
  preco_anterior_centavos?: number | null;
  excluido_em: string | null;
  criado_em: string;
  atualizado_em: string;
}

export interface AparelhoPrivado {
  aparelho_id: string;
  custo_centavos: number | null;
  /** Por quanto foi vendido (só quando o status é vendido). */
  vendido_centavos: number | null;
  imei: string | null;
  numero_serie: string | null;
  origem: "marketplace" | "troca" | "fornecedor" | "consignado" | "outro" | null;
  consignado: boolean;
  consignado_dono: string | null;
  observacao: string | null;
  /** Ligação com o sistema de gestão (só quando o aparelho veio de lá). */
  sistema_id?: string | null;
  sistema_status?: string | null;
}

/** Aparelho já com o modelo e as fotos, pronto para mostrar. */
export interface AparelhoCompleto extends Aparelho {
  modelo: Modelo;
  fotos: Foto[];
}

export interface Configuracoes {
  whatsapp: string | null;
  mensagem_padrao: string | null;
  instagram: string | null;
  taxas_bp: (number | null)[];
  garantia_padrao: string | null;
  texto_como_comprar: string | null;
  texto_garantia_trocas: string | null;
  vendedor_nome: string | null;
  vendedor_documento: string | null;
  vendedor_endereco: string | null;
  vendedor_email: string | null;
  mostrar_vendidos: boolean;
  aviso_topo: string | null;
  marca_nas_fotos: boolean;
}

export const CONFIG_VAZIA: Configuracoes = {
  whatsapp: null,
  mensagem_padrao: null,
  instagram: "phoneitz_",
  taxas_bp: Array(12).fill(null),
  garantia_padrao: null,
  texto_como_comprar: null,
  texto_garantia_trocas: null,
  vendedor_nome: null,
  vendedor_documento: null,
  vendedor_endereco: null,
  vendedor_email: null,
  mostrar_vendidos: false,
  aviso_topo: null,
  marca_nas_fotos: true,
};
