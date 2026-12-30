import { useState } from 'react'
import { formatBRL } from '../../lib/format'
import { useValoresOcultos } from '../../hooks/useValoresOcultos'
import { copiarTexto } from '../../lib/copiar'
import { todayISO } from '../../lib/calculations'
import { prestacaoDeContas, semanaDaPrestacao, textoPrestacao } from '../../lib/inicioMes'
import type { Aparelho, ContaPagar, ContaReceber, VendaCompleta } from '../../types/domain'

// Prestação de contas da semana em um toque (pedido do Pedro, 25/12/2026, noite). No domingo vem a semana que
// acabou; nos outros dias, a semana em andamento (com a semana passada a um toque).

const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

export function PrestacaoContasCard({ vendas, aparelhos, contasPagar, contasReceber }: { vendas: VendaCompleta[]; aparelhos: Aparelho[]; contasPagar: ContaPagar[]; contasReceber: ContaReceber[] }) {
  const { moeda, ocultos } = useValoresOcultos()
  const hoje = todayISO()
  const domingo = new Date(`${hoje}T12:00:00Z`).getUTCDay() === 0
  const [passada, setPassada] = useState(false)
  const [copiado, setCopiado] = useState<'ok' | 'erro' | null>(null)
  const { semana, fechada } = semanaDaPrestacao(hoje, passada)
  const p = prestacaoDeContas({ vendas, aparelhos, contasPagar, contasReceber, semana, fechada })
  async function copiar() {
    const ok = await copiarTexto(textoPrestacao(p))
    setCopiado(ok ? 'ok' : 'erro')
    window.setTimeout(() => setCopiado(null), 2500)
  }
  const numeros = [
    { id: 'entrou', rotulo: 'Entrou', valor: moeda(formatBRL(p.entrou)), tom: 'text-profit' },
    { id: 'saiu', rotulo: 'Saiu', valor: moeda(formatBRL(p.saiu)), tom: 'text-grafite' },
    { id: 'lucro', rotulo: 'Lucro bruto', valor: moeda(formatBRL(p.lucroBruto)), tom: p.lucroBruto < 0 ? 'text-loss' : 'text-grafite' },
    { id: 'resultado', rotulo: 'Resultado', valor: moeda(formatBRL(p.resultado)), tom: p.resultado < 0 ? 'text-loss' : 'text-profit' },
  ]
  return (
    <section className={`rounded-3xl border p-4 sm:p-5 ${domingo ? 'border-terracota/40 bg-terracota/[0.07]' : 'border-linha bg-papel'}`} aria-label="Prestação de contas da semana" data-prestacao>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-[15px] font-semibold text-grafite">Prestação de contas</h3>
          <p className="text-[12.5px] text-suave" data-prestacao-semana>
            {ddmm(p.semana.inicio)} a {ddmm(p.semana.fim)}
            {p.fechada ? '' : ' · semana em andamento'}
          </p>
        </div>
        {domingo && !passada && (
          <span className="shrink-0 rounded-full bg-terracota px-2.5 py-1 text-[11.5px] font-semibold text-white" data-prestacao-domingo>
            Hoje é dia
          </span>
        )}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {numeros.map((n) => (
          <div key={n.id} className="rounded-2xl bg-creme px-3 py-2" data-prestacao-numero={n.id}>
            <p className="text-[11.5px] text-suave">{n.rotulo}</p>
            <p className={`truncate text-[15px] font-semibold tabular-nums ${ocultos ? 'text-grafite' : n.tom}`}>{n.valor}</p>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[12.5px] leading-snug text-suave" data-prestacao-resumo>
        {p.comprados} {p.comprados === 1 ? 'comprado' : 'comprados'} · {p.vendidos} {p.vendidos === 1 ? 'vendido' : 'vendidos'}
        {p.diasMedios !== null ? ` · ${p.diasMedios} dias em estoque, em média` : ''} · {p.estoqueQtd} no estoque agora
        {p.consignadosQtd ? ` + ${p.consignadosQtd} ${p.consignadosQtd === 1 ? 'consignado' : 'consignados'}` : ''}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => void copiar()} className="inline-flex min-h-10 items-center rounded-full bg-grafite px-4 text-[14px] font-medium text-creme" data-prestacao-copiar>
          {copiado === 'ok' ? 'Copiado' : 'Copiar prestação de contas'}
        </button>
        {!domingo && (
          <button type="button" onClick={() => setPassada((x) => !x)} className="inline-flex min-h-10 items-center rounded-full border border-linha px-4 text-[14px] font-medium text-grafite" data-prestacao-alternar>
            {passada ? 'Esta semana' : 'Semana passada'}
          </button>
        )}
        {copiado === 'erro' && <span className="text-[12.5px] text-loss">Não consegui copiar. Tente de novo.</span>}
      </div>
    </section>
  )
}
