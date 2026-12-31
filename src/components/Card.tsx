import type { ElementType, ReactNode } from 'react'

interface Props {
  as?: ElementType
  className?: string
  children: ReactNode
}

export function Card({ as: Tag = 'div', className = '', children }: Props) {
  return (
    <Tag
      className={`rounded-3xl border border-linha bg-papel p-5 shadow-[0_2px_10px_-6px_rgba(44,45,43,0.18)] ${className}`}
    >
      {children}
    </Tag>
  )
}

export function CardLabel({ children }: { children: ReactNode }) {
  return (
    <p className="mb-3 flex items-center gap-2 text-[16px] font-medium text-grafite">{children}</p>
  )
}
