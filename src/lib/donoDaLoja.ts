import { lerLojaAtual } from './vitrineApi'

// Quem é o dono da loja não muda durante a sessão: lê uma vez só (apagado ao sair da conta).
let donoCache: Promise<boolean> | null = null

export function souDonoDaLoja(): Promise<boolean> {
  donoCache ??= lerLojaAtual()
    .then((l) => l.dono)
    .catch(() => {
      donoCache = null
      return false
    })
  return donoCache
}

export function esquecerDonoDaLoja() {
  donoCache = null
}
