import { useEffect, useState } from 'react'
import { dadosDoAparelhoEm, EVENTO_SEM_INTERNET } from '../lib/semInternet'

// Aviso do modo sem internet (fila aprovada pelo Pedro, 25/12/2026): aparece no topo de toda tela do painel.

function quando(ms: number) {
  const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Fortaleza', ...o }).format(new Date(ms))
  const hoje = fmt({ day: '2-digit', month: '2-digit', year: 'numeric' }) === new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Fortaleza', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date())
  return hoje ? `hoje, ${fmt({ hour: '2-digit', minute: '2-digit' })}` : fmt({ day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}

export function AvisoSemInternet() {
  const [semRede, setSemRede] = useState(() => typeof navigator !== 'undefined' && navigator.onLine === false)
  const [salvoEm, setSalvoEm] = useState<number | null>(() => dadosDoAparelhoEm())
  const [falhou, setFalhou] = useState(false)

  useEffect(() => {
    const off = () => setSemRede(true)
    const on = () => {
      setSemRede(false)
      setFalhou(false)
      setSalvoEm(null)
    }
    const doCache = (e: Event) => {
      const d = (e as CustomEvent<{ salvoEm: number | null; motivo: string }>).detail
      if (d.motivo === 'voltou') return on()
      if (d.salvoEm !== null) setSalvoEm(d.salvoEm)
      setFalhou(true)
    }
    window.addEventListener('offline', off)
    window.addEventListener('online', on)
    window.addEventListener(EVENTO_SEM_INTERNET, doCache)
    return () => {
      window.removeEventListener('offline', off)
      window.removeEventListener('online', on)
      window.removeEventListener(EVENTO_SEM_INTERNET, doCache)
    }
  }, [])

  if (!semRede && !falhou) return null
  return (
    <div role="status" className="mb-4 flex gap-3 rounded-2xl border border-stale/35 bg-stale/10 px-4 py-3" data-sem-internet>
      <svg viewBox="0 0 24 24" className="mt-0.5 h-5 w-5 shrink-0 text-stale" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
        <path d="M2 8.5a15 15 0 0 1 20 0M5 12a10 10 0 0 1 14 0M8.5 15.5a5 5 0 0 1 7 0M12 19h.01M3 3l18 18" />
      </svg>
      <div className="min-w-0 text-[13.5px] leading-snug text-grafite">
        <p className="font-semibold">Sem internet</p>
        <p className="mt-0.5 text-suave" data-sem-internet-texto>
          {salvoEm ? `Mostrando o que foi carregado por último (${quando(salvoEm)}).` : 'Mostrando o que já estava carregado.'} Aparelho novo fica guardado e sobe sozinho quando a internet voltar; vendas, contas e o resto esperam a internet.
        </p>
      </div>
    </div>
  )
}
