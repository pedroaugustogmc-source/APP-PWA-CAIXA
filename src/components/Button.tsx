import type { ButtonHTMLAttributes } from 'react'

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost'
type Size = 'sm' | 'md'

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  fullWidth?: boolean
}

const VARIANT_CLASSES: Record<Variant, string> = {
  primary: 'bg-grafite text-creme hover:bg-brand-hover active:bg-brand-active',
  secondary: 'border border-linha-forte bg-papel text-grafite hover:border-grafite active:bg-vitrine',
  danger: 'border border-alerta/30 bg-papel text-alerta hover:border-alerta active:bg-alerta/5',
  ghost: 'text-suave hover:text-grafite',
}

const SIZE_CLASSES: Record<Size, string> = {
  sm: 'min-h-9 px-3.5 py-1.5 text-[13.5px]',
  md: 'min-h-11 px-5 py-2.5 text-[14.5px]',
}

export function Button({
  variant = 'secondary',
  size = 'md',
  fullWidth,
  className = '',
  type = 'button',
  ...rest
}: Props) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-1.5 rounded-full font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...rest}
    />
  )
}
