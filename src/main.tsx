import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { aplicarIdentidadeSalva } from './lib/identidadeVisual'

// Cores da logo da loja (se houver) já na primeira tela, sem piscar as cores padrão.
aplicarIdentidadeSalva()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
