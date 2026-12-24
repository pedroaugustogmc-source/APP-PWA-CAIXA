import { useState } from 'react'
import { Button } from './Button'
import { aparelhoDoGuia, guiasDeLiberacao, ORDEM_GUIAS, type AparelhoGuia } from '../lib/guiaNotificacoes'
import { appInstalado } from '../lib/push'

/**
 * Aparece quando o aparelho bloqueou as notificações. Mostra o passo a passo do aparelho
 * em uso e deixa trocar para outro (iPhone, Android, computador...).
 */
export function GuiaLiberarNotificacoes({ processando, onTentarDeNovo }: { processando: boolean; onTentarDeNovo: () => void }) {
  const detectado = aparelhoDoGuia(navigator.userAgent, appInstalado())
  const [escolhido, setEscolhido] = useState<AparelhoGuia>(detectado)
  const guias = guiasDeLiberacao()
  const guia = guias[escolhido]

  return (
    <div className="mt-3 rounded-2xl bg-vitrine px-4 py-4" data-guia-notificacoes={escolhido}>
      <p className="text-[14.5px] font-medium text-grafite">As notificações estão bloqueadas neste aparelho.</p>
      <p className="mt-1 text-[13.5px] leading-snug text-suave">
        Quando alguém toca em &quot;Bloquear&quot;, o site não pode perguntar de novo. Leva um minuto para liberar:
      </p>

      <label className="mt-3 block text-[12px] font-medium text-suave" htmlFor="guia-aparelho">
        Seu aparelho
      </label>
      <select
        id="guia-aparelho"
        className="mt-1 min-h-10 w-full rounded-xl border border-linha-forte bg-papel px-3 text-[14px] text-grafite"
        value={escolhido}
        onChange={(e) => setEscolhido(e.target.value as AparelhoGuia)}
      >
        {ORDEM_GUIAS.map((k) => (
          <option key={k} value={k}>
            {guias[k].titulo}
            {k === detectado ? ' (este aparelho)' : ''}
          </option>
        ))}
      </select>

      <ol className="mt-3 space-y-2">
        {guia.passos.map((p, i) => (
          <li key={i} className="flex gap-3 text-[14px] leading-snug text-grafite">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-grafite text-[12px] font-medium text-creme">{i + 1}</span>
            <span className="pt-0.5">{p}</span>
          </li>
        ))}
      </ol>
      {guia.seNaoChegar && <p className="mt-3 text-[13px] leading-snug text-suave">{guia.seNaoChegar}</p>}

      <Button variant="primary" size="sm" className="mt-4" disabled={processando} onClick={onTentarDeNovo}>
        {processando ? 'Conferindo…' : 'Já liberei, tentar de novo'}
      </Button>
    </div>
  )
}
