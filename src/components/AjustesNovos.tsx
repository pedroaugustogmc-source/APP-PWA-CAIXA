import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { lerUltimoBackup } from '../lib/backup'
import { FIXA, NOVIDADES, guardarOrdemAbas, lerOrdemAbas, ordenarAbas, saudeDoSistema, type Item } from '../lib/ajustesNovos'
import { Button } from './Button'

const ABAS = [
  { to: '/', label: 'Início' },
  { to: '/estoque', label: 'Estoque' },
  { to: FIXA, label: 'Loja' },
  { to: '/vendas', label: 'Vendas' },
  { to: '/financeiro', label: 'Financeiro' },
]

export function Dobra({ titulo, marca, children }: { titulo: string; marca: string; children: ReactNode }) {
  return (
    <details className="group rounded-3xl border border-linha bg-papel px-5" {...{ [marca]: true }}>
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 text-[16px] font-semibold text-grafite [&::-webkit-details-marker]:hidden">
        {titulo}
        <span aria-hidden="true" className="text-suave transition-transform group-open:rotate-180">
          ▾
        </span>
      </summary>
      <div className="border-t border-linha py-4">{children}</div>
    </details>
  )
}

export function OrdemAbasCard() {
  const [ordem, setOrdem] = useState(lerOrdemAbas)
  const moveis = ordenarAbas(ABAS, ordem).filter((a) => a.to !== FIXA)
  function mover(i: number, passo: number) {
    const nova = moveis.map((a) => a.to)
    const [x] = nova.splice(i, 1)
    nova.splice(i + passo, 0, x!)
    guardarOrdemAbas(nova)
    setOrdem(nova)
  }
  return (
    <Dobra titulo="Ordem do menu" marca="data-ordem-abas">
      <ul className="divide-y divide-linha">
        {moveis.map((a, i) => (
          <li key={a.to} className="flex items-center justify-between gap-3 py-2">
            <span className="text-[15px] text-grafite">{a.label}</span>
            <span className="flex gap-1.5">
              <Button size="sm" disabled={i === 0} onClick={() => mover(i, -1)} aria-label={`Subir ${a.label}`}>
                ↑
              </Button>
              <Button size="sm" disabled={i === moveis.length - 1} onClick={() => mover(i, 1)} aria-label={`Descer ${a.label}`}>
                ↓
              </Button>
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[12.5px] text-suave">A Loja fica sempre no meio. Vale para este aparelho.</p>
      <Button size="sm" className="mt-3" onClick={() => (guardarOrdemAbas([]), setOrdem([]))}>
        Voltar ao padrão
      </Button>
    </Dobra>
  )
}

export function NovidadesCard() {
  return (
    <Dobra titulo="Novidades" marca="data-novidades">
      {NOVIDADES.map((n) => (
        <div key={n.dia} className="mb-3 last:mb-0">
          <p className="text-[13px] font-semibold text-suave">{n.dia}</p>
          <ul className="mt-1 space-y-1 text-[14px] leading-snug text-grafite">
            {n.itens.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        </div>
      ))}
    </Dobra>
  )
}

export function SaudeSistemaCard() {
  const [itens, setItens] = useState<Item[] | null>(null)
  const [lendo, setLendo] = useState(false)

  async function conferir() {
    setLendo(true)
    const db = supabase as unknown as SupabaseClient
    let bancoOk = false
    let whatsapp: string | null = null
    let instagram: string | null = null
    let taxas = false
    let caixa = false
    try {
      const { data: lojaId } = await supabase.rpc('phoneitz_current_loja_id')
      const [loja, cfg] = await Promise.all([
        db.from('vitrine_lojas').select('whatsapp, instagram, taxas_bp').eq('loja_id', lojaId as string).maybeSingle(),
        db.from('configuracoes').select('*').maybeSingle(),
      ])
      bancoOk = !loja.error && !cfg.error
      const l = loja.data as { whatsapp: string | null; instagram: string | null; taxas_bp: (number | null)[] | null } | null
      whatsapp = l?.whatsapp ?? null
      instagram = l?.instagram ?? null
      taxas = !!l?.taxas_bp?.some((t) => t !== null)
      const c = cfg.data as { caixa_inicial?: number | null } | null
      caixa = c?.caixa_inicial !== null && c?.caixa_inicial !== undefined
    } catch {
      bancoOk = false
    }
    const notificacoes = typeof Notification === 'undefined' ? 'sem-suporte' : Notification.permission === 'granted' ? 'ligadas' : 'desligadas'
    setItens(
      saudeDoSistema({ online: navigator.onLine, bancoOk, whatsapp, instagram, taxasPreenchidas: taxas, caixaInformado: caixa, ultimoBackup: lerUltimoBackup(), notificacoes, agora: Date.now() }),
    )
    setLendo(false)
  }

  const faltam = itens?.filter((i) => !i.ok).length ?? 0
  return (
    <Dobra titulo="Saúde do sistema" marca="data-saude-sistema">
      <Button size="sm" variant="primary" disabled={lendo} onClick={() => void conferir()}>
        {lendo ? 'Conferindo…' : itens ? 'Conferir de novo' : 'Conferir agora'}
      </Button>
      {itens && (
        <>
          <p className="mt-3 text-[14px] font-medium text-grafite">{faltam === 0 ? 'Tudo certo.' : `${faltam} ${faltam === 1 ? 'item pede' : 'itens pedem'} atenção.`}</p>
          <ul className="mt-1 divide-y divide-linha">
            {itens.map((i) => (
              <li key={i.nome} className="flex items-start gap-3 py-2.5">
                <span aria-hidden="true" className={`mt-[7px] size-2.5 shrink-0 rounded-full ${i.ok ? 'bg-profit' : 'bg-terracota'}`} />
                <div className="min-w-0 flex-1">
                  <p className="text-[14.5px] font-medium text-grafite">{i.nome}</p>
                  <p className="text-[13px] text-suave">{i.detalhe}</p>
                </div>
                {!i.ok && i.link && (
                  <Link to={i.link} className="shrink-0 text-[13px] font-medium text-grafite underline underline-offset-2">
                    Resolver
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </Dobra>
  )
}

/** Busca dentro dos Ajustes: mostra só os cartões que têm o que foi digitado. */
export function filtrarCartoes(caixa: HTMLElement | null, texto: string): number {
  if (!caixa) return 0
  const limpar = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const q = limpar(texto.trim())
  let visiveis = 0
  for (const el of Array.from(caixa.children) as HTMLElement[]) {
    const serve = !q || limpar(el.textContent ?? '').includes(q)
    el.hidden = !serve
    if (serve) visiveis++
  }
  return visiveis
}
