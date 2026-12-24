import { useState } from 'react'
import { inputClass } from './Field'

/** Campo de senha com o olho para mostrar ou esconder o que foi digitado. */
export function CampoSenha({
  id,
  rotulo,
  valor,
  aoMudar,
  autoComplete,
}: {
  id: string
  rotulo: string
  valor: string
  aoMudar: (v: string) => void
  autoComplete: string
}) {
  const [ver, setVer] = useState(false)
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[14px] font-medium text-grafite">
        {rotulo}
      </label>
      <div className="relative">
        <input
          id={id}
          type={ver ? 'text' : 'password'}
          required
          autoComplete={autoComplete}
          value={valor}
          onChange={(e) => aoMudar(e.target.value)}
          className={`${inputClass} pr-20`}
        />
        <button
          type="button"
          onClick={() => setVer((v) => !v)}
          aria-label={ver ? `Esconder ${rotulo.toLowerCase()}` : `Mostrar ${rotulo.toLowerCase()}`}
          aria-pressed={ver}
          className="absolute inset-y-0 right-1.5 my-auto h-8 rounded-full px-3 text-[13px] font-medium text-suave hover:bg-grafite/5 hover:text-grafite"
        >
          {ver ? 'Esconder' : 'Mostrar'}
        </button>
      </div>
    </div>
  )
}
