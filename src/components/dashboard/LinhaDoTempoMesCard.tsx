import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import { formatBRL } from '../../lib/format'
import { useValoresOcultos } from '../../hooks/useValoresOcultos'
import { periodoMesAtual } from '../../lib/dashboard'
import { mesVizinho, nomeDoMes } from '../../lib/resumoFinanceiro'
import { todayISO } from '../../lib/calculations'
import { linhaDoTempoDoMes, type ConsignacaoMes, type EventoMes } from '../../lib/inicioMes'
import type { Aparelho, ContaPagar, ContaReceber, VendaCompleta } from '../../types/domain'

// Linha do tempo do MÊS (pedido do Pedro, 25/12/2026, noite: "SIM, MAS QUERO QUE SEJA MENSAL").
// Vendas, compras, contas pagas e recebidas e consignados, dia a dia, com setas para os meses anteriores.

const COR: Record<EventoMes['tipo'], string> = {
  venda: 'bg-profit',
  recebida: 'bg-profit',
  repasse: 'bg-alerta',
  compra: 'bg-grafite',
  consignado: 'bg-suave',
  paga: 'bg-terracota',
  devolvido: 'bg-suave',
}
const SINAL: Record<EventoMes['tipo'], '+' | '−' | ''> = { venda: '+', recebida: '+', repasse: '−', compra: '−', consignado: '', paga: '−', devolvido: '' }
const SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
const diaTexto = (iso: string) => `${SEMANA[new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10))).getUTCDay()]}, ${iso.slice(8, 10)}/${iso.slice(5, 7)}`
const LIMITE = 12

export function LinhaDoTempoMesCard({ vendas, aparelhos, contasPagar, contasReceber }: { vendas: VendaCompleta[]; aparelhos: Aparelho[]; contasPagar: ContaPagar[]; contasReceber: ContaReceber[] }) {
  const { moeda } = useValoresOcultos()
  const atual = periodoMesAtual(todayISO())
  const [inicio, setInicio] = useState(atual.inicio)
  const [tudo, setTudo] = useState(false)
  const [consignacoes, setConsignacoes] = useState<ConsignacaoMes[]>([])
  useEffect(() => {
    let vivo = true
    // Consignados só aparecem para quem pode ler (o dono); para os outros a lista vem vazia.
    void (supabase as unknown as SupabaseClient)
      .from('consignacoes')
      .select('numero, dono_nome, entrada_em, repassado_em, repasse, devolvido_em, aparelho:aparelhos(nome)')
      .then(({ data, error }) => {
        if (vivo && !error) setConsignacoes((data ?? []) as unknown as ConsignacaoMes[])
      })
    return () => {
      vivo = false
    }
  }, [])
  const mes = periodoMesAtual(inicio)
  const eventos = useMemo(() => linhaDoTempoDoMes({ vendas, aparelhos, contasPagar, contasReceber, consignacoes, mes }), [vendas, aparelhos, contasPagar, contasReceber, consignacoes, mes.inicio, mes.fim]) // eslint-disable-line react-hooks/exhaustive-deps
  const visiveis = tudo ? eventos : eventos.slice(0, LIMITE)
  const dias = [...new Set(visiveis.map((e) => e.dia))]
  const noMesAtual = inicio === atual.inicio
  return (
    <section className="rounded-3xl border border-linha bg-papel p-4 sm:p-5" aria-label="Linha do tempo do mês" data-linha-mes>
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-[15px] font-semibold text-grafite">Linha do tempo do mês</h3>
          <p className="text-[12.5px] text-suave" data-linha-mes-nome>
            {nomeDoMes(mes).replace(/^./, (c) => c.toUpperCase())}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => (setInicio(mesVizinho(inicio, -1)), setTudo(false))} aria-label="Mês anterior" className="grid h-9 w-9 place-items-center rounded-full border border-linha text-[17px] text-grafite" data-linha-mes-anterior>
            ‹
          </button>
          <button type="button" onClick={() => (setInicio(mesVizinho(inicio, 1)), setTudo(false))} disabled={noMesAtual} aria-label="Próximo mês" className="grid h-9 w-9 place-items-center rounded-full border border-linha text-[17px] text-grafite disabled:opacity-30" data-linha-mes-proximo>
            ›
          </button>
        </div>
      </div>
      {eventos.length === 0 ? (
        <p className="mt-3 text-[13px] text-suave" data-linha-mes-vazia>
          Nada registrado neste mês.
        </p>
      ) : (
        <div className="mt-3 space-y-4">
          {dias.map((d) => (
            <div key={d} data-linha-mes-dia={d}>
              <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-suave">{diaTexto(d)}</p>
              <ol className="mt-1.5 space-y-1.5 border-l border-linha pl-3.5">
                {visiveis
                  .filter((e) => e.dia === d)
                  .map((e, i) => (
                    <li key={`${e.tipo}-${i}`} className="relative" data-linha-mes-evento={e.tipo}>
                      <span className={`absolute -left-[19px] top-1.5 h-2 w-2 rounded-full ring-2 ring-papel ${COR[e.tipo]}`} aria-hidden="true" />
                      <Link to={e.link} className="flex items-baseline justify-between gap-3 rounded-lg py-0.5 hover:bg-creme">
                        <span className="min-w-0 text-[13.5px] leading-snug text-grafite">{e.titulo}</span>
                        {e.valor !== null && (
                          <span className={`shrink-0 text-[13px] font-semibold tabular-nums ${SINAL[e.tipo] === '+' ? 'text-profit' : SINAL[e.tipo] === '−' ? 'text-grafite' : 'text-suave'}`}>
                            {moeda(`${SINAL[e.tipo]}${formatBRL(e.valor)}`)}
                          </span>
                        )}
                      </Link>
                    </li>
                  ))}
              </ol>
            </div>
          ))}
          {eventos.length > LIMITE && (
            <button type="button" onClick={() => setTudo((t) => !t)} className="text-[13px] font-medium text-grafite underline underline-offset-2" data-linha-mes-tudo>
              {tudo ? 'Mostrar menos' : `Ver tudo (${eventos.length})`}
            </button>
          )}
        </div>
      )}
    </section>
  )
}
