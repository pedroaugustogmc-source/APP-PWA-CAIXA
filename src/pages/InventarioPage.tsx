import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useAparelhos } from '../hooks/useAparelhos'
import { EstoqueSubNav } from '../components/EstoqueSubNav'
import { LoadingSpinner } from '../components/LoadingSpinner'
import { BotaoLerImei } from '../components/BotaoLerImei'
import { RestricaoImei } from '../components/RestricaoImei'
import { imeiValido } from '../lib/integracoes'
import { inventario } from '../lib/saudeEstoque'

// Inventário pela câmera (aprovado pelo Pedro, 25/12/2026, noite): lê o IMEI de cada aparelho que está na mão
// e o app mostra o que conferiu, o que falta (está no sistema e não apareceu) e o que sobra (apareceu e não devia).
// A leitura fica guardada neste aparelho até "Começar de novo", para não perder se a tela fechar no meio.

const CHAVE = 'phoneitz-inventario'

function lerGuardado(): string[] {
  try {
    const v = JSON.parse(sessionStorage.getItem(CHAVE) ?? '[]')
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}

export function InventarioPage() {
  const { aparelhos, loading } = useAparelhos()
  const [lidos, setLidos] = useState<string[]>(lerGuardado)
  const [digitado, setDigitado] = useState('')
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'erro' | 'repetido'; texto: string } | null>(null)
  const [ultimo, setUltimo] = useState<{ imei: string; aparelhoId: string | null } | null>(null)

  useEffect(() => {
    try {
      sessionStorage.setItem(CHAVE, JSON.stringify(lidos))
    } catch {
      /* sem espaço: segue só na tela */
    }
  }, [lidos])

  const r = useMemo(() => inventario(aparelhos, lidos), [aparelhos, lidos])
  const totalNaLoja = r.conferidos.length + r.faltando.length

  function registrar(imeiBruto: string) {
    const imei = imeiBruto.replace(/\D/g, '')
    if (!imeiValido(imei)) return setAviso({ tipo: 'erro', texto: 'IMEI inválido: confira os 15 números.' })
    const a = aparelhos.find((x) => x.imei === imei || x.imei2 === imei)
    setUltimo({ imei, aparelhoId: a?.id ?? null })
    if (lidos.includes(imei)) return setAviso({ tipo: 'repetido', texto: 'Esse IMEI já foi lido.' })
    setLidos((l) => [imei, ...l])
    const naLoja = a && (a.status === 'em_estoque' || a.status === 'reservado')
    setAviso(naLoja ? { tipo: 'ok', texto: `Conferido: ${a!.nome}` } : { tipo: 'erro', texto: a ? `${a.nome} não devia estar aqui (está como ${a.status.replace(/_/g, ' ')})` : 'Esse IMEI não está no estoque' })
  }

  function digitar(e: FormEvent) {
    e.preventDefault()
    registrar(digitado)
    setDigitado('')
  }

  if (loading) return <LoadingSpinner />
  return (
    <div className="space-y-4">
      <EstoqueSubNav />
      <div>
        <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-grafite">Inventário</h2>
        <p className="mt-0.5 text-[13.5px] leading-snug text-suave">Leia o IMEI de cada aparelho que está com você (código de barras da caixa ou o número na tela Sobre). O app confere com o estoque e mostra a restrição na hora.</p>
      </div>

      <section className="rounded-3xl border border-linha bg-papel p-4 sm:p-5" data-inventario>
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-[15px] font-semibold text-grafite" data-inventario-placar>
            {r.conferidos.length} de {totalNaLoja} conferidos
          </p>
          {lidos.length > 0 && (
            <button type="button" onClick={() => (setLidos([]), setAviso(null), setUltimo(null))} className="text-[13px] font-medium text-suave underline underline-offset-2" data-inventario-recomecar>
              Começar de novo
            </button>
          )}
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-vitrine">
          <div className="h-full rounded-full bg-profit transition-[width]" style={{ width: `${totalNaLoja ? (r.conferidos.length / totalNaLoja) * 100 : 0}%` }} />
        </div>
        <div className="mt-4">
          <BotaoLerImei titulo="Ler o IMEI do aparelho" largo aoLer={registrar} rotulo="Ler IMEI pela câmera" />
        </div>
        <form onSubmit={digitar} className="mt-2 flex gap-2">
          <input
            value={digitado}
            onChange={(e) => setDigitado(e.target.value)}
            inputMode="numeric"
            placeholder="Ou digite os 15 números"
            className="min-w-0 flex-1 rounded-xl border border-linha-forte bg-papel px-3.5 py-2.5 text-[15px] tabular-nums text-grafite"
            data-inventario-digitar
          />
          <button type="submit" className="min-h-11 rounded-full bg-grafite px-4 text-[14px] font-medium text-creme">
            Conferir
          </button>
        </form>
        {aviso && (
          <p role="status" className={`mt-2 text-[13.5px] font-medium ${aviso.tipo === 'ok' ? 'text-profit' : aviso.tipo === 'repetido' ? 'text-suave' : 'text-loss'}`} data-inventario-aviso>
            {aviso.texto}
          </p>
        )}
        {ultimo && <RestricaoImei key={ultimo.imei} imei={ultimo.imei} aparelhoId={ultimo.aparelhoId} />}
      </section>

      {r.sobrando.length > 0 && (
        <section className="rounded-3xl border border-loss/40 bg-loss/[0.06] p-4" data-inventario-sobrando>
          <h3 className="text-[15px] font-semibold text-grafite">Sobrando ({r.sobrando.length})</h3>
          <p className="text-[12.5px] text-suave">Apareceu com você, mas o sistema diz outra coisa. Confira o cadastro.</p>
          <ul className="mt-2 divide-y divide-linha">
            {r.sobrando.map((s) => (
              <li key={s.imei} className="py-2 text-[13px]">
                <p className="font-medium text-grafite">{s.nome ?? 'IMEI sem cadastro'}</p>
                <p className="text-suave">
                  final {s.imei.slice(-4)} · {s.motivo}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="rounded-3xl border border-linha bg-papel p-4" data-inventario-faltando>
        <h3 className="text-[15px] font-semibold text-grafite">Faltando ({r.faltando.length})</h3>
        <p className="text-[12.5px] text-suave">Está na loja pelo sistema e ainda não foi lido.</p>
        {r.faltando.length === 0 ? (
          <p className="mt-2 text-[13.5px] font-medium text-profit">{totalNaLoja ? 'Tudo conferido. O estoque bate.' : 'Nenhum aparelho na loja pelo sistema.'}</p>
        ) : (
          <ul className="mt-2 divide-y divide-linha">
            {r.faltando.map((f) => (
              <li key={f.id} className="flex justify-between gap-3 py-2 text-[13px]">
                <span className="min-w-0 truncate text-grafite">{f.nome}</span>
                <span className="shrink-0 text-suave">{f.imei ? `final ${f.imei.slice(-4)}` : 'sem IMEI'}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {r.conferidos.length > 0 && (
        <section className="rounded-3xl border border-linha bg-papel p-4" data-inventario-conferidos>
          <h3 className="text-[15px] font-semibold text-grafite">Conferidos ({r.conferidos.length})</h3>
          <ul className="mt-2 divide-y divide-linha">
            {r.conferidos.map((c) => (
              <li key={c.id} className="flex justify-between gap-3 py-2 text-[13px]">
                <span className="min-w-0 truncate text-grafite">{c.nome}</span>
                <span className="shrink-0 text-profit">ok · final {c.imei.slice(-4)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
