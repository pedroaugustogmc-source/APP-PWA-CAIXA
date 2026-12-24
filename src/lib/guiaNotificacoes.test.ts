import { describe, expect, it } from 'vitest'
import { aparelhoDoGuia, guiasDeLiberacao, ORDEM_GUIAS } from './guiaNotificacoes'

const UA = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
  android: 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  samsung: 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36',
  macChrome: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  macSafari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15',
  edge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
  firefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0',
  windowsChrome: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
}

describe('guia para liberar notificações bloqueadas', () => {
  it('escolhe o passo a passo certo para cada aparelho', () => {
    expect(aparelhoDoGuia(UA.iphone, true)).toBe('iphone')
    expect(aparelhoDoGuia(UA.android, true)).toBe('android_app')
    expect(aparelhoDoGuia(UA.android, false)).toBe('android_navegador')
    expect(aparelhoDoGuia(UA.samsung, false)).toBe('samsung')
    expect(aparelhoDoGuia(UA.macChrome, false)).toBe('computador_chrome')
    expect(aparelhoDoGuia(UA.macSafari, false)).toBe('mac_safari')
    expect(aparelhoDoGuia(UA.edge, false)).toBe('computador_edge')
    expect(aparelhoDoGuia(UA.firefox, false)).toBe('firefox')
    expect(aparelhoDoGuia(UA.windowsChrome, false)).toBe('computador_chrome')
  })
  it('todo aparelho tem passos e termina no botão de tentar de novo', () => {
    const g = guiasDeLiberacao('loja.test')
    for (const k of ORDEM_GUIAS) {
      expect(g[k].passos.length).toBeGreaterThanOrEqual(3)
      expect(g[k].passos.join(' ')).toMatch(/Já liberei, tentar de novo/)
    }
    expect(g.samsung.passos.join(' ')).toContain('loja.test')
  })
})
