import { useEffect, useState, type FormEvent } from 'react'
import { BotaoWhatsapp } from '../components/loja/BotaoWhatsapp'
import { linkContato } from '../lib/contato'
import { mensagemVender, type PedidoDeVenda } from '../lib/extras'
import { copiarTexto } from '../../lib/copiar'
import { useLoja } from '../contexto'
import { definirTitulo } from './LojaLayout'

const campo = 'mt-1 h-12 w-full rounded-2xl border border-linha-forte bg-papel px-3.5 text-[16px] text-grafite'

/** "Vender meu iPhone": a pessoa preenche e a mensagem vai pronta para a loja. */
export function LojaVender() {
  const { config } = useLoja()
  const [p, setP] = useState<PedidoDeVenda>({ modelo: '', capacidade: '', bateria: '', estado: '', quer: 'vender' })
  const [pronto, setPronto] = useState(false)
  const [copiado, setCopiado] = useState(false)
  useEffect(() => definirTitulo('Vender meu iPhone'), [])
  const mudar = (parte: Partial<PedidoDeVenda>) => {
    setP({ ...p, ...parte })
    setPronto(false)
  }
  const canal = config.whatsapp ? 'whatsapp' : 'instagram'
  const mensagem = mensagemVender(p)

  function montar(e: FormEvent) {
    e.preventDefault()
    setPronto(true)
    // No Instagram o link não leva o texto: copia para a pessoa colar.
    if (!config.whatsapp) void copiarTexto(mensagem).then(setCopiado)
  }

  return (
    <div className="mx-auto max-w-xl px-5 py-8" data-loja-vender>
      <h1 className="text-[26px] font-medium tracking-[-0.02em] text-grafite">Vender meu iPhone</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-suave">
        Conte como é o aparelho. A gente compra ou, se preferir, vende para você por uma comissão. O valor é combinado depois de ver o aparelho.
      </p>
      <form onSubmit={montar} className="mt-6 space-y-4">
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="O que você quer">
          {(
            [
              ['vender', 'Vender para a loja'],
              ['consignar', 'A loja vende para mim'],
            ] as const
          ).map(([v, rotulo]) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={p.quer === v}
              onClick={() => mudar({ quer: v })}
              className={`min-h-12 rounded-2xl border px-3 text-[14px] font-medium ${p.quer === v ? 'border-grafite bg-grafite text-creme' : 'border-linha-forte text-grafite'}`}
            >
              {rotulo}
            </button>
          ))}
        </div>
        <label className="block text-[14px] text-suave">
          Modelo
          <input required className={campo} placeholder="iPhone 13" value={p.modelo} onChange={(e) => mudar({ modelo: e.target.value })} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-[14px] text-suave">
            Capacidade
            <select className={campo} value={p.capacidade} onChange={(e) => mudar({ capacidade: e.target.value })}>
              <option value="">Não sei</option>
              {['64 GB', '128 GB', '256 GB', '512 GB', '1 TB'].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="block text-[14px] text-suave">
            Bateria (%)
            <input className={campo} inputMode="numeric" placeholder="87" value={p.bateria} onChange={(e) => mudar({ bateria: e.target.value })} />
          </label>
        </div>
        <label className="block text-[14px] text-suave">
          Como ele está
          <textarea className={`${campo} h-24 py-2.5`} placeholder="Marcas, tela trocada, o que vem junto" value={p.estado} onChange={(e) => mudar({ estado: e.target.value })} />
        </label>
        {!pronto ? (
          <button type="submit" className="h-12 w-full rounded-full bg-grafite text-[15px] font-medium text-creme">
            Montar mensagem
          </button>
        ) : (
          <div className="space-y-3 rounded-[20px] border border-linha bg-papel p-4" data-vender-pronto>
            <p className="whitespace-pre-line text-[14px] text-grafite">{mensagem}</p>
            {!config.whatsapp && <p className="text-[13px] text-suave">{copiado ? 'Mensagem copiada. É só colar na conversa.' : 'Copie o texto acima e cole na conversa.'}</p>}
            <BotaoWhatsapp href={linkContato(config, mensagem)} canal={canal} className="w-full">
              {canal === 'whatsapp' ? 'Enviar no WhatsApp' : 'Abrir o Instagram'}
            </BotaoWhatsapp>
          </div>
        )}
      </form>
    </div>
  )
}
