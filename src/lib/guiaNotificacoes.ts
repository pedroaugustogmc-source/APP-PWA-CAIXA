// Passo a passo para liberar as notificações quando o aparelho bloqueou.
// Depois que a pessoa toca em "Bloquear", nenhum site consegue perguntar de novo:
// só dá para liberar nas configurações do próprio aparelho ou navegador.

export type AparelhoGuia = 'iphone' | 'android_app' | 'android_navegador' | 'samsung' | 'computador_chrome' | 'computador_edge' | 'mac_safari' | 'firefox'

export interface GuiaLiberar {
  aparelho: AparelhoGuia
  titulo: string
  passos: string[]
  /** Quando o navegador já libera mas o sistema do aparelho ainda segura. */
  seNaoChegar?: string
}

const HOST = typeof window !== 'undefined' ? window.location.host : 'phoneitz-pedrocastro.vercel.app'

export function guiasDeLiberacao(host = HOST): Record<AparelhoGuia, GuiaLiberar> {
  return {
    iphone: {
      aparelho: 'iphone',
      titulo: 'iPhone ou iPad',
      passos: [
        'Abra os Ajustes do iPhone (o ícone de engrenagem cinza).',
        'Toque em Notificações e procure PhoneItz na lista.',
        'Ligue "Permitir Notificações".',
        'Volte para o app PhoneItz e toque em "Já liberei, tentar de novo".',
      ],
      seNaoChegar:
        'Se PhoneItz não aparecer na lista: apague o ícone da tela de início, abra o site no Safari, toque em Compartilhar › Adicionar à Tela de Início, abra pelo ícone novo e toque em Ligar.',
    },
    android_app: {
      aparelho: 'android_app',
      titulo: 'Android (app instalado)',
      passos: [
        'Na tela inicial, toque e segure o ícone do PhoneItz.',
        'Toque em "Informações do app" (ou no "i").',
        'Toque em Notificações e ligue "Permitir notificações".',
        'Abra o app de novo e toque em "Já liberei, tentar de novo".',
      ],
    },
    android_navegador: {
      aparelho: 'android_navegador',
      titulo: 'Android (Chrome)',
      passos: [
        'Toque no ícone ao lado do endereço do site, lá em cima (cadeado ou controles).',
        'Toque em Permissões (ou Configurações do site).',
        'Em Notificações, escolha Permitir.',
        'Volte para esta tela e toque em "Já liberei, tentar de novo".',
      ],
      seNaoChegar: 'Se ainda não chegar: Configurações do celular › Apps › Chrome › Notificações › Permitir.',
    },
    samsung: {
      aparelho: 'samsung',
      titulo: 'Samsung Internet',
      passos: [
        'Toque no menu (três tracinhos) › Configurações › Sites e downloads.',
        'Toque em Notificações e procure este site na lista de bloqueados.',
        `Libere ${host}.`,
        'Volte para esta tela e toque em "Já liberei, tentar de novo".',
      ],
    },
    computador_chrome: {
      aparelho: 'computador_chrome',
      titulo: 'Computador (Chrome)',
      passos: [
        'Clique no ícone à esquerda do endereço do site (cadeado ou controles).',
        'Em Notificações, troque Bloquear por Permitir.',
        'Recarregue a página e clique em "Já liberei, tentar de novo".',
      ],
      seNaoChegar:
        'Se ainda não aparecer: no Mac, Ajustes do Sistema › Notificações › Google Chrome › Permitir. No Windows, Configurações › Sistema › Notificações › ligar para o Chrome.',
    },
    computador_edge: {
      aparelho: 'computador_edge',
      titulo: 'Computador (Edge)',
      passos: [
        'Clique no cadeado à esquerda do endereço do site.',
        'Em Permissões do site › Notificações, escolha Permitir.',
        'Recarregue a página e clique em "Já liberei, tentar de novo".',
      ],
      seNaoChegar: 'Se ainda não aparecer: Configurações do Windows › Sistema › Notificações › ligar para o Microsoft Edge.',
    },
    mac_safari: {
      aparelho: 'mac_safari',
      titulo: 'Mac (Safari)',
      passos: [
        'No menu de cima, clique em Safari › Ajustes (ou Preferências).',
        'Abra a aba Sites e, na lateral, clique em Notificações.',
        `Ao lado de ${host}, escolha Permitir.`,
        'Volte para esta página e clique em "Já liberei, tentar de novo".',
      ],
      seNaoChegar: 'Se ainda não aparecer: Ajustes do Sistema › Notificações › Safari › Permitir.',
    },
    firefox: {
      aparelho: 'firefox',
      titulo: 'Firefox',
      passos: [
        'Clique no cadeado à esquerda do endereço do site.',
        'Ao lado de "Enviar notificações", clique no X para tirar o bloqueio.',
        'Recarregue a página e clique em "Já liberei, tentar de novo" (o Firefox vai perguntar: escolha Permitir).',
      ],
    },
  }
}

/** Qual passo a passo mostrar primeiro para este aparelho. */
export function aparelhoDoGuia(ua: string, instalado: boolean): AparelhoGuia {
  if (/iphone|ipad|ipod/i.test(ua)) return 'iphone'
  if (/android/i.test(ua)) {
    if (/samsungbrowser/i.test(ua)) return 'samsung'
    return instalado ? 'android_app' : 'android_navegador'
  }
  if (/firefox|fxios/i.test(ua)) return 'firefox'
  if (/edg\//i.test(ua)) return 'computador_edge'
  if (/macintosh/i.test(ua) && /safari/i.test(ua) && !/chrome|chromium|crios/i.test(ua)) {
    // iPad novo se identifica como Mac: com tela de toque, é iPad.
    if (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1) return 'iphone'
    return 'mac_safari'
  }
  return 'computador_chrome'
}

export const ORDEM_GUIAS: AparelhoGuia[] = ['iphone', 'android_app', 'android_navegador', 'samsung', 'computador_chrome', 'computador_edge', 'mac_safari', 'firefox']
