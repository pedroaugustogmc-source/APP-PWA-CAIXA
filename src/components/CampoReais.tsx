import type { InputHTMLAttributes } from 'react'
import { inputClass } from './Field'

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> & {
  valor: number
  onValor: (valor: number) => void
}

const formatar = (v: number) => (v > 0 ? v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\u00a0/g, ' ') : '')

/** Campo de dinheiro que digita como na maquininha: 1, 12, 125 → R$ 0,01, R$ 0,12, R$ 1,25. */
export function CampoReais({ valor, onValor, className, ...resto }: Props) {
  return (
    <input
      {...resto}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      placeholder={resto.placeholder ?? 'R$ 0,00'}
      value={formatar(valor)}
      onChange={(e) => {
        const digitos = e.target.value.replace(/\D/g, '').slice(0, 11)
        onValor(digitos ? Number(digitos) / 100 : 0)
      }}
      className={className ?? `${inputClass} tabular-nums`}
    />
  )
}
