import { formatBRL } from '../../lib/format'
import { useValoresOcultos } from '../../hooks/useValoresOcultos'
import type { MargemComparada, RankingMes } from '../../lib/inicioMes'

// Ranking do mês e lucro real × esperado na compra (pedido do Pedro, 25/12/2026, noite).

const dias = (n: number) => (n === 0 ? 'no mesmo dia' : `em ${n} ${n === 1 ? 'dia' : 'dias'}`)

export function RankingMesCard({ ranking, nomeMes }: { ranking: RankingMes; nomeMes: string }) {
  const { moeda } = useValoresOcultos()
  const linhas = [
    { id: 'lucro', rotulo: 'Mais lucro', item: ranking.maiorLucro, valor: ranking.maiorLucro ? moeda(formatBRL(ranking.maiorLucro.lucro)) : '' },
    { id: 'rapido', rotulo: 'Vendeu mais rápido', item: ranking.maisRapido, valor: ranking.maisRapido ? dias(ranking.maisRapido.dias!) : '' },
    { id: 'lento', rotulo: 'Demorou mais', item: ranking.maisLento, valor: ranking.maisLento ? dias(ranking.maisLento.dias!) : '' },
  ].filter((l) => l.item)
  return (
    <section className="rounded-3xl border border-linha bg-papel p-4 sm:p-5" aria-label={`Ranking de ${nomeMes}`} data-ranking-mes>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-[15px] font-semibold text-grafite">Ranking de {nomeMes}</h3>
        <span className="text-[12.5px] text-suave">{ranking.total} {ranking.total === 1 ? 'aparelho vendido' : 'aparelhos vendidos'}</span>
      </div>
      {linhas.length ? (
        <ol className="mt-3 space-y-2">
          {linhas.map((l, i) => (
            <li key={l.id} className="flex items-center gap-3 rounded-2xl bg-creme px-3 py-2.5" data-ranking={l.id}>
              <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-[12px] font-semibold ${i === 0 ? 'bg-grafite text-creme' : 'bg-linha text-grafite'}`} aria-hidden="true">
                {i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[12px] text-suave">{l.rotulo}</p>
                <p className="truncate text-[14px] font-medium text-grafite">{l.item!.nome}</p>
              </div>
              <span className="shrink-0 text-[14px] font-semibold tabular-nums text-grafite">{l.valor}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-2 text-[13px] text-suave">Nenhum aparelho vendido neste mês ainda.</p>
      )}
    </section>
  )
}

export function MargemRealCard({ margem, nomeMes }: { margem: MargemComparada | null; nomeMes: string }) {
  const { moeda, ocultos } = useValoresOcultos()
  if (!margem) return null
  const max = Math.max(1, margem.mediaReal, margem.mediaEstimada)
  return (
    <section className="rounded-3xl border border-linha bg-papel p-4 sm:p-5" aria-label="Lucro real contra o esperado na compra" data-margem-real>
      <h3 className="text-[15px] font-semibold text-grafite">Lucro real × esperado na compra</h3>
      <p className="mt-0.5 text-[12.5px] text-suave">Vendidos em {nomeMes}. O esperado é o preço sugerido do cadastro menos o custo.</p>
      {margem.itens.length ? (
        <>
          <div className="mt-3 space-y-2" aria-hidden={ocultos}>
            {[
              { id: 'real', rotulo: 'Real (média)', valor: margem.mediaReal, cor: margem.mediaReal >= margem.mediaEstimada ? 'bg-profit' : 'bg-terracota' },
              { id: 'esperado', rotulo: 'Esperado (média)', valor: margem.mediaEstimada, cor: 'bg-suave/50' },
            ].map((b) => (
              <div key={b.id} data-margem-barra={b.id}>
                <div className="flex items-baseline justify-between text-[12.5px]">
                  <span className="text-suave">{b.rotulo}</span>
                  <span className="font-semibold tabular-nums text-grafite">{moeda(formatBRL(b.valor))}</span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-creme">
                  <div className={`h-full rounded-full ${b.cor}`} style={{ width: `${ocultos ? 0 : Math.max(2, (Math.max(0, b.valor) / max) * 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[13px] leading-snug text-grafite" data-margem-acerto>
            Em {Math.round(margem.acerto * 100)}% das vendas o lucro ficou igual ou acima do esperado.
            {margem.mediaReal < margem.mediaEstimada ? ' Abaixo do esperado: pague menos na compra ou suba o preço sugerido.' : ''}
          </p>
          <ul className="mt-2 divide-y divide-linha">
            {margem.itens.slice(0, 4).map((i) => (
              <li key={`${i.vendaId}-${i.aparelhoId}`} className="flex items-center justify-between gap-3 py-2 text-[13px]" data-margem-item>
                <span className="min-w-0 truncate text-grafite">{i.nome}</span>
                <span className={`shrink-0 font-semibold tabular-nums ${ocultos || i.diferenca === 0 ? 'text-suave' : i.diferenca < 0 ? 'text-loss' : 'text-profit'}`}>
                  {i.diferenca === 0 ? 'no esperado' : ocultos ? moeda('') : `${i.diferenca > 0 ? '+' : '−'}${formatBRL(Math.abs(i.diferenca))}`}
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="mt-2 text-[13px] text-suave">As vendas do mês não tinham preço sugerido no cadastro, então não dá para comparar.</p>
      )}
      {margem.semEstimativa > 0 && margem.itens.length > 0 && (
        <p className="mt-1 text-[12px] text-suave">
          {margem.semEstimativa} {margem.semEstimativa === 1 ? 'venda ficou' : 'vendas ficaram'} de fora (sem preço sugerido no cadastro).
        </p>
      )}
    </section>
  )
}
