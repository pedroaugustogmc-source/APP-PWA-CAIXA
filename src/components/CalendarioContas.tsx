import { useState } from 'react'
import { calendarioDoMes, mesVizinho, resumoDoMes, situacaoDaConta, type SituacaoDia } from '../lib/calendarioContas'
import { todayISO } from '../lib/calculations'
import { formatBRL } from '../lib/format'
import { StatusContaBadge } from './StatusContaBadge'
import type { ContaPagar } from '../types/domain'

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']
const SEMANA_NOME = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']

const COR: Record<SituacaoDia, string> = { pago: 'bg-profit', pendente: 'bg-stale', atrasado: 'bg-loss' }
const NOME: Record<SituacaoDia, string> = { pago: 'Pago', pendente: 'Pendente', atrasado: 'Atrasado' }

function Seta({ lado, onClick, rotulo }: { lado: 'esq' | 'dir'; onClick: () => void; rotulo: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={rotulo}
      className="flex h-10 w-10 items-center justify-center rounded-full text-grafite transition-colors hover:bg-vitrine"
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={lado === 'esq' ? 'M15 18l-6-6 6-6' : 'M9 18l6-6-6-6'} />
      </svg>
    </button>
  )
}

export function CalendarioContas({ contas, onEditar }: { contas: ContaPagar[]; onEditar: (id: string) => void }) {
  const hoje = todayISO()
  const [mesVisto, setMesVisto] = useState(() => ({ ano: Number(hoje.slice(0, 4)), mes: Number(hoje.slice(5, 7)) }))
  const [escolhido, setEscolhido] = useState<string | null>(null)
  const celulas = calendarioDoMes(contas, mesVisto.ano, mesVisto.mes, hoje)
  const resumo = resumoDoMes(contas, mesVisto.ano, mesVisto.mes, hoje)
  const dia = escolhido ? celulas.find((c) => c?.iso === escolhido) ?? null : null

  function mudarMes(passo: number) {
    setMesVisto((m) => mesVizinho(m.ano, m.mes, passo))
    setEscolhido(null)
  }

  const partes = (['pago', 'pendente', 'atrasado'] as const)
    .filter((s) => resumo[s] > 0)
    .map((s) => `${resumo[s]} ${s === 'pago' ? (resumo[s] === 1 ? 'paga' : 'pagas') : s === 'pendente' ? (resumo[s] === 1 ? 'pendente' : 'pendentes') : resumo[s] === 1 ? 'atrasada' : 'atrasadas'}`)

  return (
    <section className="mb-4 rounded-3xl border border-linha bg-papel p-4 sm:p-5" data-calendario-contas aria-label="Calendário de contas">
      <div className="mb-2 flex items-center justify-between">
        <Seta lado="esq" onClick={() => mudarMes(-1)} rotulo="Mês anterior" />
        <p className="text-[15px] font-semibold capitalize text-grafite" data-calendario-mes>
          {MESES[mesVisto.mes - 1]} de {mesVisto.ano}
        </p>
        <Seta lado="dir" onClick={() => mudarMes(1)} rotulo="Próximo mês" />
      </div>

      <div className="grid grid-cols-7 text-center" role="grid">
        {SEMANA.map((s, i) => (
          <div key={i} className="pb-1.5 text-[12px] font-semibold text-suave" aria-label={SEMANA_NOME[i]}>
            {s}
          </div>
        ))}
        {celulas.map((c, i) => {
          if (!c) return <div key={`v${i}`} aria-hidden="true" />
          const ehHoje = c.iso === hoje
          const passado = c.iso < hoje
          const selecionado = c.iso === escolhido
          const descricao = c.situacoes.length ? `: ${c.situacoes.map((s) => NOME[s].toLowerCase()).join(', ')}` : ''
          return (
            <button
              key={c.iso}
              type="button"
              onClick={() => setEscolhido(selecionado ? null : c.iso)}
              aria-pressed={selecionado}
              aria-label={`${c.dia} de ${MESES[mesVisto.mes - 1]}${ehHoje ? ', hoje' : ''}${descricao}`}
              data-dia={c.iso}
              data-situacoes={c.situacoes.join(' ')}
              className="flex h-12 flex-col items-center justify-start gap-1 pt-1"
            >
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-full text-[14.5px] tabular-nums transition-colors ${
                  ehHoje
                    ? 'bg-grafite font-semibold text-creme'
                    : selecionado
                      ? 'bg-vitrine font-semibold text-grafite ring-1 ring-grafite'
                      : passado
                        ? 'text-suave hover:bg-vitrine'
                        : 'text-grafite hover:bg-vitrine'
                }`}
                data-hoje={ehHoje || undefined}
              >
                {c.dia}
              </span>
              <span className="flex h-1.5 items-center gap-[3px]" aria-hidden="true">
                {c.situacoes.map((s) => (
                  <span key={s} className={`h-1.5 w-1.5 rounded-full ${COR[s]}`} data-bolinha={s} />
                ))}
              </span>
            </button>
          )
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-linha pt-3 text-[13px] text-suave">
        {(['pago', 'pendente', 'atrasado'] as const).map((s) => (
          <span key={s} className="flex items-center gap-1.5">
            <span className={`h-2 w-2 rounded-full ${COR[s]}`} aria-hidden="true" />
            {NOME[s]}
          </span>
        ))}
        <span className="ml-auto text-[12.5px]" data-calendario-resumo>
          {partes.length ? partes.join(' · ') : 'Nenhuma conta neste mês'}
        </span>
      </div>

      {dia && (
        <div className="mt-3 rounded-2xl bg-vitrine p-3" data-calendario-dia>
          <p className="mb-2 text-[13px] font-semibold text-grafite">
            {SEMANA_NOME[new Date(`${dia.iso}T00:00:00`).getDay()]}, {dia.dia} de {MESES[mesVisto.mes - 1]}
          </p>
          {dia.contas.length === 0 ? (
            <p className="text-[13px] text-suave">Nenhuma conta vence neste dia.</p>
          ) : (
            <ul className="space-y-2">
              {dia.contas.map((c) => {
                const situacao = situacaoDaConta(c, hoje)
                return (
                  <li key={c.id} className="flex items-center justify-between gap-3 rounded-xl bg-papel px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-medium text-grafite">{c.descricao}</p>
                      <StatusContaBadge status={c.status} dataVencimento={c.data_vencimento} />
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="text-[14px] font-semibold tabular-nums text-grafite">{formatBRL(c.valor)}</span>
                      {situacao !== 'pago' && (
                        <button
                          type="button"
                          onClick={() => onEditar(c.id)}
                          className="h-9 rounded-full border border-linha-forte px-3 text-[12.5px] font-medium text-grafite hover:border-grafite"
                        >
                          Abrir
                        </button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}
