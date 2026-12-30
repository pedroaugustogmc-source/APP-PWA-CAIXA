import { useEffect, useState, type ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { definirTitulo } from './LojaLayout'

// Acompanhar consignação (aprovado pelo Pedro, 25/12/2026, noite: "SIM, PRA MIM ACOMPANHAR").
// Página só de leitura, aberta pelo link secreto de cada consignação: o andamento do aparelho, os valores
// combinados e o repasse. Nada de cliente, CPF, telefone ou IMEI.

interface Publica {
  codigo: string
  loja: string | null
  aparelho: string | null
  cor: string | null
  capacidade_gb: number | null
  status: 'na_loja' | 'vendido' | 'repassado' | 'devolvido'
  entrada_em: string
  vence_em: string
  preco_anuncio: number
  preco_minimo: number
  comissao_pct: number
  comissao_minima: number
  valor_venda: number | null
  repasse: number | null
  repasse_ate: string | null
  repassado_em: string | null
  devolvido_em: string | null
  fotos: number
}

const real = (v: number | null) =>
  v === null
    ? '—'
    : Number(v)
        .toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
        .replace(/\u00a0/g, ' ')
const dataBr = (d: string | null) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : '—')
const STATUS: Record<Publica['status'], string> = {
  na_loja: 'À venda na loja',
  vendido: 'Vendido: repasse a caminho',
  repassado: 'Vendido e repassado',
  devolvido: 'Devolvido ao dono',
}

function Moldura({ children }: { children: ReactNode }) {
  return <div className="min-h-dvh bg-creme font-sans text-grafite antialiased">{children}</div>
}

export function LojaConsignado() {
  const { token = '' } = useParams<{ token: string }>()
  const [estado, setEstado] = useState<{ tipo: 'carregando' } | { tipo: 'nada' } | { tipo: 'ok'; c: Publica }>({ tipo: 'carregando' })

  useEffect(() => {
    definirTitulo('Acompanhar consignação')
    if (!/^[0-9a-f-]{36}$/i.test(token)) return setEstado({ tipo: 'nada' })
    let vivo = true
    void (
      supabase as unknown as {
        rpc: (f: string, a: Record<string, unknown>) => PromiseLike<{ data: Publica | null; error: unknown }>
      }
    )
      .rpc('consignacao_publica', { p_token: token })
      .then(({ data, error }) => vivo && setEstado(error || !data ? { tipo: 'nada' } : { tipo: 'ok', c: data }))
    return () => {
      vivo = false
    }
  }, [token])

  if (estado.tipo === 'carregando')
    return (
      <Moldura>
        <p className="py-16 text-center text-[15px] text-suave">Carregando…</p>
      </Moldura>
    )
  if (estado.tipo === 'nada')
    return (
      <Moldura>
        <div className="mx-auto max-w-md px-5 py-16 text-center" data-consignado-indisponivel>
          <p className="text-[17px] font-semibold text-grafite">Link não encontrado</p>
          <p className="mt-1 text-[14.5px] text-suave">Confira se o link veio inteiro. Se continuar, fale com a loja.</p>
        </div>
      </Moldura>
    )
  const c = estado.c
  const etapas = [
    { feito: true, titulo: 'Entrou na loja', quando: dataBr(c.entrada_em) },
    {
      feito: c.status !== 'na_loja' && c.status !== 'devolvido',
      titulo: 'Vendido',
      quando: c.valor_venda !== null ? `por ${real(c.valor_venda)}` : '',
    },
    {
      feito: c.status === 'repassado',
      titulo: 'Repasse feito',
      quando: c.repassado_em ? dataBr(c.repassado_em) : c.repasse_ate ? `até ${dataBr(c.repasse_ate)}` : '',
    },
  ]
  return (
    <Moldura>
      <div className="mx-auto max-w-xl space-y-4 px-4 py-8" data-consignado-publico>
        <div>
          <p className="text-[12.5px] font-semibold tracking-[0.04em] text-suave">
            {c.codigo}
            {c.loja ? ` · ${c.loja}` : ''}
          </p>
          <h1 className="mt-1 text-[24px] font-semibold leading-tight tracking-[-0.01em] text-grafite">{c.aparelho ?? 'Aparelho consignado'}</h1>
          <p className="mt-1 inline-block rounded-full bg-vitrine px-3 py-1 text-[13px] font-medium text-grafite" data-consignado-status={c.status}>
            {STATUS[c.status]}
          </p>
        </div>

        {c.status !== 'devolvido' ? (
          <ol className="space-y-3 rounded-3xl border border-linha bg-papel p-5">
            {etapas.map((e, i) => (
              <li key={e.titulo} className="flex items-start gap-3">
                <span
                  className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-[12px] font-semibold ${e.feito ? 'bg-grafite text-creme' : 'border border-linha-forte text-suave'}`}
                >
                  {e.feito ? '✓' : i + 1}
                </span>
                <div>
                  <p className={`text-[15px] font-medium ${e.feito ? 'text-grafite' : 'text-suave'}`}>{e.titulo}</p>
                  {e.quando && <p className="text-[13px] text-suave">{e.quando}</p>}
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className="rounded-3xl border border-linha bg-papel p-5 text-[15px] text-grafite">Devolvido ao dono em {dataBr(c.devolvido_em)}.</p>
        )}

        <dl className="divide-y divide-linha rounded-3xl border border-linha bg-papel px-5 text-[14.5px]">
          {[
            ['Preço de anúncio', real(c.preco_anuncio)],
            ['Preço mínimo combinado', real(c.preco_minimo)],
            ['Comissão da loja', `${String(c.comissao_pct).replace('.', ',')}% (mínimo ${real(c.comissao_minima)})`],
            ...(c.status === 'na_loja' ? [['Prazo combinado', `até ${dataBr(c.vence_em)}`]] : []),
            ...(c.repasse !== null ? [['Repasse ao dono', real(c.repasse)]] : []),
            ['Fotos de entrada registradas', String(c.fotos)],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 py-3">
              <dt className="text-suave">{k}</dt>
              <dd className="text-right font-medium tabular-nums text-grafite">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="text-center text-[12.5px] text-suave">Página só de leitura, atualizada na hora. Guarde este link para acompanhar.</p>
      </div>
    </Moldura>
  )
}
