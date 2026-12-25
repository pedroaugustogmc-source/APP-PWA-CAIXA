// Escolha feita na tela de entrar (pedido do Pedro, 25/12/2026): o cartão "Deixe o app com a cara da
// sua loja" só aparece no Início para quem marcou que quer personalizar o app. Fica guardado neste
// aparelho. A identidade visual continua sempre em Ajustes, para quem quiser mudar depois.
const CHAVE = 'phoneitz.personalizarApp'

export function querPersonalizarApp(): boolean {
  try {
    return localStorage.getItem(CHAVE) === '1'
  } catch {
    return false
  }
}

export function guardarPersonalizarApp(quer: boolean) {
  try {
    if (quer) localStorage.setItem(CHAVE, '1')
    else localStorage.removeItem(CHAVE)
  } catch {
    /* sem armazenamento: o cartão não aparece, e Ajustes continua com a identidade */
  }
}
