import { useState } from 'react'

// Reserva com prazo (aprovada pelo Pedro, 25/12/2026, noite, "com um prazo mínimo"): mínimo de 24 horas.
// Vencido o prazo, o aparelho volta sozinho para disponível no site (tarefa automática do banco, a cada 10 minutos).

export const PRAZOS_RESERVA = [
  { horas: 24, rotulo: '24 horas', nota: 'o mínimo' },
  { horas: 48, rotulo: '2 dias', nota: '' },
  { horas: 72, rotulo: '3 dias', nota: '' },
  { horas: 168, rotulo: '7 dias', nota: '' },
] as const

export function reservaAte(horas: number, agora = Date.now()): string {
  return new Date(agora + horas * 3_600_000 + 60_000).toISOString() // 1 minuto de folga para não bater no mínimo
}

export function textoPrazoReserva(iso: string | null | undefined, agora = Date.now()): string | null {
  if (!iso) return null
  const ms = Date.parse(iso) - agora
  const quando = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Fortaleza', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
  if (ms <= 0) return `Reserva venceu (${quando}): volta para disponível em instantes`
  const h = Math.floor(ms / 3_600_000)
  const falta = h >= 48 ? `${Math.floor(h / 24)} dias` : h >= 1 ? `${h} h` : `${Math.max(1, Math.round(ms / 60_000))} min`
  return `Reservado até ${quando} (faltam ${falta}). Se não fechar, volta sozinho para disponível.`
}

export function EscolherPrazoReserva({ aoEscolher, aoCancelar, ocupado }: { aoEscolher: (iso: string) => void; aoCancelar: () => void; ocupado?: boolean }) {
  const [horas, setHoras] = useState(48)
  return (
    <div className="mt-2 rounded-2xl border border-linha bg-creme p-3" role="group" aria-label="Prazo da reserva" data-prazo-reserva>
      <p className="text-[13.5px] font-medium text-grafite">Reservar por quanto tempo?</p>
      <div className="mt-2 grid grid-cols-4 gap-1.5">
        {PRAZOS_RESERVA.map((p) => (
          <button
            key={p.horas}
            type="button"
            onClick={() => setHoras(p.horas)}
            aria-pressed={horas === p.horas}
            className={`rounded-xl border px-1.5 py-2 text-center text-[12.5px] font-medium ${horas === p.horas ? 'border-grafite bg-grafite text-creme' : 'border-linha bg-papel text-grafite'}`}
            data-prazo-horas={p.horas}
          >
            {p.rotulo}
            {p.nota && <span className={`block text-[10.5px] font-normal ${horas === p.horas ? 'text-creme/80' : 'text-suave'}`}>{p.nota}</span>}
          </button>
        ))}
      </div>
      <p className="mt-2 text-[12px] leading-snug text-suave">Passou do prazo sem vender, o aparelho volta sozinho para disponível no site.</p>
      <div className="mt-2 flex gap-2">
        <button type="button" disabled={ocupado} onClick={() => aoEscolher(reservaAte(horas))} className="min-h-10 flex-1 rounded-full bg-grafite text-[14px] font-medium text-creme disabled:opacity-50" data-prazo-confirmar>
          {ocupado ? 'Reservando…' : 'Reservar'}
        </button>
        <button type="button" onClick={aoCancelar} className="min-h-10 rounded-full border border-linha px-4 text-[14px] font-medium text-grafite">
          Voltar
        </button>
      </div>
    </div>
  )
}
