// Números da loja (tela Vitrine › Números da loja): visitas e toques no WhatsApp,
// por dia, por origem (bio, story...) e por aparelho. Conta pura, testada em numerosLoja.test.ts.

export type Origem = 'bio' | 'story' | 'whatsapp' | 'direto' | 'outro'

export interface EventoLoja {
  vitrine_aparelho_id: string | null
  tipo: 'visita' | 'whatsapp'
  origem: Origem
  criado_em: string
}

export interface Contagem {
  visitas: number
  whatsapp: number
}

export interface ResumoNumeros {
  total: Contagem
  /** Toques no WhatsApp a cada 100 visitas (null sem visitas). */
  conversao: number | null
  /** Um item por dia do período, do mais antigo para hoje (dia no fuso de Imperatriz). */
  porDia: { dia: string; visitas: number; whatsapp: number }[]
  porOrigem: { origem: Origem; visitas: number; whatsapp: number }[]
  porAparelho: Map<string, Contagem>
}

export const ROTULO_ORIGEM: Record<Origem, string> = {
  bio: 'Link da bio',
  story: 'Stories',
  whatsapp: 'Link no WhatsApp',
  direto: 'Direto (digitou ou salvou o link)',
  outro: 'Outros sites',
}

const FUSO = 'America/Fortaleza'

/** Dia (AAAA-MM-DD) no fuso de Imperatriz. */
export function diaLocal(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
}

export function resumirEventos(eventos: EventoLoja[], dias: number, agora: Date = new Date()): ResumoNumeros {
  const porDiaMapa = new Map<string, Contagem>()
  for (let i = dias - 1; i >= 0; i--) porDiaMapa.set(diaLocal(new Date(agora.getTime() - i * 86_400_000)), { visitas: 0, whatsapp: 0 })
  const porOrigemMapa = new Map<Origem, Contagem>()
  const porAparelho = new Map<string, Contagem>()
  const total: Contagem = { visitas: 0, whatsapp: 0 }
  const somar = (c: Contagem, tipo: EventoLoja['tipo']) => {
    if (tipo === 'visita') c.visitas++
    else c.whatsapp++
  }
  for (const e of eventos) {
    somar(total, e.tipo)
    const d = porDiaMapa.get(diaLocal(new Date(e.criado_em)))
    if (d) somar(d, e.tipo)
    const o = porOrigemMapa.get(e.origem) ?? { visitas: 0, whatsapp: 0 }
    somar(o, e.tipo)
    porOrigemMapa.set(e.origem, o)
    if (e.vitrine_aparelho_id) {
      const a = porAparelho.get(e.vitrine_aparelho_id) ?? { visitas: 0, whatsapp: 0 }
      somar(a, e.tipo)
      porAparelho.set(e.vitrine_aparelho_id, a)
    }
  }
  return {
    total,
    conversao: total.visitas > 0 ? Math.round((total.whatsapp / total.visitas) * 1000) / 10 : null,
    porDia: [...porDiaMapa].map(([dia, c]) => ({ dia, ...c })),
    porOrigem: [...porOrigemMapa]
      .map(([origem, c]) => ({ origem, ...c }))
      .sort((x, y) => y.visitas + y.whatsapp - (x.visitas + x.whatsapp)),
    porAparelho,
  }
}

/** Muito visto e pouco chamado (aprovado em 25/12): costuma ser preço ou foto. */
export function muitoVistoPoucoChamado<T extends { n: { visitas: number; whatsapp: number } }>(linhas: T[]): T[] {
  return linhas.filter((l) => l.n.visitas >= 10 && l.n.whatsapp / l.n.visitas < 0.05).sort((a, b) => b.n.visitas - a.n.visitas)
}
