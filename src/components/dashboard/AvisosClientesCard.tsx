import { enderecoPublico } from '../../lib/enderecoPublico'
import { Link } from 'react-router-dom'
import { useVitrine } from '../../hooks/useVitrine'
import { avisosDeDesfecho, avisosNaTela } from '../../lib/avisosChegaram'
import { rotuloCapacidade } from '../../lib/vitrine'

/** No Início: chegou o que um cliente pediu, ou um aparelho avisado foi reservado/vendido. Leva para a Vitrine. */
export function AvisosClientesCard() {
  const v = useVitrine(true, true)
  const p = v.painel
  if (!p) return null
  const chegaram = avisosNaTela(p.avisos, p.aparelhos, (s) => p.modelos.get(s)?.linha, enderecoPublico()).filter((a) => a.chegou).length
  const desfechos = avisosDeDesfecho(p.avisos, p.aparelhos, (s) => p.modelos.get(s)?.linha, (s) => p.modelos.get(s)?.nome ?? s, rotuloCapacidade).length
  if (chegaram === 0 && desfechos === 0) return null
  const partes = [
    chegaram > 0 ? `chegou o que ${chegaram === 1 ? '1 cliente pediu' : `${chegaram} clientes pediram`}` : null,
    desfechos > 0 ? `${desfechos === 1 ? '1 cliente avisado precisa' : `${desfechos} clientes avisados precisam`} saber que o aparelho já foi` : null,
  ].filter(Boolean)
  return (
    <Link
      to="/estoque/vitrine"
      className="block rounded-xl border border-profit/30 bg-profit/10 px-4 py-3 text-sm font-medium text-profit transition-colors hover:bg-profit/15"
    >
      Clientes para avisar: {partes.join(' e ')}. Toque para mandar as mensagens prontas.
    </Link>
  )
}
