import { useState } from 'react'
import { margemDaVenda, totalDaVenda } from '../../lib/vendaNumeros'
import { formatBRL, formatDate } from '../../lib/format'
import { toMoney } from '../../lib/money'
import type { FormaPagamento, VendaCompleta } from '../../types/domain'
import { Button } from '../Button'
import { ErrorMessage } from '../ErrorMessage'
import { Link } from 'react-router-dom'
import { linkPedirAvaliacao, mensagemPedirAvaliacao } from '../../lib/avaliacaoGoogle'
import { copiarTexto } from '../../lib/copiar'
import { FormDevolucao, FotoDaEntrega, ResumoEntrega } from './PosVenda'
import type { FotoEntrega, VendaExtra } from '../../lib/vendaExtrasApi'

const FORMA_PAGAMENTO_LABELS: Record<FormaPagamento, string> = {
  dinheiro: 'Dinheiro',
  pix: 'Pix',
  cartao_debito: 'Cartão de débito',
  cartao_credito: 'Cartão de crédito',
  boleto: 'Boleto',
  financiamento: 'Financiamento',
  outro: 'Outro',
}

interface Props {
  venda: VendaCompleta
  onCancelar: (vendaId: string) => Promise<{ error: string | null }>
  /** Marcada por alguns segundos quando chega pela busca universal. */
  destacada?: boolean
  /** Link de avaliação no Google (Ajustes). undefined = quem vê não é o dono (sem o botão). */
  linkAvaliacao?: string | null
  /** Lote "vendas" (0060): checklist, desconto, foto da entrega e devolução. */
  extra?: VendaExtra
  fotos?: FotoEntrega[]
  urls?: Record<string, string>
  dono?: boolean
  aoMudarFotos?: () => void
  onDevolver?: (vendaId: string, e: { motivo: string; valor: number; destino: 'estoque' | 'separado' }) => Promise<{ error: string | null }>
}

