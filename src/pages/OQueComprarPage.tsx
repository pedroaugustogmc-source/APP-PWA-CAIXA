import { useEffect, useMemo, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Link } from 'react-router-dom'
import { LoadingSpinner } from '../components/LoadingSpinner'
import { ErrorMessage } from '../components/ErrorMessage'
import { useVendas } from '../hooks/useVendas'
import { useAparelhos } from '../hooks/useAparelhos'
import { useContasPagar } from '../hooks/useContasPagar'
import { useContasReceber } from '../hooks/useContasReceber'
import { useConfiguracoes } from '../hooks/useConfiguracoes'
import { useRetiradas } from '../hooks/useRetiradas'
import { usePrecosMercado } from '../hooks/usePrecosMercado'
import { supabase } from '../lib/supabase'
import { caixaAtual } from '../lib/resumoFinanceiro'
import { hojeNoBrasil } from '../lib/vitrine'
import { LIMITE_CAIXA, ROTULO_RISCO, oQueComprar, rotuloCapacidade, type Sugestao } from '../lib/oQueComprar'

// "O que comprar agora" (pedido do Pedro, 24/12/2026): retorno sobre o capital investido, com os riscos.
// Só o dono vê. A conta está explicada em lib/oQueComprar.ts.

const real = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0, maximumFractionDigits: 0 })
const pct = (f: number) => `${(f * 100).toLocaleString('pt-BR', { maximumFractionDigits: f < 0.1 ? 1 : 0 })}%`
const dataBr = (iso: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '')

