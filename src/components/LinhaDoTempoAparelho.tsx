import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { souDonoDaLoja } from '../lib/donoDaLoja'
import { dataCurta, diasAteVender, montarLinhaDoTempo, type EventoLinha, type FontesLinha } from '../lib/linhaDoTempo'

// Linha do tempo do aparelho vendido (fila aprovada pelo Pedro). Só o dono vê (tem custo e cliente).
const db = () => supabase as unknown as SupabaseClient

export async function lerFontesLinha(aparelho: { id: string; data_compra: string | null; custo_compra: number | null }): Promise<FontesLinha> {
  const [cons, conf, anun, itens] = await Promise.all([
    db().from('consignacoes').select('numero, dono_nome, entrada_em, repassado_em, repasse, devolvido_em').eq('aparelho_id', aparelho.id).order('criado_em', { ascending: false }).limit(1),
    db().from('conferencias_compra').select('criado_em, concluida_em').eq('aparelho_id', aparelho.id).limit(1),
    db().from('vitrine_aparelhos').select('codigo, criado_em, publicado_em, preco_mudou_em, preco_centavos, preco_anterior_centavos, reservado_em').eq('aparelho_id', aparelho.id).order('criado_em', { ascending: true }).limit(1),
    db().from('venda_itens').select('venda_id, preco_unitario').eq('aparelho_id', aparelho.id).limit(1),
  ])
  const item = (itens.data?.[0] ?? null) as { venda_id: string; preco_unitario: number } | null
  let venda: FontesLinha['venda'] = null
  let notas: FontesLinha['notas'] = []
  if (item) {
    const [v, n] = await Promise.all([
      db().from('vendas').select('data_venda, cliente_nome').eq('id', item.venda_id).maybeSingle(),
      db().from('comprovantes_venda').select('numero, criado_em, situacao, cancelado_em').eq('venda_id', item.venda_id).order('criado_em', { ascending: true }),
    ])
    const vv = v.data as { data_venda: string; cliente_nome: string | null } | null
    if (vv) venda = { data_venda: vv.data_venda, preco: Number(item.preco_unitario), cliente_nome: vv.cliente_nome }
    // Sem a tabela de notas (banco antigo), segue sem elas.
    notas = n.error ? [] : ((n.data ?? []) as NonNullable<FontesLinha['notas']>)
  }
  return {
    aparelho: { data_compra: aparelho.data_compra, custo_compra: aparelho.custo_compra },
    consignacao: (cons.data?.[0] ?? null) as FontesLinha['consignacao'],
    conferencia: (conf.data?.[0] ?? null) as FontesLinha['conferencia'],
    anuncio: (anun.data?.[0] ?? null) as FontesLinha['anuncio'],
    venda,
    notas,
  }
}

const COR: Record<EventoLinha['tipo'], string> = {
  compra: 'bg-grafite',
  consignacao: 'bg-grafite',
  conferencia: 'bg-ok',
  anuncio: 'bg-suave',
  publicado: 'bg-suave',
  preco: 'bg-alerta',
  reserva: 'bg-alerta',
  venda: 'bg-terracota',
  nota: 'bg-grafite',
  nota_cancelada: 'bg-loss',
  repasse: 'bg-ok',
  devolvido: 'bg-suave',
}

export function LinhaDoTempoAparelho({ aparelho }: { aparelho: { id: string; data_compra: string | null; custo_compra: number | null } }) {
  const [estado, setEstado] = useState<{ fontes: FontesLinha } | 'carregando' | 'escondido' | 'erro'>('carregando')
  useEffect(() => {
    let vivo = true
    void (async () => {
      try {
        if (!(await souDonoDaLoja())) return vivo && setEstado('escondido')
        const fontes = await lerFontesLinha(aparelho)
        if (vivo) setEstado({ fontes })
      } catch {
        if (vivo) setEstado('erro')
      }
    })()
    return () => {
      vivo = false
    }
    // Só refaz quando muda o aparelho.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aparelho.id, aparelho.data_compra, aparelho.custo_compra])
  if (estado === 'escondido') return null
  return (
    <section className="space-y-3 rounded-3xl border border-linha bg-papel p-4" aria-label="Linha do tempo do aparelho" data-linha-do-tempo>
      <div>
        <h3 className="text-[12.5px] font-semibold uppercase tracking-[0.08em] text-suave">Linha do tempo</h3>
        {typeof estado === 'object' && diasAteVender(estado.fontes) !== null && (
          <p className="mt-0.5 text-[13px] text-suave" data-dias-ate-vender>
            {diasAteVender(estado.fontes) === 0 ? 'Vendido no mesmo dia em que entrou' : `${diasAteVender(estado.fontes)} ${diasAteVender(estado.fontes) === 1 ? 'dia' : 'dias'} da entrada à venda`}
          </p>
        )}
      </div>
      {estado === 'carregando' && <p className="text-[13px] text-suave">Montando a história do aparelho…</p>}
      {estado === 'erro' && <p className="text-[13px] text-loss">Não consegui ler a história agora. Confira a internet.</p>}
      {typeof estado === 'object' && (
        <ol className="relative space-y-3 border-l border-linha pl-4">
          {montarLinhaDoTempo(estado.fontes).map((e, i) => (
            <li key={`${e.tipo}-${i}`} className="relative" data-evento={e.tipo}>
              <span className={`absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full ring-2 ring-papel ${COR[e.tipo]}`} aria-hidden="true" />
              <p className="text-[12px] tabular-nums text-suave">{dataCurta(e.quando)}</p>
              <p className="text-[14px] font-medium text-grafite">{e.titulo}</p>
              {e.detalhe && <p className="text-[13px] text-suave">{e.detalhe}</p>}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
