import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { aplicarIdentidadeSalva } from './lib/identidadeVisual'
import { prepararModoNaAbertura } from './lib/modoEscuro'

// Cores da logo da loja (se houver) já na primeira tela, sem piscar as cores padrão.
aplicarIdentidadeSalva()
// Modo escuro do painel (se escolhido em Ajustes), também sem piscar.
prepararModoNaAbertura(window.location.pathname)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
