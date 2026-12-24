import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { EstoqueSubNav } from '../components/EstoqueSubNav'
import { LoadingSpinner } from '../components/LoadingSpinner'
import { ErrorMessage } from '../components/ErrorMessage'
import { useVitrine } from '../hooks/useVitrine'
import { DIAS_NA_LIXEIRA, listarLixeira, restaurarDaLixeira, type ItemLixeira } from '../lib/vitrineApi'
import { rotuloCapacidade } from '../lib/vitrine'
import { tempoDesde } from '../loja/lib/datas'

/** Lixeira da vitrine: o que foi tirado da loja nos últimos 30 dias. Restaurar volta como rascunho, com fotos e dados. */
export function VitrineLixeiraPage() {
  const v = useVitrine(true, false)
  const [itens, setItens] = useState<ItemLixeira[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [ok, setOk] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    if (!v.lojaId) return
    const r = await listarLixeira(v.lojaId)
    setItens(r.itens)
    setErro(r.erro)
  }, [v.lojaId])

  useEffect(() => {
    void carregar()
  }, [carregar])

  async function restaurar(i: ItemLixeira) {
    setOcupado(i.aparelho.id)
    setErro(null)
    setOk(null)
    const r = await restaurarDaLixeira(i.aparelho.id)
    setOcupado(null)
    if (r.erro) return setErro(r.erro)
    setOk(`${i.aparelho.codigo} voltou para a vitrine como rascunho.`)
    await Promise.all([carregar(), v.recarregar()])
  }

  const nome = (i: ItemLixeira) => `${v.painel?.modelos.get(i.aparelho.modelo_slug)?.nome ?? i.aparelho.modelo_slug} ${rotuloCapacidade(i.aparelho.capacidade_gb)} ${i.aparelho.cor}`

  return (
    <div className="space-y-5">
      <EstoqueSubNav />
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-grafite">Lixeira</h2>
        <Link to="/estoque/vitrine" className="text-[14px] font-medium text-grafite underline underline-offset-4">
          Voltar
        </Link>
      </div>
      <p className="text-[14px] text-suave">{`O que foi tirado da loja fica aqui por ${DIAS_NA_LIXEIRA} dias. O aparelho continua no estoque; só sai da vitrine.`}</p>
      {erro && <ErrorMessage message={erro} />}
      {ok && (
        <p role="status" className="rounded-2xl border border-ok/30 bg-ok/5 px-4 py-3 text-[14.5px] text-ok">
          {ok}
        </p>
      )}
      {!itens ? (
        <LoadingSpinner />
      ) : itens.length === 0 ? (
        <p className="rounded-3xl border border-linha bg-papel px-5 py-8 text-center text-[14.5px] text-suave">A lixeira está vazia.</p>
      ) : (
        <ul className="divide-y divide-linha overflow-hidden rounded-3xl border border-linha bg-papel">
          {itens.map((i) => (
            <li key={i.aparelho.id} className="flex flex-wrap items-center gap-3 px-4 py-3.5">
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] text-suave">
                  {i.aparelho.codigo} · na lixeira {tempoDesde(i.aparelho.excluido_em)}
                </span>
                <span className="block truncate text-[15px] font-medium text-grafite">{nome(i)}</span>
                {!i.noEstoque && <span className="block text-[13px] text-alerta">Apagado também do estoque: não dá para restaurar.</span>}
              </span>
              {i.noEstoque && (
                <button
                  type="button"
                  disabled={ocupado === i.aparelho.id}
                  onClick={() => void restaurar(i)}
                  className="inline-flex h-9 items-center rounded-full border border-linha-forte bg-papel px-3.5 text-[13.5px] font-medium text-grafite hover:border-grafite disabled:opacity-50"
                >
                  {ocupado === i.aparelho.id ? 'Restaurando…' : 'Restaurar'}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
