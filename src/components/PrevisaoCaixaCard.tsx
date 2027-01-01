import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { estoqueParaPrevisao, lerExtrasPrevisao } from '../lib/previsaoDados'
import { formatBRL } from '../lib/format'
import { previsaoCaixa, type MovimentoPrevisto, type PontoSaldo, type PrevisaoCaixa, type RepassePendente } from '../lib/previsaoCaixa'
import { CalendarioDinheiro, PrevistoRealizado } from './FinanceiroNovo'
import { LIMITE_POR_APARELHO_PCT, type CaixaAtual, type EntradaFinanceiro } from '../lib/resumoFinanceiro'

const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
const reais0 = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })

/** Repasses que ainda vão sair (consignação vendida, só o dono lê) e o preço anunciado de cada aparelho na Loja. */
function useExtrasPrevisao() {
  const [extras, setExtras] = useState<{ repasses: RepassePendente[]; precoLoja: Map<string, number>; pronto?: boolean }>({ repasses: [], precoLoja: new Map() })
  useEffect(() => {
    let vivo = true
    void lerExtrasPrevisao().then((x) => vivo && setExtras({ ...x, pronto: true }))
    return () => {
      vivo = false
    }
  }, [])
  return extras
}

/**
 * Previsão de caixa dos próximos 30 dias (pedido do Pedro, 24/12/2026), no Resumo do Financeiro.
 * Mostra quanto dá para comprar hoje sem faltar dinheiro para as contas, mesmo sem vender nada.
 */
export function PrevisaoCaixaCard({
  entrada,
  caixa,
  reserva,
  capital,
  hoje,
}: {
  entrada: EntradaFinanceiro
  caixa: CaixaAtual | null
  reserva: number
  /** Caixa + estoque (a base da regra dos 30% por aparelho). */
  capital: number | null
  hoje: string
}) {
  const { repasses, precoLoja, pronto: extrasProntos } = useExtrasPrevisao()
  const { hash } = useLocation()
  const pronto = !!caixa
  useEffect(() => {
    if (hash !== '#previsao' || !pronto) return
    const t = window.setTimeout(() => document.getElementById('previsao')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150)
    return () => window.clearTimeout(t)
  }, [hash, pronto])
  const base = useMemo(() => {
    if (!caixa) return null
    return {
      hoje,
      saldoHoje: caixa.saldo.toNumber(),
      contasPagar: entrada.contasPagar,
      contasReceber: entrada.contasReceber,
      repasses,
      reserva,
      vendas: entrada.vendas,
      estoque: estoqueParaPrevisao(entrada.aparelhos, precoLoja),
    }
  }, [caixa, hoje, entrada, repasses, precoLoja, reserva])
  const p = useMemo<PrevisaoCaixa | null>(() => (base ? previsaoCaixa(base) : null), [base])

  return (
    <section id="previsao" className="scroll-mt-24 rounded-3xl border border-linha bg-papel p-5" aria-label="Previsão de caixa" data-previsao>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h3 className="text-[16px] font-medium text-grafite">Previsão de caixa</h3>
        <span className="text-[12.5px] text-suave">próximos 30 dias</span>
      </div>
      {!p ? (
        <p className="text-[14.5px] text-suave">Informe o caixa acima para ver como ele fica nos próximos 30 dias.</p>
      ) : (
        <>
          <Conteudo p={p} limitePorAparelho={capital && capital > 0 ? Math.floor((capital * LIMITE_POR_APARELHO_PCT) / 100 / 50) * 50 : null} />
          <div className="mt-3 space-y-2">
            <CalendarioDinheiro base={base!} />
            <PrevistoRealizado entrada={entrada} p={p} hoje={hoje} pronto={!!extrasProntos} />
          </div>
        </>
      )}
    </section>
  )
}

