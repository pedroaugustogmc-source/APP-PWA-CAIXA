import { useEffect, useState, type FormEvent } from 'react'
import { useFornecedores } from '../hooks/useFornecedores'
import { supabase } from '../lib/supabase'
import { inputClass } from './Field'
import { ErrorMessage } from './ErrorMessage'
import { Button } from './Button'
import { Card, CardLabel } from './Card'
import type { Fornecedor, TipoFornecedor } from '../types/domain'

const GRUPOS: { tipo: TipoFornecedor; titulo: string; outro: string }[] = [
  { tipo: 'aparelhos', titulo: 'Aparelhos', outro: 'Acessórios' },
  { tipo: 'acessorios', titulo: 'Acessórios', outro: 'Aparelhos' },
]

/** Fornecedores divididos em Aparelhos e Acessórios (pedido do Pedro, 24/12/2026). */
export function FornecedoresManager() {
  const { fornecedores, criar, remover, mudarTipo, error } = useFornecedores()
  const [nomes, setNomes] = useState<Record<TipoFornecedor, string>>({ aparelhos: '', acessorios: '' })
  const [erro, setErro] = useState<string | null>(null)
  // Fornecedor ainda sem tipo: vai para Acessórios só se até hoje forneceu acessório e nenhum aparelho.
  const [uso, setUso] = useState<{ aparelhos: Set<string>; acessorios: Set<string> } | null>(null)

  useEffect(() => {
    let vivo = true
    void Promise.all([
      supabase.from('aparelhos').select('fornecedor_id').not('fornecedor_id', 'is', null),
      supabase.from('acessorios').select('fornecedor_id').not('fornecedor_id', 'is', null),
    ]).then(([ap, ac]) => {
      if (!vivo) return
      const ids = (r: { data: { fornecedor_id: string | null }[] | null }) => new Set((r.data ?? []).map((x) => x.fornecedor_id!).filter(Boolean))
      setUso({ aparelhos: ids(ap), acessorios: ids(ac) })
    })
    return () => {
      vivo = false
    }
  }, [fornecedores.length])

  function tipoDe(f: Fornecedor): TipoFornecedor {
    if (f.tipo) return f.tipo
    if (uso && uso.acessorios.has(f.id) && !uso.aparelhos.has(f.id)) return 'acessorios'
    return 'aparelhos'
  }

  async function adicionar(e: FormEvent, tipo: TipoFornecedor) {
    e.preventDefault()
    const nome = nomes[tipo].trim()
    if (!nome) return
    setErro(null)
    const { error } = await criar({ nome, tipo })
    if (error) setErro(error)
    else setNomes({ ...nomes, [tipo]: '' })
  }

  async function tirar(f: Fornecedor) {
    setErro(null)
    const { error } = await remover(f.id)
    if (error) setErro(error)
  }

  async function mover(f: Fornecedor, para: TipoFornecedor) {
    setErro(null)
    const { error } = await mudarTipo(f.id, para)
    if (error) setErro(error)
  }

  return (
    <Card as="section">
      <CardLabel>Fornecedores</CardLabel>
      <div className="space-y-5">
        {GRUPOS.map((g) => {
          const lista = fornecedores.filter((f) => tipoDe(f) === g.tipo)
          const outroTipo: TipoFornecedor = g.tipo === 'aparelhos' ? 'acessorios' : 'aparelhos'
          return (
            <div key={g.tipo} role="group" aria-label={`Fornecedores de ${g.titulo.toLowerCase()}`}>
              <p className="mb-2 text-[13px] font-semibold uppercase tracking-[0.08em] text-slate-500">
                {g.titulo} <span className="font-medium normal-case tracking-normal text-slate-400">· {lista.length}</span>
              </p>
              <ul className="mb-2.5 flex flex-wrap gap-2">
                {lista.map((f) => (
                  <li key={f.id} className="flex items-center gap-0.5 rounded-full bg-slate-100 py-1 pr-1 pl-3 text-sm text-slate-700">
                    {f.nome}
                    <button
                      type="button"
                      onClick={() => void mover(f, outroTipo)}
                      className="rounded-full px-1.5 py-1 text-[12px] leading-none text-slate-400 transition-colors hover:bg-slate-200 hover:text-slate-700"
                      aria-label={`Mover ${f.nome} para ${g.outro}`}
                      title={`Mover para ${g.outro}`}
                    >
                      ⇄
                    </button>
                    <button
                      type="button"
                      onClick={() => void tirar(f)}
                      className="rounded-full p-1 text-base leading-none text-slate-400 transition-colors hover:bg-slate-200 hover:text-loss"
                      aria-label={`Remover ${f.nome}`}
                    >
                      ×
                    </button>
                  </li>
                ))}
                {lista.length === 0 && <li className="text-sm text-slate-400">Nenhum fornecedor de {g.titulo.toLowerCase()} ainda.</li>}
              </ul>
              <form onSubmit={(e) => void adicionar(e, g.tipo)} className="flex gap-2">
                <input
                  type="text"
                  placeholder={`Fornecedor de ${g.titulo.toLowerCase()}`}
                  aria-label={`Novo fornecedor de ${g.titulo.toLowerCase()}`}
                  value={nomes[g.tipo]}
                  onChange={(e) => setNomes({ ...nomes, [g.tipo]: e.target.value })}
                  className={inputClass}
                />
                <Button type="submit" variant="primary" className="shrink-0">
                  Adicionar
                </Button>
              </form>
            </div>
          )
        })}
      </div>
      <p className="mt-3 text-xs text-slate-500">Toque em ⇄ para passar um fornecedor para o outro grupo.</p>
      {error && <ErrorMessage message={error} />}
      {erro && <ErrorMessage message={erro} />}
    </Card>
  )
}
