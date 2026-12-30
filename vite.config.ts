import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// Identificador único de cada build, usado pelo check de versão em
// PwaUpdatePrompt.tsx (ver comentário lá) — uma segunda trava independente
// do ciclo de vida do service worker, pra quando ele sozinho não é
// suficiente pra entregar a versão nova (relatado várias vezes por usuário
// real em iOS Safari instalado).
const BUILD_ID = String(Date.now())

function versionJsonPlugin(): Plugin {
  return {
    name: 'phoneitz-version-json',
    apply: 'build',
    writeBundle(options) {
      writeFileSync(resolve(options.dir ?? 'dist', 'version.json'), JSON.stringify({ buildId: BUILD_ID }))
    },
  }
}

// Leitura do NÚMERO do IMEI pela câmera (pedido do Pedro, 24/12/2026): o leitor de texto roda no
// próprio celular (Tesseract, sem custo e sem mandar imagem para fora). Os arquivos dele saem do
// node_modules com nome fixo em /ocr/, para o app baixar do próprio site só quando a câmera abre.
const exigir = createRequire(import.meta.url)
const ARQUIVOS_OCR: Record<string, string> = {
  'ocr/worker.min.js': 'tesseract.js/dist/worker.min.js',
  'ocr/tesseract-core-simd-lstm.wasm.js': 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js',
  'ocr/tesseract-core-lstm.wasm.js': 'tesseract.js-core/tesseract-core-lstm.wasm.js',
  'ocr/eng.traineddata.gz': '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
}

function ocrPlugin(): Plugin {
  return {
    name: 'phoneitz-ocr-arquivos',
    apply: 'build',
    generateBundle() {
      for (const [fileName, modulo] of Object.entries(ARQUIVOS_OCR)) {
        this.emitFile({ type: 'asset', fileName, source: readFileSync(exigir.resolve(modulo)) })
      }
    },
  }
}

// O "vite preview" (onde rodam os testes) usa os mesmos cabeçalhos de segurança do site no ar:
// assim os testes pegam qualquer coisa que a política de segurança bloquearia de verdade.
const cabecalhosDoSite: Record<string, string> = Object.fromEntries(
  (JSON.parse(readFileSync(resolve(__dirname, 'vercel.json'), 'utf8')) as { headers: { source: string; headers: { key: string; value: string }[] }[] }).headers
    .filter((h) => h.source === '/(.*)')
    .flatMap((h) => h.headers.map((c) => [c.key, c.value] as const))
    // HTTPS obrigatório não vale para o teste local em http://localhost.
    .filter(([k]) => k !== 'Strict-Transport-Security')
    .map(([k, v]) => [k, k === 'Content-Security-Policy' ? v.replace(/; upgrade-insecure-requests/, '') : v]),
)

// https://vite.dev/config/
export default defineConfig({
  preview: { headers: cabecalhosDoSite },
  define: {
    __BUILD_ID__: JSON.stringify(BUILD_ID),
  },
  plugins: [
    react(),
    tailwindcss(),
    versionJsonPlugin(),
    ocrPlugin(),
    VitePWA({
      registerType: 'autoUpdate',
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        // O gerador de PDF é pesado e só baixa quando alguém toca em "PDF": não entra no pacote offline.
        globIgnores: ['**/vitrinePdf-*.js', '**/videoVitrine-*.js', 'ocr/**', '**/leitorTexto-*.js'],
      },
      includeAssets: ['apple-touch-icon.png'],
      manifest: {
        name: 'PHONEITZ',
        short_name: 'PHONEITZ',
        description: 'Gestão de loja de celulares: estoque por IMEI, vendas com margem real e trade-in, na palma da mão.',
        lang: 'pt-BR',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        theme_color: '#f9f7f2',
        background_color: '#f9f7f2',
        icons: [
          {
            src: 'icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: 'icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
        // Segurar o ícone do app (Android e computador) mostra estes atalhos.
        shortcuts: [
          { name: 'Nova venda', short_name: 'Vender', description: 'Abrir uma venda nova', url: '/vendas/nova', icons: [{ src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' }] },
          { name: 'Cadastrar aparelho', short_name: 'Cadastrar', description: 'Cadastrar um aparelho no estoque', url: '/estoque/aparelhos?novo=1', icons: [{ src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' }] },
          { name: 'JARVIS', short_name: 'JARVIS', description: 'Perguntar ao JARVIS', url: '/?jarvis=1', icons: [{ src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' }] },
          { name: 'Financeiro', short_name: 'Financeiro', description: 'Caixa, contas e previsão', url: '/financeiro/resumo', icons: [{ src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' }] },
        ],
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
})
