import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { LoadingSpinner } from '../components/LoadingSpinner'
import { ErrorMessage } from '../components/ErrorMessage'
import { useVitrine } from '../hooks/useVitrine'
import { lerEventosLoja } from '../lib/vitrineApi'
import { compararCodigo, rotuloCapacidade } from '../lib/vitrine'
import { muitoVistoPoucoChamado, resumirEventos, ROTULO_ORIGEM, type EventoLoja } from '../lib/numerosLoja'

type Periodo = 7 | 30 | 90
const PERIODOS: Periodo[] = [7, 30, 90]

/**
 * Números da loja: visitas e toques no WhatsApp, dia a dia, de onde veio o cliente e por aparelho.
 * Quem está logado no painel não entra na conta.
 */
export function VitrineNumerosPage() {
  const v = useVitrine(true, true)
  const [periodo, setPeriodo] = useState<Periodo>(7)
  const [eventos, setEventos] = useState<EventoLoja[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    if (!v.lojaId) return
    let vivo = true
    void lerEventosLoja(v.lojaId, periodo).then((r) => {
      if (!vivo) return
      setEventos(r.eventos)
      setErro(r.erro)
    })
    return () => {
      vivo = false
    }
  }, [v.lojaId, periodo, v.painel])

  const resumo = useMemo(() => (eventos ? resumirEventos(eventos, periodo) : null), [eventos, periodo])
  const p = v.painel
  const publicados = (p?.aparelhos ?? []).filter((a) => a.status !== 'rascunho')
  const linhas = publicados
    .map((a) => ({ a, n: resumo?.porAparelho.get(a.id) ?? { visitas: 0, whatsapp: 0 } }))
    .sort((x, y) => y.n.visitas + y.n.whatsapp * 3 - (x.n.visitas + x.n.whatsapp * 3) || compararCodigo(x.a.codigo, y.a.codigo))
  const maiorDia = Math.max(1, ...(resumo?.porDia ?? []).map((d) => d.visitas))
  const maiorAparelho = Math.max(1, ...linhas.map((l) => l.n.visitas))
  const lojaNoAr = !!v.config?.ativa

  return (
    <div className="space-y-5">
      <Link to="/estoque/vitrine" className="-ml-1 inline-flex min-h-11 items-center rounded-2xl px-1 text-[17px] font-semibold text-slate-700 hover:text-slate-900">
        ← Loja
      </Link>
      <div>
        <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-grafite">Números da loja</h2>
        <p className="mt-1 text-[14px] text-suave">Quem entrou na loja, de onde veio e quem chamou no WhatsApp.</p>
        {v.dono && (
          <Link to="/vendas/origem" className="mt-1 inline-block text-[13.5px] font-medium text-terracota underline underline-offset-2" data-link-origem>
            Ver quais canais viraram venda
          </Link>
        )}
      </div>

      <div className="flex rounded-full border border-linha bg-papel p-1" role="group" aria-label="Período">
        {PERIODOS.map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={periodo === d}
            onClick={() => setPeriodo(d)}
            className={`h-10 flex-1 rounded-full text-[14px] font-medium transition-colors ${periodo === d ? 'bg-grafite text-creme' : 'text-suave hover:text-grafite'}`}
          >
            {d} dias
          </button>
        ))}
      </div>

      {(v.erro || erro) && <ErrorMessage message={(v.erro || erro)!} />}

      {!p || !resumo ? (
        <LoadingSpinner />
      ) : (
        <>
          {!lojaNoAr && (
            <p className="rounded-2xl border border-linha bg-papel px-4 py-3 text-[14px] leading-snug text-suave">
              A loja ainda está <strong className="font-semibold text-grafite">escondida</strong>. Os números começam a aparecer quando você puser a loja no ar e
              divulgar o link da bio.
            </p>
          )}

          <div className="grid grid-cols-3 gap-2.5">
            <Numero valor={String(resumo.total.visitas)} rotulo="Visitas" />
            <Numero valor={String(resumo.total.whatsapp)} rotulo="Chamaram no WhatsApp" />
            <Numero
              valor={resumo.conversao === null ? '–' : `${resumo.conversao.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`}
              rotulo="Visitas que viram conversa"
            />
          </div>

          <section className="rounded-3xl border border-linha bg-papel p-5" aria-labelledby="dia-a-dia">
            <div className="mb-4 flex items-baseline justify-between gap-3">
              <h3 id="dia-a-dia" className="text-[16px] font-semibold text-grafite">
                Dia a dia
              </h3>
              <span className="text-[12.5px] text-suave">
                <span className="mr-1 inline-block size-2 rounded-full bg-grafite align-middle" /> visitas
                <span className="ml-3 mr-1 inline-block size-2 rounded-full bg-terracota align-middle" /> WhatsApp
              </span>
            </div>
            <div className="flex h-32 items-end gap-[3px]" role="img" aria-label={`Visitas por dia nos últimos ${periodo} dias`}>
              {resumo.porDia.map((d) => (
                <div key={d.dia} className="relative flex h-full flex-1 flex-col justify-end" title={`${formatarDia(d.dia)}: ${d.visitas} visitas, ${d.whatsapp} no WhatsApp`}>
                  <div
                    className={`w-full rounded-t-[3px] ${d.visitas > 0 ? 'bg-grafite' : 'bg-linha'}`}
                    style={{ height: d.visitas > 0 ? `${Math.max(6, (d.visitas / maiorDia) * 100)}%` : '3px' }}
                  />
                  {d.whatsapp > 0 && <div className="absolute bottom-0 left-1/2 size-1.5 -translate-x-1/2 translate-y-2.5 rounded-full bg-terracota" />}
                </div>
              ))}
            </div>
            <div className="mt-4 flex justify-between text-[12px] text-suave">
              <span>{formatarDia(resumo.porDia[0]!.dia)}</span>
              <span>Hoje</span>
            </div>
          </section>

          <section className="rounded-3xl border border-linha bg-papel p-5" aria-labelledby="origem">
            <h3 id="origem" className="mb-3 text-[16px] font-semibold text-grafite">
              De onde vieram
            </h3>
            {resumo.porOrigem.length === 0 ? (
              <p className="text-[14px] text-suave">Ainda sem visitas neste período.</p>
            ) : (
              <ul className="space-y-3">
                {resumo.porOrigem.map((o) => (
                  <li key={o.origem}>
                    <div className="flex items-baseline justify-between gap-3 text-[14px]">
                      <span className="text-grafite">{ROTULO_ORIGEM[o.origem]}</span>
                      <span className="tabular-nums text-suave">
                        <strong className="font-semibold text-grafite">{o.visitas}</strong> {o.visitas === 1 ? 'visita' : 'visitas'} · {o.whatsapp} no WhatsApp
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-vitrine">
                      <div className="h-full rounded-full bg-grafite" style={{ width: `${Math.max(2, (o.visitas / Math.max(1, resumo.total.visitas)) * 100)}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-4 text-[12.5px] leading-snug text-suave">
              Para separar certinho, use o link com o final certo: <span className="font-medium text-grafite">?ref=bio</span> na bio,{' '}
              <span className="font-medium text-grafite">?ref=story</span> nos stories e <span className="font-medium text-grafite">?ref=whatsapp</span> no WhatsApp.
            </p>
          </section>

          {muitoVistoPoucoChamado(linhas.filter((l) => l.a.status === 'disponivel')).length > 0 && (
            <section className="rounded-3xl border border-alerta/40 bg-papel p-5" aria-labelledby="pouco-chamado" data-pouco-chamado>
              <h3 id="pouco-chamado" className="text-[16px] font-semibold text-grafite">
                Muito visto e pouco chamado
              </h3>
              <p className="mt-1 text-[13px] text-suave">Muita gente abre e quase ninguém chama. Costuma ser preço ou foto.</p>
              <ul className="mt-2 divide-y divide-linha">
                {muitoVistoPoucoChamado(linhas.filter((l) => l.a.status === 'disponivel')).map(({ a, n }) => (
                  <li key={a.id} className="flex items-center justify-between gap-3 py-2.5">
                    <span className="text-[14px] text-grafite">
                      {a.codigo} · {n.visitas} visitas · {n.whatsapp} no WhatsApp
                    </span>
                    <Link to={`/estoque/vitrine/${a.id}`} className="shrink-0 text-[13px] font-medium text-grafite underline underline-offset-2">
                      Rever anúncio
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section aria-labelledby="por-aparelho">
            <h3 id="por-aparelho" className="mb-3 text-[16px] font-semibold text-grafite">
              Por aparelho
            </h3>
            {linhas.length === 0 ? (
              <div className="rounded-3xl border border-linha bg-papel px-5 py-8 text-center">
                <p className="text-[15px] font-medium text-grafite">Nenhum aparelho publicado ainda.</p>
                <p className="mt-1 text-[14px] text-suave">Publique os aparelhos na Loja para ver quais chamam mais atenção.</p>
                <Link
                  to="/estoque/vitrine"
                  className="mt-4 inline-flex h-11 items-center rounded-full bg-grafite px-5 text-[14.5px] font-medium text-creme hover:bg-brand-hover"
                >
                  Ir para a Loja
                </Link>
              </div>
            ) : (
              <ul className="divide-y divide-linha overflow-hidden rounded-3xl border border-linha bg-papel">
                {linhas.map(({ a, n }) => (
                  <li key={a.id}>
                    <Link to={`/estoque/vitrine/${a.id}`} className="block px-4 py-3.5 hover:bg-vitrine/60">
                      <div className="flex items-center gap-3">
                        <span className="min-w-0 flex-1">
                          <span className="block text-[12.5px] text-suave">{a.codigo}</span>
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
                      </div>
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-vitrine">
                        <div className="h-full rounded-full bg-grafite" style={{ width: `${n.visitas ? Math.max(3, (n.visitas / maiorAparelho) * 100) : 0}%` }} />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <p className="text-[12.5px] leading-snug text-suave">Visita sua (logado no painel) não conta. Os números de cada aparelho vêm de quem abriu a página dele.</p>
        </>
      )}
    </div>
  )
}

function Numero({ valor, rotulo }: { valor: string; rotulo: string }) {
  return (
    <div className="rounded-3xl border border-linha bg-papel px-3.5 py-4">
      <p className="text-[26px] font-semibold leading-none tabular-nums text-grafite">{valor}</p>
      <p className="mt-2 text-[12.5px] leading-tight text-suave">{rotulo}</p>
    </div>
  )
}

function formatarDia(dia: string): string {
  const [, m, d] = dia.split('-')
  return `${d}/${m}`
}