function Conteudo({ p, limitePorAparelho }: { p: PrevisaoCaixa; limitePorAparelho: number | null }) {
  const negativo = p.menorSemVender.saldo < 0
  const abaixoDaReserva = !negativo && p.reserva > 0 && p.menorSemVender.saldo < p.reserva
  const proximos = p.movimentos
  return (
    <>
      <div data-pode-gastar={p.podeGastar}>
        <p className="text-[13px] text-suave">Dá para comprar hoje até</p>
        <p className={`text-[30px] font-semibold tabular-nums leading-tight ${p.podeGastar > 0 ? 'text-grafite' : 'text-loss'}`}>{reais0(p.podeGastar)}</p>
        <p className="mt-1 text-[13px] leading-snug text-suave">
          Sem faltar dinheiro para as contas até {ddmm(p.ate)}, mesmo sem vender nada
          {p.reserva > 0 ? `, e sem mexer na reserva de garantia (${reais0(p.reserva)})` : ''}.
        </p>
        {p.podeGastar > 0 && (
          <Link to="/financeiro/investimentos" className="mt-1.5 inline-block text-[13px] font-medium text-terracota underline underline-offset-2" data-link-comprar>
            Ver o que comprar agora
          </Link>
        )}
        {limitePorAparelho !== null && p.podeGastar > limitePorAparelho && (
          <p className="mt-1 text-[13px] leading-snug text-grafite" data-limite-aparelho>
            Num aparelho só, sua regra dos {LIMITE_POR_APARELHO_PCT}% deixa até {reais0(limitePorAparelho)}.
          </p>
        )}
      </div>

      {negativo && (
        <p className="mt-3 rounded-2xl border border-loss/30 bg-loss/5 px-3.5 py-2.5 text-[13.5px] leading-snug text-loss" data-previsao-negativo>
          Sem vender nada, o caixa fica negativo em {ddmm(p.menorSemVender.dia)} ({formatBRL(p.menorSemVender.saldo)}). Venda antes dessa data ou adie uma conta.
        </p>
      )}
      {abaixoDaReserva && (
        <p className="mt-3 rounded-2xl border border-alerta/30 bg-alerta/5 px-3.5 py-2.5 text-[13.5px] leading-snug text-alerta" data-previsao-reserva>
          Sem vender nada, em {ddmm(p.menorSemVender.dia)} o caixa fica em {formatBRL(p.menorSemVender.saldo)}, abaixo da reserva de garantia.
        </p>
      )}

      <Grafico p={p} />

      <div className="mt-3 grid grid-cols-2 gap-3 border-t border-linha pt-3">
        <div data-fim-sem-vender>
          <p className="flex items-center gap-1.5 text-[12.5px] text-suave">
            <span className="inline-block h-0.5 w-4 rounded bg-grafite" aria-hidden="true" /> Sem vender nada
          </p>
          <p className={`text-[18px] font-semibold tabular-nums ${p.fimSemVender < 0 ? 'text-loss' : 'text-grafite'}`}>{formatBRL(p.fimSemVender)}</p>
          <p className="text-[12px] text-suave">em {ddmm(p.ate)}</p>
        </div>
        <div data-fim-vendendo>
          <p className="flex items-center gap-1.5 text-[12.5px] text-suave">
            <span className="inline-block h-0.5 w-4 rounded bg-terracota" aria-hidden="true" /> Vendendo no seu ritmo
          </p>
          <p className={`text-[18px] font-semibold tabular-nums ${p.fimVendendo < 0 ? 'text-loss' : 'text-profit'}`}>{formatBRL(p.fimVendendo)}</p>
          <p className="text-[12px] text-suave">
            {p.vendasPrevistas.quantidade} {p.vendasPrevistas.quantidade === 1 ? 'venda provável' : 'vendas prováveis'}
          </p>
        </div>
      </div>

      <ul className="mt-3 space-y-1 text-[12.5px] leading-snug text-suave">
        <li>
          Giro de {p.giroDias} dias ({p.giroFonte}). Aparelho que já passou disso conta como vendido em até 7 dias; reservado, amanhã. Venda já sem 3% de taxa.
        </li>
        {p.receberAtrasado.quantidade > 0 && (
          <li data-receber-atrasado>
            {formatBRL(p.receberAtrasado.total)} de {p.receberAtrasado.quantidade} {p.receberAtrasado.quantidade === 1 ? 'recebimento atrasado não entra' : 'recebimentos atrasados não entram'} na conta.
          </li>
        )}
        {p.semPreco > 0 && (
          <li data-sem-preco>
            {p.semPreco} {p.semPreco === 1 ? 'aparelho sem preço ficou' : 'aparelhos sem preço ficaram'} fora da venda provável.
          </li>
        )}
      </ul>

      {proximos.length > 0 && (
        <details className="mt-3 rounded-2xl bg-vitrine/60 px-3.5 py-2.5" data-movimentos>
          <summary className="cursor-pointer text-[13.5px] font-medium text-grafite">
            O que entra e sai até {ddmm(p.ate)} ({proximos.length})
          </summary>
          <ul className="mt-2 divide-y divide-linha text-[13px]">
            {proximos.map((m, i) => (
              <Movimento key={`${m.dia}-${m.tipo}-${i}`} m={m} />
            ))}
          </ul>
        </details>
      )}
    </>
  )
}

