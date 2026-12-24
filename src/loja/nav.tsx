import type { AnchorHTMLAttributes, ReactNode } from 'react'
import { Link as LinkRouter } from 'react-router-dom'
import { BASE_LOJA } from './lib/supabase/config'

/** Endereço da loja dentro do app: "/aparelho/x" vira "/loja/aparelho/x". Links de fora ficam como estão. */
export function rota(href: string): string {
  if (!href.startsWith('/') || href.startsWith('//')) return href
  if (href === BASE_LOJA || href.startsWith(`${BASE_LOJA}/`) || href.startsWith(`${BASE_LOJA}?`)) return href
  if (href === '/') return BASE_LOJA
  if (href.startsWith('/?') || href.startsWith('/#')) return `${BASE_LOJA}${href.slice(1)}`
  return `${BASE_LOJA}${href}`
}

type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & { href: string; children?: ReactNode; prefetch?: boolean }

/** Mesmo jeito de usar do link do site, mas dentro do app. */
export default function Link({ href, prefetch, ...resto }: Props) {
  void prefetch
  return <LinkRouter to={rota(href)} {...resto} />
}
