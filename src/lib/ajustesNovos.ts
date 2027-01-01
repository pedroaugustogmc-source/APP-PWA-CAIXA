// Ajustes aprovados pelo Pedro (25/12): ordem das abas, novidades, saúde do sistema e busca.

const CHAVE_ORDEM = 'phoneitz-ordem-abas'
export const EVENTO_ORDEM = 'phoneitz-ordem-abas'
/** A Loja fica sempre no centro do menu (pedido do Pedro, 24/12); as outras quatro mudam de lugar. */
export const FIXA = '/estoque/vitrine'

export function lerOrdemAbas(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE_ORDEM) ?? '[]')
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

export function ordenarAbas<T extends { to: string }>(abas: T[], ordem: string[]): T[] {
  const moveis = abas.filter((a) => a.to !== FIXA)
  const posicao = (a: T) => {
    const i = ordem.indexOf(a.to)
    return i < 0 ? ordem.length + moveis.indexOf(a) : i
  }
  const saida = [...moveis].sort((a, b) => posicao(a) - posicao(b))
  const fixa = abas.find((a) => a.to === FIXA)
  if (fixa) saida.splice(Math.floor(abas.length / 2), 0, fixa)
  return saida
}

export function guardarOrdemAbas(ordem: string[]) {
  try {
    if (ordem.length) localStorage.setItem(CHAVE_ORDEM, JSON.stringify(ordem))
    else localStorage.removeItem(CHAVE_ORDEM)
    window.dispatchEvent(new Event(EVENTO_ORDEM))
  } catch {
    /* sem armazenamento: fica na ordem padrão */
  }
}

export const NOVIDADES: { dia: string; itens: string[] }[] = [
  {
    dia: '31/12/2026',
    itens: [
      'Avisos separados por assunto, com "Lembrar amanhã", resolvidos e resumo do dia.',
      'Pagar ou receber direto no aviso, e cobrar no WhatsApp.',
      'Avisos de datas fortes, prazos, cadastro incompleto, anúncio parado e lucro fora do normal.',
      'Ajustes com busca, ordem do menu, saúde do sistema e esta lista.',
      'WhatsApp e Instagram da loja, e meses de Vendas que abrem e fecham.',
    ],
  },
  { dia: '30/12/2026', itens: ['Gastos com parcela, cobrança automática e fechamento em PDF.', 'Menu de baixo com 5 abas e sugestão de salário.'] },
]

export interface Item {
  nome: string
  ok: boolean
  detalhe: string
  link?: string
}

export interface EntradaSaude {
  online: boolean
  bancoOk: boolean
  whatsapp: string | null
  instagram: string | null
  taxasPreenchidas: boolean
  caixaInformado: boolean
  ultimoBackup: string | null
  notificacoes: 'ligadas' | 'desligadas' | 'sem-suporte'
  agora: number
}

export function saudeDoSistema(e: EntradaSaude): Item[] {
  const dias = e.ultimoBackup ? Math.floor((e.agora - Date.parse(e.ultimoBackup)) / 86_400_000) : null
  return [
    { nome: 'Internet', ok: e.online, detalhe: e.online ? 'Conectado.' : 'Sem internet agora.' },
    { nome: 'Banco de dados', ok: e.bancoOk, detalhe: e.bancoOk ? 'Respondendo.' : 'Não respondeu. Tente de novo em um minuto.' },
    { nome: 'WhatsApp da loja', ok: !!e.whatsapp, detalhe: e.whatsapp ? 'Preenchido.' : 'Falta preencher.', link: '/config#contatos' },
    { nome: 'Instagram da loja', ok: !!e.instagram, detalhe: e.instagram ? `@${e.instagram}` : 'Falta preencher.', link: '/config#contatos' },
    { nome: 'Taxas do cartão', ok: e.taxasPreenchidas, detalhe: e.taxasPreenchidas ? 'Preenchidas.' : 'Faltam: a loja não mostra parcelas certas.', link: '/estoque/vitrine/ajustes' },
    { nome: 'Caixa inicial', ok: e.caixaInformado, detalhe: e.caixaInformado ? 'Informado.' : 'Falta: sem ele não há saldo nem previsão.', link: '/financeiro/resumo' },
    {
      nome: 'Backup neste aparelho',
      ok: dias !== null && dias < 7,
      detalhe: dias === null ? 'Nunca feito aqui.' : dias === 0 ? 'Feito hoje.' : `Há ${dias} ${dias === 1 ? 'dia' : 'dias'}.`,
      link: '/config#backup',
    },
    {
      nome: 'Notificações',
      ok: e.notificacoes === 'ligadas',
      detalhe: e.notificacoes === 'ligadas' ? 'Ligadas neste aparelho.' : e.notificacoes === 'desligadas' ? 'Desligadas neste aparelho.' : 'Este navegador não recebe.',
      link: '/avisos',
    },
  ]
}
