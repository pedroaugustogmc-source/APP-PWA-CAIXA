import { StatusBadge } from './StatusBadge'
import { Button } from './Button'
import { IconCloudOff, IconEdit, IconTrash } from './icons'
import { formatBRL, formatDias } from '../lib/format'
import { custoTotalAparelho, diasEmEstoque, todayISO } from '../lib/calculations'
import type { Aparelho } from '../types/domain'

const CONDICAO_LABELS: Record<Aparelho['condicao'], string> = {
  novo: 'Lacrado',
  seminovo: 'Seminovo',
  vitrine: 'Vitrine',
  defeito: 'Com defeito',
}

interface Props {
  aparelho: Aparelho & { pendenteSync?: boolean; precoVenda?: number | null; custoNaVenda?: number | null }
  diasAlerta: number
  /** Situação na Loja online, quando o aparelho já foi enviado para lá (ex.: "Publicado", "Rascunho"). */
  naLoja?: string | null
  onAlterarStatus: (status: 'em_estoque' | 'reservado' | 'devolvido' | 'baixado' | 'perdido_danificado') => void
  /** Abre Nova Venda com este aparelho já no carrinho — é como "Vendido" vira venda de verdade, com preço, margem e lucro no dashboard. */
  onVender: () => void
  onEditar: () => void
  onExcluir: () => void
}

export function AparelhoCard({ aparelho, diasAlerta, naLoja, onAlterarStatus, onVender, onEditar, onExcluir }: Props) {
  const emEstoqueOuReservado = aparelho.status === 'em_estoque' || aparelho.status === 'reservado'
  const dias = emEstoqueOuReservado ? diasEmEstoque(aparelho.data_compra, todayISO()) : null
  const prazo = aparelho.dias_planejados
  const parado = emEstoqueOuReservado && dias !== null && dias > (prazo ?? diasAlerta)

  return (
    <li
      className={`rounded-3xl border bg-papel p-5 transition-colors hover:border-linha-forte ${
        parado ? 'border-stale/40 border-l-4' : 'border-linha'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-semibold text-slate-900">{aparelho.nome}</p>
          {(() => {
            // Só o que está preenchido, sem "·" sobrando quando falta modelo, cor ou capacidade.
            const partes = [aparelho.modelo, aparelho.cor, aparelho.capacidade_gb ? `${aparelho.capacidade_gb}GB` : null, CONDICAO_LABELS[aparelho.condicao]].filter(Boolean)
            return partes.length > 0 ? <p className="text-xs text-slate-500">{partes.join(' · ')}</p> : null
          })()}
          <p className="text-xs text-slate-400">
            IMEI {aparelho.imei ?? 'não informado'} · custo {formatBRL(custoTotalAparelho(aparelho))}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          {!aparelho.pendenteSync && (
            <div className="-mt-1 -mr-1 flex items-center gap-0.5">
              <button
                type="button"
                onClick={onEditar}
                aria-label="Editar aparelho"
                className="rounded-full p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
              >
                <IconEdit className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onExcluir}
                aria-label="Excluir aparelho"
                className="rounded-full p-1.5 text-slate-400 transition-colors hover:bg-loss/10 hover:text-loss"
              >
                <IconTrash className="h-4 w-4" />
              </button>
            </div>
          )}
          <StatusBadge status={aparelho.status} />
          {naLoja && (
            <span className="rounded-full border border-slate-200 px-2 py-0.5 text-[11px] font-medium whitespace-nowrap text-slate-600">
              Na Loja · {naLoja}
            </span>
          )}
          {aparelho.pendenteSync && (
            <span className="flex items-center gap-1 text-[11px] font-medium text-stale">
              <IconCloudOff className="h-3 w-3" /> aguardando envio
            </span>
          )}
        </div>
      </div>

      {dias !== null && (
        <div className="mt-3 border-t border-slate-100 pt-3 text-sm">
          <p className="text-xs text-slate-400">Dias em estoque</p>
          <p className={`font-medium tabular-nums ${parado ? 'text-stale' : ''}`}>
            {formatDias(dias)}
            {prazo ? ` de ${prazo}` : ''}
          </p>
        </div>
      )}

      {(aparelho.status === 'vendido' || aparelho.status === 'devolvido') && aparelho.precoVenda != null && (
        <div className="mt-3 border-t border-slate-100 pt-3 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-xs text-slate-400">Vendido por</p>
              <p className="font-medium tabular-nums text-profit">{formatBRL(aparelho.precoVenda)}</p>
            </div>
            {aparelho.status === 'vendido' &&
              (() => {
                const custo = aparelho.custoNaVenda ?? custoTotalAparelho(aparelho).toNumber()
                const lucro = Math.round((aparelho.precoVenda - custo) * 100) / 100
                const margem = aparelho.precoVenda > 0 ? (lucro / aparelho.precoVenda) * 100 : null
                return (
                  <div>
                    <p className="text-xs text-slate-400">Lucro</p>
                    <p className={`font-semibold tabular-nums ${lucro < 0 ? 'text-loss' : 'text-profit'}`}>
                      {formatBRL(lucro)}
                      {margem !== null && (
                        <span className="ml-1 text-xs font-medium text-slate-500">
                          ({margem.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%)
                        </span>
                      )}
                    </p>
                  </div>
                )
              })()}
          </div>
        </div>
      )}

      {parado && (
        <p className="mt-2 text-xs font-medium text-stale">
          Parado {prazo ? `, passou do prazo de ${prazo} dias` : `há mais de ${diasAlerta} dias`}
        </p>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        {emEstoqueOuReservado && (
          <>
            {aparelho.status === 'em_estoque' ? (
              <Button variant="secondary" size="sm" onClick={() => onAlterarStatus('reservado')}>
                Reservar
              </Button>
            ) : (
              <Button variant="secondary" size="sm" onClick={() => onAlterarStatus('em_estoque')}>
                Voltar ao estoque
              </Button>
            )}
            <Button variant="primary" size="sm" onClick={onVender}>
              Vendido
            </Button>
            <Button variant="danger" size="sm" onClick={() => onAlterarStatus('perdido_danificado')}>
              Perdido/danificado
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                confirm('Baixar sem registrar uma venda? Isso tira do estoque sem lançar preço, margem ou lucro.') &&
                onAlterarStatus('baixado')
              }
            >
              Baixa manual
            </Button>
          </>
        )}
        {aparelho.status === 'vendido' && (
          <Button variant="secondary" size="sm" onClick={() => onAlterarStatus('devolvido')}>
            Registrar devolução
          </Button>
        )}
        {(aparelho.status === 'baixado' || aparelho.status === 'devolvido' || aparelho.status === 'perdido_danificado') && (
          <Button variant="secondary" size="sm" onClick={() => onAlterarStatus('em_estoque')}>
            Desfazer (voltar ao estoque)
          </Button>
        )}
      </div>
    </li>
  )
}
