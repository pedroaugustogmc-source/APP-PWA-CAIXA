import { useState } from 'react'
import { margemDaVenda, totalDaVenda } from '../../lib/vendaNumeros'
import { formatBRL, formatDate } from '../../lib/format'
import { toMoney } from '../../lib/money'
import type { FormaPagamento, VendaCompleta } from '../../types/domain'
import { Button } from '../Button'
import { ErrorMessage } from '../ErrorMessage'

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
}

export function VendaResumoCard({ venda, onCancelar, destacada = false }: Props) {
  const [cancelando, setCancelando] = useState(false)
  const [erroCancelar, setErroCancelar] = useState<string | null>(null)

  async function handleCancelar() {
    if (!confirm('Cancelar esta venda? O aparelho volta para o estoque (e para a Loja, se estava publicado) e a venda sai das contas. Não dá para desfazer.')) {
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

      <div className="mt-4 border-t border-linha pt-3">
        <Button variant="ghost" size="sm" className="text-alerta" onClick={handleCancelar} disabled={cancelando}>
          {cancelando ? 'Cancelando…' : 'Cancelar venda'}
        </Button>
        {erroCancelar && (
          <div className="mt-2">
            <ErrorMessage message={erroCancelar} />
          </div>
        )}
      </div>
    </li>
  )
}