export default function OQueComprarPage({ embutido = false }: { embutido?: boolean } = {}) {
  const hoje = hojeNoBrasil()
  const { vendas, loading: l1 } = useVendas()
  const { aparelhos, loading: l2 } = useAparelhos()
  const { contas: contasPagar, loading: l3 } = useContasPagar()
  const { contas: contasReceber, loading: l4 } = useContasReceber()
  const { config, loading: l5 } = useConfiguracoes(true)
  const { retiradas, loading: l6 } = useRetiradas()
  const mercado = usePrecosMercado()
  const [repasses, setRepasses] = useState<{ valor: number; data: string }[]>([])

  useEffect(() => {
    let vivo = true
    void (supabase as unknown as SupabaseClient)
      .from('consignacoes')
      .select('repasse, repassado_em')
      .eq('status', 'repassado')
      .then(({ data }) => {
        if (!vivo || !data) return
        setRepasses((data as { repasse: number | string; repassado_em: string }[]).map((r) => ({ valor: Number(r.repasse), data: r.repassado_em })))
      })
    return () => {
      vivo = false
    }
  }, [])

  const carregando = l1 || l2 || l3 || l4 || l5 || l6 || mercado.carregando
  const resultado = useMemo(() => {
    if (carregando) return null
    const caixa = caixaAtual({ vendas, contasPagar, contasReceber, aparelhos, retiradas, config, repasses }, hoje)
    return oQueComprar({
      hoje,
      vendas,
      aparelhos,
      precos: mercado.precos,
      lucroMinimo: mercado.lucroMinimo / 100,
      caixa: caixa ? caixa.saldo.toNumber() : null,
    })
  }, [carregando, vendas, contasPagar, contasReceber, aparelhos, retiradas, config, repasses, hoje, mercado.precos, mercado.lucroMinimo])

  if (carregando || !resultado) return <LoadingSpinner />
  if (!mercado.dono) {
    return (
      <div className="space-y-3">
        <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-grafite">O que comprar agora</h2>
        <p className="text-[14px] text-suave">Só o dono da loja vê esta tela.</p>
      </div>
    )
  }

  return (
    <div className="space-y-5" data-o-que-comprar>
      <div className="space-y-1">
        {!embutido && (
          <Link to="/" className="text-[14px] font-medium text-suave hover:text-grafite">
            ← Início
          </Link>
        )}
        {embutido ? (
          <h3 className="text-[18px] font-semibold tracking-[-0.01em] text-grafite">O que comprar agora</h3>
        ) : (
          <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-grafite">O que comprar agora</h2>
        )}
        <p className="text-[14px] leading-snug text-suave">
          Os modelos que mais devolvem o dinheiro investido por mês, já descontado o risco. Pelas suas vendas e compras e pela Tabela Semanal
          {resultado.mercadoLidoEm ? ` (lida em ${dataBr(resultado.mercadoLidoEm)})` : ''}. Só você vê.
        </p>
      </div>

      <nav aria-label="Ver também" className="flex flex-wrap gap-2" data-atalhos-comprar>
        <Link to="/financeiro/resumo#previsao" className="inline-flex min-h-9 items-center rounded-full border border-linha bg-papel px-3 text-[13px] font-medium text-grafite hover:border-grafite">
          Quanto dá para gastar →
        </Link>
        <Link to="/estoque/vitrine/ajustes#precos-mercado" className="inline-flex min-h-9 items-center rounded-full border border-linha bg-papel px-3 text-[13px] font-medium text-grafite hover:border-grafite">
          Preços de mercado →
        </Link>
      </nav>

      {mercado.erro && <ErrorMessage message={mercado.erro} />}
      {resultado.semCaixa && (
        <p className="rounded-2xl border border-alerta/30 bg-alerta/5 px-3 py-2 text-[13.5px] text-alerta" data-sem-caixa>
          Informe o caixa em{' '}
          <Link to="/financeiro/resumo" className="font-medium underline underline-offset-2">
            Financeiro › Resumo
          </Link>{' '}
          para eu aplicar a sua regra de não passar de 30% do caixa num aparelho só.
        </p>
      )}

      <section aria-label="Comprar primeiro" className="space-y-3">
        <h3 className="px-1 text-[13px] font-semibold uppercase tracking-[0.08em] text-suave">Comprar primeiro</h3>
        {resultado.comprar.length === 0 ? (
          <p className="rounded-3xl border border-linha bg-papel p-5 text-[14px] text-suave" data-nada-comprar>
            Ainda não há dado suficiente para indicar uma compra com segurança. Rode a Tabela Semanal de Preços e registre as vendas no app.
          </p>
        ) : (
          resultado.comprar.map((s, i) => <Cartao key={s.chave} s={s} posicao={i + 1} />)
        )}
      </section>

      {resultado.evitar.length > 0 && (
        <section aria-label="Evitar agora" className="space-y-2">
          <h3 className="px-1 text-[13px] font-semibold uppercase tracking-[0.08em] text-suave">Evitar agora</h3>
          <ul className="divide-y divide-linha rounded-3xl border border-linha bg-papel">
            {resultado.evitar.map(({ s, motivo }) => (
              <li key={s.chave} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-4 py-3" data-evitar={s.chave}>
                <span className="text-[14.5px] font-medium text-grafite">
                  {s.modelo.nome} {rotuloCapacidade(s.capacidadeGb)}
                </span>
                <span className="text-[13px] text-suave">{motivo}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <details className="rounded-3xl border border-linha bg-papel p-4 text-[13.5px] leading-snug text-suave" data-como-calcula>
        <summary className="cursor-pointer font-medium text-grafite">Como a conta é feita</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Venda: a mediana das suas vendas dos últimos 180 dias; sem 2 vendas suas, a mediana dos anúncios de Imperatriz.</li>
          <li>Pague até: a venda menos 3% de taxa, menos os custos de sempre (película, frete) e o seu lucro mínimo.</li>
          <li>Compra: o que você costuma pagar; sem compra sua desse modelo, a conta considera que você paga o teto.</li>
          <li>Giro: os dias que você leva para vender esse modelo (ou a linha, ou todas as vendas).</li>
          <li>Retorno ao mês: lucro dividido pelo dinheiro investido, multiplicado por 30 e dividido pelos dias do giro.</li>
          <li>O risco desconta o retorno (o número grande já vem descontado): poucos dados, poucos anúncios ou tabela antiga, giro lento, já ter igual no estoque, modelo recente e lucro abaixo do mínimo. Risco alto vai para "Evitar agora".</li>
          <li>Não passa de {Math.round(LIMITE_CAIXA * 100)}% do caixa num aparelho só. Antes de fechar, confira 2 ou 3 anúncios reais.</li>
        </ul>
      </details>
    </div>
  )
}

function Cartao({ s, posicao }: { s: Sugestao; posicao: number }) {
  const corRisco = s.nivel === 'baixo' ? 'bg-ok/10 text-ok' : s.nivel === 'medio' ? 'bg-vitrine text-grafite' : 'border border-alerta/30 text-alerta'
  return (
    <div className="space-y-3 rounded-3xl border border-linha bg-papel p-4 sm:p-5" data-comprar={s.chave}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[12px] font-semibold tracking-[0.04em] text-suave">{posicao}º</p>
          <p className="text-[17px] font-semibold text-grafite">
            {s.modelo.nome} {rotuloCapacidade(s.capacidadeGb)}
          </p>
        </div>
        <div className="shrink-0 text-right" data-retorno>
          <p className="text-[20px] font-semibold tabular-nums text-ok">{pct(s.retornoAjustado)}</p>
          <p className="text-[11.5px] leading-tight text-suave">ao mês, já com o risco</p>
          {s.risco > 0 && <p className="text-[11.5px] leading-tight text-suave">sem o risco: {pct(s.retornoMes)}</p>}
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[13.5px]">
        <dt className="text-suave">Pague até</dt>
        <dd className="text-right font-semibold tabular-nums text-grafite">{real(s.teto)}</dd>
        <dt className="text-suave">Compra de costume</dt>
        <dd className="text-right tabular-nums text-grafite">{s.fonteCompra === 'suas compras' ? real(s.compra) : 'sem compra sua'}</dd>
        <dt className="text-suave">Vende por</dt>
        <dd className="text-right tabular-nums text-grafite">
          {real(s.venda)} <span className="text-[12px] text-suave">({s.fonteVenda})</span>
        </dd>
        <dt className="text-suave">Lucro esperado</dt>
        <dd className="text-right font-medium tabular-nums text-ok">{real(s.lucro)}</dd>
        <dt className="text-suave">Vende em</dt>
        <dd className="text-right tabular-nums text-grafite">
          ~{s.dias} dias <span className="text-[12px] text-suave">({s.fonteDias})</span>
        </dd>
        {s.pctCaixa !== null && (
          <>
            <dt className="text-suave">Do seu caixa</dt>
            <dd className="text-right tabular-nums text-grafite">{pct(s.pctCaixa)} por aparelho</dd>
          </>
        )}
      </dl>
      <div className="space-y-1.5 border-t border-linha pt-3">
        <span className={`inline-block rounded-full px-2.5 py-0.5 text-[12px] font-medium ${corRisco}`} data-risco={s.nivel}>
          {ROTULO_RISCO[s.nivel]}
        </span>
        {s.motivos.length > 0 && (
          <ul className="space-y-0.5 text-[12.5px] leading-snug text-suave">
            {s.motivos.map((m) => (
              <li key={m}>· {m}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
