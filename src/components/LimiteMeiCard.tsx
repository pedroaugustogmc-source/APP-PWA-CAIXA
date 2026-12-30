import { useState } from 'react'
import { situacaoMei } from '../lib/vendaExtras'
import { totalDaVenda } from '../lib/vendaNumeros'
import { formatBRL } from '../lib/format'
import type { VendaCompleta } from '../types/domain'

// Faturamento do ano contra o limite do MEI (aprovado pelo Pedro, 25/12/2026: "me avisando o limite permitido").
// Limites da LC 123/2006 com a LC 238/2026: R$ 81 mil até 2026, R$ 110 mil em 2027 e R$ 140 mil a partir de 2028.

const COR: Record<string, string> = { ok: 'bg-profit', atencao: 'bg-stale', perto: 'bg-terracota', passou: 'bg-loss', passou_muito: 'bg-loss' }

export function LimiteMeiCard({ vendas, hoje, meiAbertoEm, salvar }: { vendas: VendaCompleta[]; hoje: string; meiAbertoEm: string | null; salvar: (data: string | null) => Promise<{ error: string | null }> }) {
  const [editando, setEditando] = useState(false)
  const [data, setData] = useState(meiAbertoEm ?? '')
  const [aviso, setAviso] = useState<string | null>(null)
  const s = situacaoMei({
    hoje,
    meiAbertoEm,
    vendas: vendas.map((v) => ({
      data_venda: v.data_venda,
      total: totalDaVenda(v),
      // aparelho com custo zero no estoque é consignado (o dinheiro é do dono)
      consignado: v.itens.filter((i) => i.aparelho_id && Number(i.custo_unitario_snapshot ?? 0) === 0).reduce((t, i) => t + Number(i.preco_unitario) * (i.quantidade || 1), 0),
    })),
  })

  async function gravar(nova: string | null) {
    if (nova && (!/^\d{4}-\d{2}-\d{2}$/.test(nova) || nova > hoje)) return setAviso('Use uma data até hoje.')
    const r = await salvar(nova)
    setAviso(r.error ?? null)
    if (!r.error) setEditando(false)
  }

  return (
    <section id="mei" className="scroll-mt-24 rounded-3xl border border-linha bg-papel p-5" aria-label="Limite do MEI" data-limite-mei={s.nivel}>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-[16px] font-medium text-grafite">Limite do MEI em {s.ano}</h3>
        <span className="text-[12.5px] text-suave">{s.temMei ? 'faturamento desde a abertura' : 'você ainda não tem MEI'}</span>
      </div>
      <p className="mt-2 text-[28px] font-semibold tabular-nums leading-tight text-grafite" data-mei-faturado>
        {formatBRL(s.faturado)} <span className="text-[15px] font-normal text-suave">de {formatBRL(s.limite)}</span>
      </p>
      <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-vitrine" aria-hidden="true">
        <div className={`h-full rounded-full ${COR[s.nivel]}`} style={{ width: `${Math.max(2, Math.min(100, s.pct * 100))}%` }} />
      </div>
      <p className={`mt-2 text-[13.5px] leading-snug ${s.nivel === 'passou' || s.nivel === 'passou_muito' ? 'font-medium text-loss' : s.nivel === 'perto' ? 'font-medium text-alerta' : 'text-grafite'}`} data-mei-texto>
        {s.texto}
      </p>
      <ul className="mt-2 space-y-0.5 text-[12.5px] leading-snug text-suave">
        {s.proporcional && (
          <li>
            Limite proporcional: {s.meses} {s.meses === 1 ? 'mês' : 'meses'} de atividade em {s.ano} (o mês da abertura conta inteiro).
          </li>
        )}
        {s.consignado > 0 && <li data-mei-consignado>Inclui {formatBRL(s.consignado)} de aparelhos consignados. Confirme com o contador se entra o valor inteiro ou só a comissão.</li>}
        <li>{s.ano <= 2026 ? 'Em 2027 o limite sobe para R$ 110 mil e, em 2028, para R$ 140 mil (LC 238/2026).' : s.ano === 2027 ? 'Em 2028 o limite sobe para R$ 140 mil (LC 238/2026).' : 'Limite da LC 238/2026.'}</li>
        <li>Conta o total vendido (receita bruta), sem tirar custo. Venda devolvida não entra.</li>
      </ul>
      <div className="mt-3 border-t border-linha pt-3">
        {editando ? (
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-[12.5px] text-suave">
              Abri o MEI em
              <input type="date" value={data} max={hoje} onChange={(e) => setData(e.target.value)} className="mt-1 block rounded-xl border border-linha-forte bg-papel px-3 py-2 text-[15px] text-grafite" data-mei-data />
            </label>
            <button type="button" onClick={() => void gravar(data || null)} className="min-h-10 rounded-full bg-grafite px-4 text-[13.5px] font-medium text-creme" data-mei-salvar>
              Salvar
            </button>
            {meiAbertoEm && (
              <button type="button" onClick={() => void gravar(null)} className="min-h-10 rounded-full border border-linha px-4 text-[13.5px] font-medium text-grafite">
                Ainda não tenho MEI
              </button>
            )}
            <button type="button" onClick={() => setEditando(false)} className="min-h-10 px-2 text-[13.5px] font-medium text-suave underline underline-offset-2">
              Voltar
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => setEditando(true)} className="text-[13px] font-medium text-grafite underline underline-offset-2" data-mei-editar>
            {meiAbertoEm ? `MEI aberto em ${meiAbertoEm.slice(8, 10)}/${meiAbertoEm.slice(5, 7)}/${meiAbertoEm.slice(0, 4)} · mudar` : 'Já abri o MEI: informar a data'}
          </button>
        )}
        {aviso && <p className="mt-1.5 text-[12.5px] text-loss">{aviso}</p>}
      </div>
    </section>
  )
}