export function VendaResumoCard({ venda, onCancelar, destacada = false, linkAvaliacao, extra, fotos = [], urls = {}, dono = false, aoMudarFotos, onDevolver }: Props) {
  const [cancelando, setCancelando] = useState(false)
  const [acoesAbertas, setAcoesAbertas] = useState(false)
  const [devolvendo, setDevolvendo] = useState(false)
  const [avisoAvaliacao, setAvisoAvaliacao] = useState<'sem-link' | 'copiado' | null>(null)
  const [erroCancelar, setErroCancelar] = useState<string | null>(null)

  async function handleCancelar() {
    if (!confirm('Cancelar esta venda? Use só para venda lançada por engano: ela é apagada, o aparelho volta para o estoque (e para a Loja, se estava publicado) e a venda sai das contas. Não dá para desfazer. Se o cliente devolveu, use "Registrar devolução" (a venda fica no histórico).')) {
      return
    }
    setCancelando(true)
    setErroCancelar(null)
    const { error } = await onCancelar(venda.id)
    setCancelando(false)
    if (error) setErroCancelar(error)
  }

  const margem = margemDaVenda(venda)
  const total = totalDaVenda(venda)

  const margemPositiva = !margem.margemVenda.isNegative()
  const aparelhoVendido = venda.itens.find((i) => i.aparelho)?.aparelho?.nome ?? null
  const dadosAvaliacao = linkAvaliacao ? { cliente: venda.cliente_nome, contato: venda.cliente_contato, aparelho: aparelhoVendido, link: linkAvaliacao } : null
  async function copiarAvaliacao() {
    if (!dadosAvaliacao) return
    const ok = await copiarTexto(mensagemPedirAvaliacao(dadosAvaliacao))
    setAvisoAvaliacao(ok ? 'copiado' : null)
  }

  return (
    <li
      id={`venda-${venda.id}`}
      data-venda-destacada={destacada ? '' : undefined}
      className={`scroll-mt-24 rounded-3xl border bg-papel p-5 transition-shadow duration-500 ${destacada ? 'border-grafite shadow-[0_0_0_3px_var(--color-terracota)]' : 'border-linha'}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[16px] font-semibold text-grafite">{venda.cliente_nome || 'Cliente não informado'}</p>
          <p className="mt-0.5 text-[13px] text-suave">{formatDate(venda.data_venda)}</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-[16px] font-semibold tabular-nums text-grafite">{formatBRL(total)}</p>
          <p className={`text-[13px] font-medium tabular-nums ${margemPositiva ? 'text-profit' : 'text-loss'}`}>lucro {formatBRL(margem.margemVenda)}</p>
        </div>
      </div>

      <ul className="mt-4 space-y-1 border-t border-linha pt-3 text-sm">
        {venda.itens.map((item) => (
          <li key={item.id} className="flex items-center justify-between gap-3 text-grafite">
            <span className="truncate">
              {item.quantidade > 1 ? `${item.quantidade}x ` : ''}
              {item.aparelho?.nome ?? item.acessorio?.nome ?? 'Item removido'}
            </span>
            <span className="shrink-0 tabular-nums">
              {formatBRL(toMoney(item.preco_unitario).times(item.quantidade))}
            </span>
          </li>
        ))}
      </ul>

      <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[12px] text-suave">
        {venda.pagamentos.map((p) => (
          <span key={p.id} className="rounded-full border border-linha px-2.5 py-0.5">
            {FORMA_PAGAMENTO_LABELS[p.forma]} · {formatBRL(p.valor)}
          </span>
        ))}
        {venda.tradeIn && (
          <span className="rounded-full border border-linha px-2.5 py-0.5">
            Troca: {venda.tradeIn.aparelho_recebido?.nome ?? 'aparelho'} · {formatBRL(venda.tradeIn.valor_avaliacao)}
          </span>
        )}
      </div>

      {!margem.bateComReceita && (
        <p className="mt-2 text-xs font-medium text-loss">
          Atenção: pagamentos e troca não batem com o total da venda.
        </p>
      )}

      {aoMudarFotos && (
        <div className="mt-3 space-y-2.5 border-t border-linha pt-3" data-pos-venda>
          <ResumoEntrega extra={extra} temAparelho={venda.itens.some((i) => i.aparelho_id)} />
          {acoesAbertas && <FotoDaEntrega vendaId={venda.id} fotos={fotos} urls={urls} dono={dono} aoMudar={aoMudarFotos} />}
        </div>
      )}

      {/* Visual limpo (pedido do Pedro, 30/12/2026): as ações de cada venda ficam guardadas em "Mais ações". */}
      {!acoesAbertas && (
        <div className="mt-3 flex justify-end border-t border-linha pt-2.5">
          <button
            type="button"
            onClick={() => setAcoesAbertas(true)}
            aria-expanded={false}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium text-suave hover:bg-vitrine hover:text-grafite"
            data-venda-mais
          >
            Mais ações
            <span aria-hidden="true" className="text-[15px] leading-none">⋯</span>
          </button>
        </div>
      )}

      {acoesAbertas && <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-linha pt-3" data-venda-acoes>
        {linkAvaliacao !== undefined &&
          (dadosAvaliacao ? (
            <>
              <a
                href={linkPedirAvaliacao(dadosAvaliacao)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-9 items-center rounded-full border border-linha px-3.5 text-[13.5px] font-medium text-grafite hover:border-linha-forte"
                data-pedir-avaliacao
              >
                Pedir avaliação no Google
              </a>
              <button type="button" onClick={() => void copiarAvaliacao()} className="text-[13px] font-medium text-suave underline underline-offset-2" data-copiar-avaliacao>
                {avisoAvaliacao === 'copiado' ? 'Mensagem copiada' : 'Copiar mensagem'}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setAvisoAvaliacao('sem-link')}
              className="inline-flex min-h-9 items-center rounded-full border border-linha px-3.5 text-[13.5px] font-medium text-grafite"
              data-pedir-avaliacao
            >
              Pedir avaliação no Google
            </button>
          ))}
        {dono && onDevolver && !devolvendo && (
          <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setDevolvendo(true)} data-registrar-devolucao>
            Registrar devolução
          </Button>
        )}
        <Button variant="ghost" size="sm" className={`${dono && onDevolver && !devolvendo ? '' : 'ml-auto '}text-alerta`} onClick={handleCancelar} disabled={cancelando}>
          {cancelando ? 'Cancelando…' : 'Cancelar venda'}
        </Button>
        {devolvendo && onDevolver && (
          <FormDevolucao
            total={total}
            aoFechar={() => setDevolvendo(false)}
            aoConfirmar={async (e) => {
              const r = await onDevolver(venda.id, e)
              if (!r.error) setDevolvendo(false)
              return r
            }}
          />
        )}
        {avisoAvaliacao === 'sem-link' && (
          <p className="w-full text-[13px] text-suave" data-avaliacao-sem-link>
            Falta o link da avaliação.{' '}
            <Link to="/config#avaliacao" className="font-medium text-grafite underline underline-offset-2">
              Colocar em Ajustes
            </Link>
          </p>
        )}
        {erroCancelar && (
          <div className="mt-2 w-full">
            <ErrorMessage message={erroCancelar} />
          </div>
        )}
        <button type="button" onClick={() => setAcoesAbertas(false)} className="w-full pt-1 text-right text-[13px] font-medium text-suave underline underline-offset-2" data-venda-menos>
          Fechar
        </button>
      </div>}
    </li>
  )
}
