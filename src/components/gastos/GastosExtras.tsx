import { useState, type ReactNode } from 'react'
import { formatBRL, formatDate } from '../../lib/format'
import { categoriaDoGasto, nomeMes, rotuloForma, type MesRef } from '../../lib/gastos'
import type { BarraMes, Disparo, FixoParaRevisar, LinhaPagoA, LucroRealVenda } from '../../lib/gastosPlano'
import type { ContaPagar } from '../../types/domain'

// Partes da tela de Gastos da segunda leva (pedido do Pedro, 30/12/2026), no mesmo padrão das outras:
// cartão creme, título curto, número grande à direita, ação discreta.

type Moeda = (t: string) => string

export function Secao({ titulo, acao, children, dado }: { titulo: string; acao?: ReactNode; children: ReactNode; dado?: string }) {
  return (
    <section className="rounded-3xl border border-linha bg-papel p-5" aria-label={titulo} data-gastos-secao={dado}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="text-[16px] font-medium text-grafite">{titulo}</h3>
        {acao}
      </div>
      {children}
    </section>
  )
}

const botaoLinha = 'inline-flex h-9 items-center rounded-full border border-linha-forte bg-papel px-3.5 text-[13px] font-medium text-grafite hover:border-grafite disabled:opacity-50'

/* ---------- Próximas cobranças ---------- */

export function ProximasCobrancas({ contas, hoje, moeda, onPagar }: { contas: ContaPagar[]; hoje: string; moeda: Moeda; onPagar: (c: ContaPagar) => void }) {
  const total = contas.reduce((t, c) => t + Math.round(Number(c.valor) * 100), 0) / 100
  return (
    <Secao titulo="Próximas cobranças" dado="proximas" acao={<span className="text-[14.5px] font-semibold tabular-nums text-grafite">{moeda(formatBRL(total))}</span>}>
      <ul className="divide-y divide-linha overflow-hidden rounded-2xl border border-linha" data-gastos-proximas>
        {contas.map((c) => {
          const atrasada = c.data_vencimento < hoje
          const ehHoje = c.data_vencimento === hoje
          return (
            <li key={c.id} className="flex items-start justify-between gap-3 bg-papel px-4 py-3" data-gastos-proxima={c.id}>
              <span className="min-w-0 flex-1">
                <span className="block text-[14.5px] font-medium leading-snug text-grafite">{c.descricao}</span>
                <span className={`mt-0.5 block text-[12.5px] ${atrasada ? 'font-medium text-loss' : 'text-suave'}`}>
                  {atrasada ? `Venceu em ${formatDate(c.data_vencimento)}` : ehHoje ? 'Hoje' : formatDate(c.data_vencimento)}
                  {c.cobranca_automatica ? ' · cobrado sozinho' : ''}
                  {c.recorrente ? ' · todo mês' : ''}
                  {c.parcela_total ? ` · parcela ${c.parcela_numero} de ${c.parcela_total}` : ''}
                </span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1.5">
                <span className="text-[14.5px] font-semibold tabular-nums text-grafite">{moeda(formatBRL(c.valor))}</span>
                {(atrasada || ehHoje || !c.cobranca_automatica) && (
                  <button type="button" onClick={() => onPagar(c)} className="inline-flex h-8 items-center rounded-full border border-linha-forte bg-papel px-3 text-[12.5px] font-medium text-grafite hover:border-grafite" data-gastos-pagar={c.id}>
                    Paguei
                  </button>
                )}
              </span>
            </li>
          )
        })}
      </ul>
      <p className="mt-2 text-[12.5px] text-suave">Parcelas, fixos e o que vai ser cobrado nos próximos 45 dias. Quando pagar, entra nos gastos do dia.</p>
    </Secao>
  )
}

/* ---------- Avisos: gasto que disparou e fixos para revisar ---------- */

