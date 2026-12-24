import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { EstoqueSubNav } from '../components/EstoqueSubNav'
import { LoadingSpinner } from '../components/LoadingSpinner'
import { ErrorMessage } from '../components/ErrorMessage'
import { useVitrine } from '../hooks/useVitrine'
import { numerosPorAparelho, type NumerosAparelho } from '../lib/vitrineApi'
import { compararCodigo, rotuloCapacidade } from '../lib/vitrine'

type Periodo = 7 | 30

/** Números da loja: visitas e toques no WhatsApp, no total e por aparelho. Quem está logado não entra na conta. */
export function VitrineNumerosPage() {
  const v = useVitrine(true, true)
  const [periodo, setPeriodo] = useState<Periodo>(7)
  const [porAparelho, setPorAparelho] = useState<Map<string, NumerosAparelho> | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    if (!v.lojaId) return
    let vivo = true
    void numerosPorAparelho(v.lojaId, periodo).then((r) => {
      if (!vivo) return
      setPorAparelho(r.porAparelho)
      setErro(r.erro)
    })
    return () => {
      vivo = false
    }
  }, [v.lojaId, periodo, v.painel])

  const p = v.painel
  const n = p?.numeros
  const totalVisitas = periodo === 7 ? n?.visitas7 : n?.visitas30
  const totalWhats = periodo === 7 ? n?.whatsapp7 : n?.whatsapp30
  const linhas = (p?.aparelhos ?? [])
    .filter((a) => a.status !== 'rascunho')
    .map((a) => ({ a, n: porAparelho?.get(a.id) ?? { visitas: 0, whatsapp: 0 } }))
    .sort((x, y) => y.n.visitas + y.n.whatsapp * 3 - (x.n.visitas + x.n.whatsapp * 3) || compararCodigo(x.a.codigo, y.a.codigo))

  return (
    <div className="space-y-5">
      <EstoqueSubNav />
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-grafite">Números da loja</h2>
        <Link to="/estoque/vitrine" className="text-[14px] font-medium text-grafite underline underline-offset-4">
          Voltar
        </Link>
      </div>

      <div className="flex gap-2" role="group" aria-label="Período">
        {([7, 30] as Periodo[]).map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={periodo === d}
            onClick={() => setPeriodo(d)}
            className={`h-9 rounded-full px-3.5 text-[14px] ${periodo === d ? 'bg-grafite text-creme' : 'border border-linha bg-papel text-grafite'}`}
          >
            Últimos {d} dias
          </button>
        ))}
      </div>

      {(v.erro || erro) && <ErrorMessage message={(v.erro || erro)!} />}
      {!p || !porAparelho ? (
        <LoadingSpinner />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-3xl border border-linha bg-papel p-5">
              <p className="text-[28px] font-semibold tabular-nums text-grafite">{totalVisitas ?? 0}</p>
              <p className="text-[13.5px] text-suave">Visitas na loja</p>
            </div>
            <div className="rounded-3xl border border-linha bg-papel p-5">
              <p className="text-[28px] font-semibold tabular-nums text-grafite">{totalWhats ?? 0}</p>
              <p className="text-[13.5px] text-suave">Toques no WhatsApp</p>
            </div>
          </div>
          <p className="text-[13px] text-suave">Visita sua (logado no painel) não conta. Os números de cada aparelho vêm de quem abriu a página dele.</p>

          {linhas.length === 0 ? (
            <p className="rounded-3xl border border-linha bg-papel px-5 py-8 text-center text-[14.5px] text-suave">Nenhum aparelho publicado ainda.</p>
          ) : (
            <ul className="divide-y divide-linha overflow-hidden rounded-3xl border border-linha bg-papel">
              {linhas.map(({ a, n }) => (
                <li key={a.id}>
                  <Link to={`/estoque/vitrine/${a.id}`} className="flex items-center gap-3 px-4 py-3.5 hover:bg-vitrine/60">
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] text-suave">{a.codigo}</span>
                      <span className="block truncate text-[15px] font-medium text-grafite">
                        {p.modelos.get(a.modelo_slug)?.nome ?? a.modelo_slug} {rotuloCapacidade(a.capacidade_gb)} {a.cor}
                      </span>
                    </span>
                    <span className="text-right text-[13.5px] tabular-nums text-suave">
                      <span className="block">
                        <strong className="font-semibold text-grafite">{n.visitas}</strong> {n.visitas === 1 ? 'visita' : 'visitas'}
                      </span>
                      <span className="block">
                        <strong className="font-semibold text-grafite">{n.whatsapp}</strong> no WhatsApp
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  )
}
