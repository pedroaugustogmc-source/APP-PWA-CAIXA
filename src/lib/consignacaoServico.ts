import type { RegrasConsignacao } from './consignacao'

// Números do serviço de consignação e textos para divulgar (sugestões 10 e 11 dos Consignados, 25/12/2026).

interface ConsignacaoParaNumeros {
  status: string
  comissao: number | null
  entrada_em: string
  criado_em: string
  repasse_ate: string | null
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const diasEntre = (a: string, b: string) => Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / 86_400_000)

export interface NumerosServico {
  comissaoTotal: number
  /** Média de dias entre receber o aparelho e vender (pela data do repasse menos 1 dia útil, aproximado). */
  diasMedios: number | null
  devolvidos: number
  encerradas: number
  porMes: { mes: string; rotulo: string; comissao: number; vendas: number }[]
}

export function numerosDoServico(lista: ConsignacaoParaNumeros[], hoje: string): NumerosServico {
  const vendidas = lista.filter((c) => c.status === 'vendido' || c.status === 'repassado')
  const comissaoTotal = Math.round(vendidas.reduce((t, c) => t + (c.comissao ?? 0), 0) * 100) / 100
  const tempos = vendidas.filter((c) => c.repasse_ate).map((c) => Math.max(0, diasEntre(c.entrada_em || c.criado_em.slice(0, 10), c.repasse_ate!) - 1))
  const diasMedios = tempos.length ? Math.round(tempos.reduce((t, d) => t + d, 0) / tempos.length) : null
  const devolvidos = lista.filter((c) => c.status === 'devolvido').length
  const encerradas = vendidas.length + devolvidos
  const meses = new Map<string, { comissao: number; vendas: number }>()
  for (const c of vendidas) {
    const mes = (c.repasse_ate ?? c.criado_em).slice(0, 7)
    const m = meses.get(mes) ?? { comissao: 0, vendas: 0 }
    m.comissao += c.comissao ?? 0
    m.vendas += 1
    meses.set(mes, m)
  }
  const porMes = [...meses.entries()]
    .filter(([mes]) => mes <= hoje.slice(0, 7))
    .sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, 6)
    .map(([mes, v]) => ({ mes, rotulo: `${MESES[Number(mes.slice(5, 7)) - 1]}/${mes.slice(2, 4)}`, comissao: Math.round(v.comissao * 100) / 100, vendas: v.vendas }))
  return { comissaoTotal, diasMedios, devolvidos, encerradas, porMes }
}

const reais = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 }).replace(/\u00a0/g, ' ')

/** Textos no jeito do Pedro (frase curta, primeira pessoa, sem clichê), com as regras de hoje. */
export function textosDivulgacao(r: RegrasConsignacao): { id: string; onde: string; texto: string }[] {
  const pct = String(r.comissao_pct).replace('.', ',')
  const minimo = reais(r.comissao_minima)
  return [
    {
      id: 'status',
      onde: 'Status do WhatsApp',
      texto: `Vendemos o seu iPhone pra você aqui na PhoneItz. O aparelho fica com a gente até ${r.prazo_dias} dias, anunciamos com foto e vídeo e cuidamos do atendimento. Vendeu, o dinheiro cai na sua conta em 1 dia útil. Comissão de ${pct}%, mínimo de ${minimo}. Só aceitamos aparelho com procedência e IMEI limpo.`,
    },
    {
      id: 'instagram',
      onde: 'Legenda do Instagram',
      texto: `A gente vende o seu iPhone pra você.\n\nVocê deixa o aparelho com a gente, conferimos tudo (IMEI, iCloud, Face ID), fazemos foto e vídeo e anunciamos. O atendimento dos interessados é com a gente. Vendeu, o dinheiro cai na sua conta em 1 dia útil, com contrato assinado.\n\nComissão de ${pct}%, mínimo de ${minimo}. Chama no direct ou no WhatsApp.`,
    },
    {
      id: 'whatsapp',
      onde: 'Resposta no WhatsApp',
      texto: `Consigo vender pra você sim. Funciona assim: o aparelho fica comigo até ${r.prazo_dias} dias, eu anuncio e atendo os interessados. Quando vender, te passo o valor combinado em 1 dia útil. Minha comissão é ${pct}% (mínimo ${minimo}) e a gente assina um contrato. Me manda o modelo, a capacidade e a bateria que eu te digo um preço realista.`,
    },
  ]
}
