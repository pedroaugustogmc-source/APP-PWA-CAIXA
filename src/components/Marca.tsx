import { useState } from 'react'
import { useIdentidade } from '../lib/identidadeVisual'

/**
 * Logo da loja. Com logo enviada (Ajustes › Identidade visual), mostra a logo dela; logo larga
 * (que já tem o nome escrito) aparece sozinha, logo quadrada (só o símbolo) aparece com o nome.
 * Sem logo, o símbolo + nome da PhoneItz, igual ao do site.
 */
export function Marca({ tamanho = 'normal' }: { tamanho?: 'normal' | 'grande' }) {
  const identidade = useIdentidade()
  const [proporcao, setProporcao] = useState<number | null>(null)
  const altura = tamanho === 'grande' ? 40 : 28
  const nome = <span className={`font-medium tracking-[-0.01em] ${tamanho === 'grande' ? 'text-[26px]' : 'text-[19px]'}`}>PhoneItz</span>

  if (identidade?.logo) {
    const larga = proporcao !== null && proporcao >= 1.6
    const alturaLogo = larga ? altura + 4 : altura
    return (
      <span className="inline-flex items-center gap-2.5 text-grafite" data-marca="logo-da-loja">
        <img
          src={identidade.logo}
          alt=""
          height={alturaLogo}
          style={{ height: alturaLogo, width: 'auto', maxWidth: tamanho === 'grande' ? 240 : 150 }}
          className="block object-contain"
          onLoad={(e) => setProporcao(e.currentTarget.naturalWidth / Math.max(1, e.currentTarget.naturalHeight))}
        />
        {!larga && nome}
      </span>
    )
  }

  return (
    <span className="inline-flex items-center gap-2.5 text-grafite">
      <img src="/marca/simbolo.png" width={Math.round((altura * 423) / 702)} height={altura} alt="" className="block" />
      {nome}
    </span>
  )
}
