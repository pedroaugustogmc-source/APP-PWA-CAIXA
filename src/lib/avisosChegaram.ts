import { avisoCombina, mensagemAviso, mensagemContatoAviso } from '../loja/lib/avisos'

/**
 * "Me avise quando chegar" ligado ao estoque (pedido do Pedro, 23/12/2026):
 * quando um aparelho publicado na loja atende ao pedido de um cliente, o painel
 * mostra na hora, com a mensagem pronta e o link do aparelho na loja.
 */
export interface PedidoAviso {
  id: string
  nome: string
  criado_em: string
  observacao: string | null
  whatsapp: string
  modelo_slug: string | null
  linha: string | null
  capacidade_gb: number | null
  avisado_em: string | null
}

export interface AparelhoNaLoja {
  id: string
  codigo: string
  slug: string
  status: string
  modelo_slug: string
  capacidade_gb: number
  cor: string
  excluido_em?: string | null
}

export interface AvisoNaTela {
  pedido: PedidoAviso
  /** O aparelho à venda que atende, ou null se ainda não chegou. */
  chegou: AparelhoNaLoja | null
  mensagem: string
  link: string
}

export function avisosNaTela(
  pedidos: PedidoAviso[],
  aparelhos: AparelhoNaLoja[],
  linhaDoModelo: (slug: string) => string | undefined,
  origem: string,
): AvisoNaTela[] {
  const aVenda = aparelhos.filter((a) => a.status === 'disponivel' && !a.excluido_em)
  return pedidos
    .filter((p) => !p.avisado_em)
    .map((pedido) => {
      const chegou =
        aVenda.find((a) =>
          avisoCombina(pedido, { modelo_slug: a.modelo_slug, capacidade_gb: a.capacidade_gb, modelo: { linha: linhaDoModelo(a.modelo_slug) ?? '' } }),
        ) ?? null
      const texto = chegou ? mensagemAviso(pedido, `${origem}/loja/aparelho/${chegou.slug}?ref=whatsapp`) : mensagemContatoAviso(pedido)
      return { pedido, chegou, mensagem: texto, link: `https://wa.me/${pedido.whatsapp}?text=${encodeURIComponent(texto)}` }
    })
    .sort((a, b) => Number(!!b.chegou) - Number(!!a.chegou))
}

/* ---------- Reservado ou vendido: avisar quem tinha sido chamado ---------- */

export interface AvisoDeDesfecho {
  chave: string
  pedido: PedidoAviso & { avisado_em: string }
  aparelho: AparelhoNaLoja & { status: 'reservado' | 'vendido' }
  mensagem: string
  link: string
}

function primeiroNome(nome: string): string {
  return nome.trim().split(/\s+/)[0] ?? ''
}

/**
 * Quem o lojista avisou que o aparelho tinha chegado e, depois, o aparelho foi
 * reservado ou vendido para outra pessoa. A mensagem fica pronta para ele mandar.
 * Só conta quem foi avisado depois que o aparelho entrou no site.
 */
export function avisosDeDesfecho(
  pedidos: PedidoAviso[],
  aparelhos: (AparelhoNaLoja & { publicado_em?: string | null; reservado_em?: string | null; vendido_em?: string | null })[],
  linhaDoModelo: (slug: string) => string | undefined,
  nomeDoModelo: (slug: string) => string,
  rotuloCap: (gb: number) => string,
): AvisoDeDesfecho[] {
  const saida: AvisoDeDesfecho[] = []
  for (const a of aparelhos) {
    if ((a.status !== 'reservado' && a.status !== 'vendido') || a.excluido_em) continue
    const desde = a.publicado_em ? Date.parse(a.publicado_em) : 0
    const ate = Date.parse((a.status === 'vendido' ? a.vendido_em : a.reservado_em) ?? '') || Date.now()
    for (const p of pedidos) {
      if (!p.avisado_em) continue
      const quando = Date.parse(p.avisado_em)
      if (!(quando >= desde && quando <= ate)) continue
      if (!avisoCombina(p, { modelo_slug: a.modelo_slug, capacidade_gb: a.capacidade_gb, modelo: { linha: linhaDoModelo(a.modelo_slug) ?? '' } })) continue
      const oque = `${nomeDoModelo(a.modelo_slug)} de ${rotuloCap(a.capacidade_gb)}`
      const nome = primeiroNome(p.nome)
      const texto =
        a.status === 'reservado'
          ? `Oi, ${nome}! Passando pra avisar que o ${oque} que te mandei foi reservado por outro cliente. Se a reserva cair, te chamo na hora. Quer que eu te avise quando chegar outro?`
          : `Oi, ${nome}! O ${oque} que te mandei já foi vendido. Quer que eu te avise quando chegar outro parecido?`
      saida.push({
        chave: `${p.id}:${a.id}:${a.status}`,
        pedido: p as PedidoAviso & { avisado_em: string },
        aparelho: a as AparelhoNaLoja & { status: 'reservado' | 'vendido' },
        mensagem: texto,
        link: `https://wa.me/${p.whatsapp}?text=${encodeURIComponent(texto)}`,
      })
    }
  }
  return saida
}
