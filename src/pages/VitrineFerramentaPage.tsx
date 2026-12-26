import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Card, CardLabel } from '../components/Card'
import { ConsultaImei, SimuladorParcelas } from '../components/IntegracoesPanel'
import { NotaFiscal } from '../components/NotaFiscal'
import { DepreciacaoModelosManager } from '../components/DepreciacaoModelosManager'
import { MembrosLojaManager } from '../components/MembrosLojaManager'
import { FERRAMENTAS_LOJA, type FerramentaLoja } from '../lib/ferramentasLoja'

/**
 * Ferramentas da Loja, cada uma com página própria e linha própria em Loja › Mais
 * (pedido do Pedro, 24/12/2026: as Integrações extras saíram de um lugar só e foram para o Mais).
 */
function Conteudo({ ferramenta }: { ferramenta: FerramentaLoja }): ReactNode {
  switch (ferramenta) {
    case 'parcelas':
      return <SimuladorParcelas />
    case 'imei':
      return <ConsultaImei />
    case 'nota-fiscal':
      return (
        <>
          <ol className="space-y-1 text-[13.5px] leading-snug text-slate-600">
            <li>1. Escolha a venda. Tudo o que a plataforma já tem vem preenchido.</li>
            <li>2. Confira, complete o que faltar e ajuste o valor e a forma de pagamento se precisar.</li>
            <li>3. Toque em &quot;Gerar a nota fiscal em PDF&quot;: o PDF sai pronto, no modelo da conversa NOTA FISCAL, e fica no histórico.</li>
          </ol>
          <NotaFiscal />
        </>
      )
    case 'depreciacao':
      return <DepreciacaoModelosManager embutido />
    case 'membros':
      return <MembrosLojaManager embutido />
  }
}

export function VitrineFerramentaPage({ ferramenta }: { ferramenta: FerramentaLoja }) {
  const f = FERRAMENTAS_LOJA[ferramenta]
  return (
    <div className="space-y-4 pb-6">
      <Link to="/estoque/vitrine" className="-ml-1 inline-flex min-h-11 items-center rounded-2xl px-1 text-[17px] font-semibold text-slate-700 hover:text-slate-900">
        ← Loja
      </Link>
      <div>
        <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-slate-900">{f.titulo}</h2>
        <p className="mt-1 text-[14px] text-suave">{f.descricao}.</p>
      </div>
      <Card as="section">
        <CardLabel>{f.titulo}</CardLabel>
        <div className="space-y-3">
          <Conteudo ferramenta={ferramenta} />
        </div>
      </Card>
    </div>
  )
}