export function GastosDisparados({ itens, moeda }: { itens: Disparo[]; moeda: Moeda }) {
  if (itens.length === 0) return null
  return (
    <ul className="space-y-2" data-gastos-disparos>
      {itens.map((d) => (
        <li key={d.categoria} className="rounded-2xl border border-stale/30 bg-stale/10 px-4 py-3 text-[14px]">
          <span className="font-medium text-grafite">{d.categoria} disparou</span>{' '}
          <span className="text-suave">
            {moeda(formatBRL(d.total))} no mês, {Math.round(d.acima * 100)}% acima da média dos últimos meses ({moeda(formatBRL(d.media))}).
          </span>
        </li>
      ))}
    </ul>
  )
}

export function RevisaoDosFixos({ itens, moeda, onAindaUso, onParar }: { itens: FixoParaRevisar[]; moeda: Moeda; onAindaUso: (f: FixoParaRevisar) => void; onParar: (f: FixoParaRevisar) => void }) {
  if (itens.length === 0) return null
  return (
    <Secao titulo="Ainda usa?" dado="revisao">
      <p className="-mt-1 mb-3 text-[13px] text-suave">A cada 3 meses, confira os gastos que repetem todo mês. O que não usa mais é dinheiro saindo à toa.</p>
      <ul className="space-y-2.5" data-gastos-revisao>
        {itens.map((f) => (
          <li key={f.serieId} className="rounded-2xl border border-linha px-4 py-3" data-gastos-fixo={f.serieId}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate text-[14.5px] font-medium text-grafite">{f.descricao}</span>
              <span className="shrink-0 text-[14.5px] font-semibold tabular-nums text-grafite">{moeda(formatBRL(f.valor))}/mês</span>
            </div>
            <p className="mt-0.5 text-[12.5px] text-suave">
              {f.categoria} · desde {formatDate(f.desde)} · {moeda(formatBRL(f.ultimos3))} nos últimos 3 meses
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" onClick={() => onAindaUso(f)} className={botaoLinha} data-gastos-fixo-uso>
                Ainda uso
              </button>
              <button type="button" onClick={() => onParar(f)} className="inline-flex h-9 items-center rounded-full px-3 text-[13px] font-medium text-loss hover:bg-loss/10" data-gastos-fixo-parar>
                Não uso mais
              </button>
            </div>
          </li>
        ))}
      </ul>
    </Secao>
  )
}

/* ---------- Onde mais gasta ---------- */

