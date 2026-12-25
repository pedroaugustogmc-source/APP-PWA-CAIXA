// Entrada escondida do painel (pedido do Pedro, 24/12/2026):
// - a loja dos clientes não tem nenhum link para o painel;
// - o login só abre em /paineladmin (no endereço atual ou no domínio próprio, quando houver);
// - quem não está logado e tenta abrir uma tela do painel cai na loja, sem saber que o painel existe;
// - o aparelho em que o Pedro já entrou é lembrado: ali, sem login, vai direto para /paineladmin.
export const ROTA_LOGIN_PAINEL = '/paineladmin'

const CHAVE_APARELHO = 'phoneitz-lojista'

export function marcarAparelhoDoLojista(): void {
  try {
    localStorage.setItem(CHAVE_APARELHO, '1')
  } catch {
    /* navegador sem armazenamento: segue sem lembrar */
  }
}

export function aparelhoDoLojista(): boolean {
  try {
    return localStorage.getItem(CHAVE_APARELHO) === '1'
  } catch {
    return false
  }
}

/** Para onde vai quem abre uma tela do painel sem estar logado. */
export function destinoSemLogin(pathname: string, search: string): string {
  if (aparelhoDoLojista()) return ROTA_LOGIN_PAINEL
  return pathname === '/' ? `/loja${search}` : '/loja'
}

/** Painel e login não aparecem no Google. */
export function esconderDosBuscadores(): () => void {
  let meta = document.querySelector<HTMLMetaElement>('meta[name="robots"]')
  const anterior = meta?.content ?? null
  if (!meta) {
    meta = document.createElement('meta')
    meta.name = 'robots'
    document.head.appendChild(meta)
  }
  meta.content = 'noindex, nofollow'
  return () => {
    if (!meta) return
    if (anterior === null) meta.remove()
    else meta.content = anterior
  }
}