const ROTULO: Record<MovimentoPrevisto['tipo'], string> = {
  pagar: 'Conta a pagar',
  fixa_pagar: 'Conta fixa',
  receber: 'A receber',
  fixa_receber: 'Fixa a receber',
  repasse: 'Repasse ao dono',
  venda: 'Venda provável',
}

function Movimento({ m }: { m: MovimentoPrevisto }) {
  return (
    <li className="flex items-baseline justify-between gap-3 py-1.5" data-movimento={m.tipo}>
      <span className="w-11 shrink-0 tabular-nums text-suave">{ddmm(m.dia)}</span>
      <span className={`min-w-0 flex-1 ${m.tipo === 'venda' ? 'italic text-suave' : 'text-grafite'}`}>
        <span className="block truncate">{m.tipo === 'venda' ? m.descricao.replace(/^Venda provável: /, '') : m.descricao}</span>
        <span className="block text-[11.5px] not-italic text-suave">
          {ROTULO[m.tipo]}
          {m.atrasado ? ' · atrasado' : ''}
        </span>
      </span>
      <span className={`shrink-0 tabular-nums ${m.valor < 0 ? 'text-loss' : 'text-profit'}`}>
        {m.valor < 0 ? '− ' : '+ '}
        {formatBRL(Math.abs(m.valor))}
      </span>
    </li>
  )
}

/** As duas linhas, dia a dia; o tracejado marca a reserva de garantia e o zero, quando entram na faixa. */
function Grafico({ p }: { p: PrevisaoCaixa }) {
  const W = 320
  const H = 120
  const PAD = 6
  const todos = [...p.semVender, ...p.vendendo].map((x) => x.saldo)
  if (p.reserva > 0) todos.push(p.reserva)
  todos.push(0)
  const min = Math.min(...todos)
  const max = Math.max(...todos)
  const n = p.semVender.length
  const x = (i: number) => PAD + (i / Math.max(1, n - 1)) * (W - PAD * 2)
  const y = (v: number) => (max === min ? H / 2 : H - PAD - ((v - min) / (max - min)) * (H - PAD * 2))
  const pontos = (serie: PontoSaldo[]) => serie.map((s, i) => `${x(i).toFixed(1)},${y(s.saldo).toFixed(1)}`).join(' ')
  const iMenor = p.semVender.findIndex((s) => s.dia === p.menorSemVender.dia)
  return (
    <figure className="mt-4" data-grafico-previsao>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block h-[120px] w-full" role="img" aria-label={`Caixa de ${ddmm(p.hoje)} a ${ddmm(p.ate)}`}>
        <line x1={PAD} x2={W - PAD} y1={y(0)} y2={y(0)} stroke="var(--color-linha-forte)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
        {p.reserva > 0 && (
          <line x1={PAD} x2={W - PAD} y1={y(p.reserva)} y2={y(p.reserva)} stroke="var(--color-alerta)" strokeWidth={1} strokeDasharray="4 4" vectorEffect="non-scaling-stroke" opacity={0.6} />
        )}
        <polyline points={pontos(p.vendendo)} fill="none" stroke="var(--color-terracota)" strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        <polyline points={pontos(p.semVender)} fill="none" stroke="var(--color-grafite)" strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        {iMenor >= 0 && <line x1={x(iMenor)} x2={x(iMenor)} y1={PAD} y2={H - PAD} stroke="var(--color-grafite)" strokeWidth={1} strokeDasharray="2 3" vectorEffect="non-scaling-stroke" opacity={0.35} />}
      </svg>
      <figcaption className="mt-1 flex justify-between text-[11.5px] tabular-nums text-suave">
        <span>hoje</span>
        <span>{ddmm(p.ate)}</span>
      </figcaption>
      <p className="mt-0.5 text-[11.5px] text-suave">
        Pontilhado: dia do menor saldo sem vender ({ddmm(p.menorSemVender.dia)}).{p.reserva > 0 ? ' Tracejado: reserva de garantia.' : ''}
      </p>
    </figure>
  )
}