export function OndeMaisGasta({ linhas, total, moeda }: { linhas: LinhaPagoA[]; total: number; moeda: Moeda }) {
  if (linhas.length === 0) return null
  return (
    <Secao titulo="Onde mais gasta" dado="onde">
      <ol className="space-y-2.5" data-gastos-onde>
        {linhas.map((l, i) => (
          <li key={l.nome} className="flex items-center gap-3">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-vitrine text-[12.5px] font-semibold tabular-nums text-suave">{i + 1}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14.5px] font-medium text-grafite">{l.nome}</span>
              <span className="block text-[12.5px] text-suave">
                {l.vezes} {l.vezes === 1 ? 'vez' : 'vezes'}
                {total > 0 ? ` · ${Math.round((l.total / total) * 100)}% do mês` : ''}
              </span>
            </span>
            <span className="shrink-0 text-[14.5px] font-semibold tabular-nums text-grafite">{moeda(formatBRL(l.total))}</span>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-[12.5px] text-suave">Preencha "Para quem" ao lançar para o ranking juntar certo (posto, gráfica, contador).</p>
    </Secao>
  )
}

/* ---------- Últimos 12 meses ---------- */

export function Grafico12Meses({ barras, mes, moeda, onEscolher }: { barras: BarraMes[]; mes: MesRef; moeda: Moeda; onEscolher: (m: MesRef) => void }) {
  const maior = Math.max(1, ...barras.map((b) => b.total))
  const comGasto = barras.filter((b) => b.total > 0)
  const media = comGasto.length ? comGasto.reduce((t, b) => t + b.total, 0) / comGasto.length : 0
  return (
    <Secao titulo="Últimos 12 meses" dado="12meses" acao={media > 0 ? <span className="text-[12.5px] text-suave">média {moeda(formatBRL(Math.round(media * 100) / 100))}</span> : undefined}>
      <div className="flex h-36 items-end gap-1.5" data-gastos-grafico role="list" aria-label="Gastos por mês">
        {barras.map((b) => {
          const ativo = b.chave === `${mes.ano}-${String(mes.mes).padStart(2, '0')}`
          return (
            <button
              key={b.chave}
              type="button"
              role="listitem"
              onClick={() => onEscolher(b.mes)}
              className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
              aria-label={`${nomeMes(b.mes)}: ${moeda(formatBRL(b.total))}`}
              data-gastos-barra={b.chave}
            >
              <span className={`w-full rounded-t-md transition-colors ${ativo ? 'bg-grafite' : 'bg-grafite/20 group-hover:bg-grafite/40'}`} style={{ height: `${Math.max(b.total > 0 ? 4 : 1, (b.total / maior) * 100)}%` }} />
              <span className={`text-[10.5px] capitalize ${ativo ? 'font-semibold text-grafite' : 'text-suave'}`}>{b.rotulo}</span>
            </button>
          )
        })}
      </div>
    </Secao>
  )
}

/* ---------- Lucro real por iPhone ---------- */

export function LucroRealPorIphone({ linhas, moeda }: { linhas: LucroRealVenda[]; moeda: Moeda }) {
  const [todas, setTodas] = useState(false)
  if (linhas.length === 0) return null
  const visiveis = todas ? linhas : linhas.slice(0, 4)
  const media = linhas.reduce((t, l) => t + l.lucroReal, 0) / linhas.length
  return (
    <Secao titulo="Lucro real por iPhone" dado="lucro-real" acao={<span className={`text-[14.5px] font-semibold tabular-nums ${media >= 0 ? 'text-profit' : 'text-loss'}`}>{moeda(formatBRL(Math.round(media * 100) / 100))} em média</span>}>
      <p className="-mt-1 mb-3 text-[13px] text-suave">O lucro de cada venda menos a parte dela nos gastos do mês ({moeda(formatBRL(linhas[0]!.parteDosGastos))} por venda).</p>
      <ul className="divide-y divide-linha overflow-hidden rounded-2xl border border-linha" data-gastos-lucro-real>
        {visiveis.map((l) => (
          <li key={l.id} className="flex items-center justify-between gap-3 bg-papel px-4 py-3">
            <span className="min-w-0">
              <span className="block truncate text-[14.5px] font-medium text-grafite">{l.titulo}</span>
              <span className="block text-[12.5px] text-suave">
                {formatDate(l.data)} · lucro da venda {moeda(formatBRL(l.lucro))}
              </span>
            </span>
            <span className={`shrink-0 text-[14.5px] font-semibold tabular-nums ${l.lucroReal >= 0 ? 'text-grafite' : 'text-loss'}`}>{moeda(formatBRL(l.lucroReal))}</span>
          </li>
        ))}
      </ul>
      {linhas.length > 4 && (
        <button type="button" onClick={() => setTodas(!todas)} className="mt-2 text-[13px] font-medium text-grafite underline underline-offset-2">
          {todas ? 'Mostrar menos' : `Ver as ${linhas.length} vendas`}
        </button>
      )}
    </Secao>
  )
}

/* ---------- Cartão da loja e fechamento ---------- */

export function CartaoEFechamento({
  cartao,
  onSalvarCartao,
  onPdf,
  gerando,
  semComprovante,
  mesNome,
}: {
  cartao: { fecha: number; vence: number } | null
  onSalvarCartao: (fecha: number | null, vence: number | null) => Promise<boolean>
  onPdf: () => void
  gerando: boolean
  semComprovante: ContaPagar[]
  mesNome: string
}) {
  const [editando, setEditando] = useState(false)
  const [fecha, setFecha] = useState(cartao ? String(cartao.fecha) : '')
  const [vence, setVence] = useState(cartao ? String(cartao.vence) : '')
  const [erro, setErro] = useState<string | null>(null)
  const f = Number(fecha)
  const v = Number(vence)
  const valido = Number.isInteger(f) && Number.isInteger(v) && f >= 1 && f <= 31 && v >= 1 && v <= 31
  return (
    <Secao titulo="Fechamento e cartão" dado="fechamento">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-linha px-4 py-3">
          <span className="min-w-0">
            <span className="block text-[14.5px] font-medium text-grafite">Fechamento de {mesNome} em PDF</span>
            <span className="block text-[12.5px] text-suave">
              Para o contador: cada gasto, categoria, forma de pagamento e se tem comprovante.
              {semComprovante.length > 0 ? ` ${semComprovante.length} sem comprovante.` : ''}
            </span>
          </span>
          <button type="button" onClick={onPdf} disabled={gerando} className={botaoLinha} data-gastos-pdf>
            {gerando ? 'Gerando…' : 'Baixar PDF'}
          </button>
        </div>

        <div className="rounded-2xl border border-linha px-4 py-3" data-gastos-cartao>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="min-w-0">
              <span className="block text-[14.5px] font-medium text-grafite">Cartão de crédito da loja</span>
              <span className="block text-[12.5px] text-suave">
                {cartao ? `Fecha dia ${cartao.fecha}, vence dia ${cartao.vence}. Compra no crédito sai do caixa no dia da fatura.` : 'Informe para o caixa descontar a compra no crédito no dia da fatura, não no dia da compra.'}
              </span>
            </span>
            {!editando && (
              <button type="button" onClick={() => setEditando(true)} className={botaoLinha} data-gastos-cartao-editar>
                {cartao ? 'Mudar' : 'Informar'}
              </button>
            )}
          </div>
          {editando && (
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-vitrine p-2.5 text-[13px] text-suave">
              <label className="flex items-center gap-1.5">
                Fecha dia
                <input type="number" inputMode="numeric" min={1} max={31} value={fecha} onChange={(e) => setFecha(e.target.value)} style={{ outline: 'none' }} className="h-10 w-16 rounded-xl border border-linha-forte bg-papel px-2 text-center text-[15px] tabular-nums text-grafite focus:border-grafite" data-gastos-cartao-fecha />
              </label>
              <label className="flex items-center gap-1.5">
                vence dia
                <input type="number" inputMode="numeric" min={1} max={31} value={vence} onChange={(e) => setVence(e.target.value)} style={{ outline: 'none' }} className="h-10 w-16 rounded-xl border border-linha-forte bg-papel px-2 text-center text-[15px] tabular-nums text-grafite focus:border-grafite" data-gastos-cartao-vence />
              </label>
              <button
                type="button"
                disabled={!valido}
                onClick={async () => {
                  setErro(null)
                  if (await onSalvarCartao(f, v)) setEditando(false)
                  else setErro('Não consegui salvar. Tente de novo.')
                }}
                className="h-10 rounded-full bg-grafite px-4 text-[13.5px] font-medium text-creme disabled:opacity-50"
                data-gastos-cartao-salvar
              >
                Salvar
              </button>
              {cartao && (
                <button
                  type="button"
                  onClick={async () => {
                    if (await onSalvarCartao(null, null)) {
                      setFecha('')
                      setVence('')
                      setEditando(false)
                    }
                  }}
                  className="h-10 rounded-full px-3 text-[13.5px] font-medium text-loss"
                >
                  Tirar
                </button>
              )}
              <button type="button" onClick={() => setEditando(false)} className="h-10 rounded-full px-3 text-[13.5px] font-medium text-suave">
                Fechar
              </button>
              {!valido && (fecha || vence) && <span className="w-full text-[12.5px] text-loss">Os dias vão de 1 a 31.</span>}
              {erro && <span className="w-full text-[12.5px] text-loss">{erro}</span>}
            </div>
          )}
        </div>
      </div>
    </Secao>
  )
}

/** Linha curta de um gasto para listas internas. */
export function descricaoCurta(c: ContaPagar): string {
  return [categoriaDoGasto(c), rotuloForma(c.forma_pagamento)].filter(Boolean).join(' · ')
}
