import { Link } from 'react-router-dom'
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
  /** Conferência de compra (só o dono recebe; null esconde). */
  conferencia?: 'concluida' | 'aberta' | 'nenhuma' | null
}

export function AparelhoCard({ aparelho, diasAlerta, naLoja, onAlterarStatus, onVender, onEditar, onExcluir, conferencia = null }: Props) {
  const emEstoqueOuReservado = aparelho.status === 'em_estoque' || aparelho.status === 'reservado'
  const dias = emEstoqueOuReservado ? diasEmEstoque(aparelho.data_compra, todayISO()) : null
  const prazo = aparelho.dias_planejados
  const parado = emEstoqueOuReservado && dias !== null && dias > (prazo ?? diasAlerta)

  const custo = custoTotalAparelho(aparelho)

  return (
    <li className="rounded-3xl border border-linha bg-papel p-5 transition-colors hover:border-linha-forte">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[16px] font-semibold text-grafite">{aparelho.nome}</p>
          {(() => {
            // Só o que está preenchido, sem "·" sobrando quando falta modelo, cor ou capacidade.
            const partes = [aparelho.modelo, aparelho.cor, aparelho.capacidade_gb ? `${aparelho.capacidade_gb}GB` : null, CONDICAO_LABELS[aparelho.condicao]].filter(Boolean)
            return partes.length > 0 ? <p className="mt-0.5 text-[13px] text-suave">{partes.join(' · ')}</p> : null
          })()}
        </div>
        {!aparelho.pendenteSync && (
          <div className="-mt-1 -mr-1.5 flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              onClick={onEditar}
              aria-label="Editar aparelho"
              className="grid size-9 place-items-center rounded-full text-suave transition-colors hover:bg-grafite/5 hover:text-grafite"
            >
              <IconEdit className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onExcluir}
              aria-label="Excluir aparelho"
              className="grid size-9 place-items-center rounded-full text-suave transition-colors hover:bg-loss/10 hover:text-loss"
            >
              <IconTrash className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <StatusBadge status={aparelho.status} />
        {naLoja && (
          <span className="rounded-full border border-linha px-2.5 py-0.5 text-[11.5px] font-medium whitespace-nowrap text-suave">Na Loja · {naLoja}</span>
        )}
        {parado && (
          <span className="rounded-full bg-stale/10 px-2.5 py-0.5 text-[11.5px] font-medium whitespace-nowrap text-stale">
            Parado{prazo ? `, passou do prazo de ${prazo} dias` : ` há mais de ${diasAlerta} dias`}
          </span>
        )}
        {conferencia && !aparelho.pendenteSync && (conferencia !== 'nenhuma' || emEstoqueOuReservado) && (
          <Link
            to={`/estoque/aparelhos/${aparelho.id}/conferencia`}
            data-etiqueta-conferencia={conferencia}
            className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-medium whitespace-nowrap transition-colors ${
              conferencia === 'concluida'
                ? 'bg-ok/10 text-ok hover:bg-ok/15'
                : conferencia === 'aberta'
                  ? 'border border-alerta/30 text-alerta hover:border-alerta'
                  : 'border border-linha-forte text-grafite hover:border-grafite'
            }`}
          >
            {conferencia === 'concluida' ? 'Conferido ✓' : conferencia === 'aberta' ? 'Conferência em aberto' : 'Conferir compra'}
          </Link>
        )}
        {aparelho.pendenteSync && (
          <span className="flex items-center gap-1 text-[11.5px] font-medium text-stale">
            <IconCloudOff className="h-3 w-3" /> aguardando envio
          </span>
        )}
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-linha pt-4 text-sm">
        <div>
          <dt className="text-[12px] text-suave">Custo</dt>
          <dd className="font-medium tabular-nums text-grafite">{formatBRL(custo)}</dd>
        </div>
        {dias !== null ? (
          <div>
            <dt className="text-[12px] text-suave">Dias em estoque</dt>
            <dd className={`font-medium tabular-nums ${parado ? 'text-stale' : 'text-grafite'}`}>
              {formatDias(dias)}
              {prazo ? ` de ${prazo}` : ''}
            </dd>
          </div>
        ) : (aparelho.status === 'vendido' || aparelho.status === 'devolvido') && aparelho.precoVenda != null ? (
          <div>
            <dt className="text-[12px] text-suave">Vendido por</dt>
            <dd className="font-medium tabular-nums text-profit">{formatBRL(aparelho.precoVenda)}</dd>
          </div>
        ) : (
          <div />
        )}
        {aparelho.status === 'vendido' &&
          aparelho.precoVenda != null &&
          (() => {
            const custoVenda = aparelho.custoNaVenda ?? custo.toNumber()
            const lucro = Math.round((aparelho.precoVenda - custoVenda) * 100) / 100
            const margem = aparelho.precoVenda > 0 ? (lucro / aparelho.precoVenda) * 100 : null
            return (
              <div>
                <dt className="text-[12px] text-suave">Lucro</dt>
                <dd className={`font-semibold tabular-nums ${lucro < 0 ? 'text-loss' : 'text-profit'}`}>
                  {formatBRL(lucro)}
                  {margem !== null && (
                    <span className="ml-1 text-xs font-medium text-suave">({margem.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%)</span>
                  )}
                </dd>
              </div>
            )
          })()}
        <div className={aparelho.status === 'vendido' && aparelho.precoVenda != null ? '' : 'col-span-2'}>
          <dt className="text-[12px] text-suave">IMEI</dt>
          <dd className="tabular-nums text-grafite">{aparelho.imei ?? 'não informado'}</dd>
        </div>
      </dl>

      {emEstoqueOuReservado && (
        <div className="mt-4 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            {aparelho.status === 'em_estoque' ? (
              <Button variant="secondary" size="sm" className="w-full" onClick={() => onAlterarStatus('reservado')}>
                Reservar
              </Button>
            ) : (
              <Button variant="secondary" size="sm" className="w-full" onClick={() => onAlterarStatus('em_estoque')}>
                Voltar ao estoque
              </Button>
            )}
            <Button variant="primary" size="sm" className="w-full" onClick={onVender}>
              Vendido
            </Button>
          </div>
          <div className="flex flex-wrap gap-x-1">
            <Button variant="ghost" size="sm" className="text-alerta" onClick={() => onAlterarStatus('perdido_danificado')}>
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
          </div>
        </div>
      )}
      {!emEstoqueOuReservado && (
        <div className="mt-4 flex flex-wrap gap-2">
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
      )}
    </li>
  )
}
