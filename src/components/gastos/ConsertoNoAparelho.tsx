import { useEffect, useMemo, useState } from 'react'
import { ErrorMessage } from '../ErrorMessage'
import { inputClass } from '../Field'
import { formatBRL } from '../../lib/format'
import { normalizar } from '../../lib/buscaUniversal'
import { lerAparelhosParaConserto, somarConsertoNoAparelho, type AparelhoParaConserto } from '../../lib/gastosApi'

// Conserto de aparelho do estoque (pedido do Pedro, 26/12/2026): não é gasto da loja, soma no custo
// daquele aparelho. Assim o lucro da venda dele sai certo e o gasto do mês não fica inflado.

function nomeDoAparelho(a: AparelhoParaConserto): string {
  const partes = [a.nome || a.modelo, a.capacidade_gb ? `${a.capacidade_gb} GB` : null, a.cor].filter(Boolean)
  return partes.join(' · ')
}

export function ConsertoNoAparelho({ valor, descricao, onVoltar, onSomado }: { valor: number; descricao: string; onVoltar: () => void; onSomado: (texto: string) => void }) {
  const [aparelhos, setAparelhos] = useState<AparelhoParaConserto[] | null>(null)
  const [busca, setBusca] = useState('')
  const [escolhido, setEscolhido] = useState<AparelhoParaConserto | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    let vivo = true
    void lerAparelhosParaConserto().then((l) => vivo && setAparelhos(l))
    return () => {
      vivo = false
    }
  }, [])

  const lista = useMemo(() => {
    const t = normalizar(busca)
    return (aparelhos ?? []).filter((a) => !t || normalizar(`${a.identificador ?? ''} ${a.nome} ${a.modelo} ${a.capacidade_gb ?? ''} ${a.cor ?? ''}`).includes(t))
  }, [aparelhos, busca])

  async function somar() {
    if (!escolhido) return
    setErro(null)
    setSalvando(true)
    const r = await somarConsertoNoAparelho(escolhido.id, descricao, valor)
    setSalvando(false)
    if (r.error) return setErro(r.error)
    const codigo = escolhido.identificador ? `${escolhido.identificador} · ` : ''
    onSomado(`Somei ${formatBRL(valor)} de "${descricao}" no custo do ${codigo}${nomeDoAparelho(escolhido)}. Custo extra dele agora: ${formatBRL(r.total ?? 0)}.`)
  }

  return (
    <div className="space-y-4" data-conserto>
      <div className="rounded-2xl bg-vitrine px-4 py-3">
        <p className="text-[13px] text-suave">Conserto</p>
        <p className="text-[17px] font-semibold text-grafite">
          {descricao} · <span className="tabular-nums">{formatBRL(valor)}</span>
        </p>
        <p className="mt-0.5 text-[12.5px] text-suave">Não entra nos gastos do mês: soma no custo do aparelho escolhido.</p>
      </div>

      <input type="search" placeholder="Procurar pelo código, modelo ou cor" value={busca} onChange={(e) => setBusca(e.target.value)} className={inputClass} aria-label="Procurar aparelho" data-conserto-busca />

      {aparelhos === null ? (
        <p className="py-6 text-center text-[14px] text-suave">Carregando o estoque…</p>
      ) : lista.length === 0 ? (
        <p className="py-6 text-center text-[14px] text-suave">{aparelhos.length === 0 ? 'Nenhum aparelho no estoque agora. Conserto de aparelho já vendido é gasto de Garantia.' : 'Nenhum aparelho com esse nome.'}</p>
      ) : (
        <ul className="max-h-[40dvh] space-y-2 overflow-y-auto" role="radiogroup" aria-label="Aparelho">
          {lista.map((a) => {
            const ativo = escolhido?.id === a.id
            return (
              <li key={a.id}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={ativo}
                  onClick={() => setEscolhido(a)}
                  className={`flex w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition-colors ${ativo ? 'border-grafite bg-grafite text-creme' : 'border-linha bg-papel text-grafite hover:border-grafite'}`}
                  data-conserto-aparelho={a.id}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[14.5px] font-medium">{nomeDoAparelho(a)}</span>
                    <span className={`block text-[12.5px] ${ativo ? 'text-creme/80' : 'text-suave'}`}>
                      {a.identificador ? `${a.identificador} · ` : ''}
                      {a.status === 'reservado' ? 'Reservado' : a.status === 'devolvido' ? 'Devolvido' : 'No estoque'}
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {erro && <ErrorMessage message={erro} />}

      <div className="grid gap-2">
        <button type="button" disabled={!escolhido || salvando} onClick={() => void somar()} className="min-h-12 rounded-full bg-grafite px-4 text-[15px] font-medium text-creme disabled:opacity-50" data-conserto-somar>
          {salvando ? 'Somando…' : escolhido ? `Somar ${formatBRL(valor)} no custo deste aparelho` : 'Escolha o aparelho'}
        </button>
        <button type="button" onClick={onVoltar} className="min-h-11 rounded-full border border-linha-forte bg-papel px-4 text-[14px] font-medium text-grafite">
          Voltar e lançar como gasto
        </button>
      </div>
    </div>
  )
}
