import type { Configuracoes } from "./tipos";

/**
 * Texto da página "Como comprar" quando o Pedro ainda não escreveu o dele no painel.
 * Cada passo é um parágrafo: a primeira linha é o título, o resto é a explicação.
 * Parágrafo de uma linha só aparece como texto comum, depois dos passos.
 */
export function textoComoComprarPadrao(config: Pick<Configuracoes, "whatsapp">): string {
  const contato = config.whatsapp
    ? 'Chame no WhatsApp\nNa página do aparelho, toque em “Chamar no WhatsApp”. A mensagem já vai pronta, com o modelo e o preço. É só enviar.'
    : 'Chame no Instagram\nNa página do aparelho, toque em “Chamar no Instagram” e me mande no direct qual aparelho você quer.';
  return [
    "Escolha o aparelho\nCada iPhone aqui tem fotos e vídeo dele mesmo. Na ficha estão a saúde da bateria, o estado e o que acompanha. O preço que aparece é o preço.",
    contato,
    "Combine a entrega\nA gente acerta o lugar e o horário aqui em Imperatriz. Na entrega você confere o aparelho com calma.",
    "Pague como preferir\nPix ou cartão de crédito em até 12x. No Pix vale o preço à vista. No cartão, a parcela que aparece na página já inclui a taxa da maquininha.",
    'Não achou o modelo que procura? Toque em “Me avise quando chegar” na página inicial e deixe seu WhatsApp. Quando chegar, a gente te chama.',
  ].join("\n\n");
}

/** O texto que vale no site: o do painel, ou o padrão se estiver vazio. */
export function textoComoComprar(config: Pick<Configuracoes, "whatsapp" | "texto_como_comprar">): string {
  return config.texto_como_comprar?.trim() || textoComoComprarPadrao(config);
}

/** Ao salvar: se o Pedro deixou o texto padrão sem mudar, guarda vazio, para o padrão continuar acompanhando o canal de contato. */
export function textoComoComprarParaSalvar(texto: string | null): string | null {
  if (!texto) return null;
  const limpo = (t: string) => t.replace(/\r\n/g, "\n").replace(/[ \t]+\n/g, "\n").trim();
  const padroes = [textoComoComprarPadrao({ whatsapp: "x" }), textoComoComprarPadrao({ whatsapp: null })].map(limpo);
  return padroes.includes(limpo(texto)) ? null : texto;
}
