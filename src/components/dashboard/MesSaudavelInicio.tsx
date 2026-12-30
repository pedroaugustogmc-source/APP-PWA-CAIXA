import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { formatBRL } from '../../lib/format'
import { hojeNaLoja } from '../../lib/avisosPlataforma'
import { lerLojaAtual } from '../../lib/vitrineApi'
import { mesDe, nomeMes } from '../../lib/gastos'
import { mesSaudavel, type MesSaudavel } from '../../lib/mesSaudavel'
import { useValoresOcultos } from '../../hooks/useValoresOcultos'

// O "mês saudável" no Início (pedido do Pedro, 30/12/2026): quanto o mês precisa de lucro nas vendas para pagar
// os gastos e sobrar o lucro dele, quanto já fez e quantos aparelhos faltam. Só o dono vê. O detalhe fica em Gastos.

export function MesSaudavelInicio() {
  const [s, setS] = useState<MesSaudavel | null>(null)
  const { moeda } = useValoresOcultos()
  useEffect(() => {
    let vivo = true
    void (async () => {
      const loja = await lerLojaAtual()
      if (!loja.dono || !vivo) return
      const { lerGastos } = await import('../../lib/gastosApi')
      const r = await lerGastos()
      if (!vivo || !r.dados) return
      const hoje = hojeNaLoja()
      setS(mesSaudavel(r.dados.entrada, mesDe(hoje), hoje, r.dados.lucroMinimo))
    })()
    return () => {
      vivo = false
    }
  }, [])
  if (!s) return null
  const pct = s.precisaLucrar > 0 ? Math.min(100, (s.lucroFeito / s.precisaLucrar) * 100) : 100
  const empate = s.precisaLucrar > 0 ? Math.min(100, (s.gastoDoMes / s.precisaLucrar) * 100) : 0
  const tom = s.situacao === 'saudavel' ? 'bg-profit' : s.situacao === 'contas_pagas' ? 'bg-stale' : 'bg-grafite'
  return (
    <section className="rounded-3xl border border-linha bg-papel p-5" aria-label="Mês saudável" data-inicio-mes-saudavel={s.situacao}>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-[16px] font-medium text-grafite">Para {nomeMes(s.mes, false)} fechar saudável</h3>
        <Link to="/financeiro/gastos" className="shrink-0 text-[13px] font-medium text-grafite underline underline-offset-2">
          Ver gastos
        </Link>
      </div>
      <p className="mt-2 text-[13px] text-suave">Precisa ganhar nas vendas</p>
      <p className="text-[26px] font-semibold leading-tight tabular-nums text-grafite">{moeda(formatBRL(s.precisaLucrar))}</p>
      <div className="relative mt-3 h-2.5 overflow-hidden rounded-full bg-vitrine" aria-hidden="true">
        <div className={`h-full rounded-full ${tom}`} style={{ width: `${pct}%` }} />
        {empate > 0 && empate < 100 && <div className="absolute top-0 h-full w-0.5 bg-grafite/60" style={{ left: `calc(${empate}% - 1px)` }} />}
      </div>
      <p className="mt-2 text-[13px] text-suave">
        Já fez {moeda(formatBRL(s.lucroFeito))}
        {s.falta > 0 ? ` · faltam ${moeda(formatBRL(s.falta))}${s.faltaAparelhos ? ` (uns ${s.faltaAparelhos} ${s.faltaAparelhos === 1 ? 'aparelho' : 'aparelhos'})` : ''}` : ' · meta do mês alcançada'}
        {s.emAndamento ? ` · ${s.diasRestantes} ${s.diasRestantes === 1 ? 'dia' : 'dias'} para acabar o mês` : ''}
      </p>
    </section>
  )
}
