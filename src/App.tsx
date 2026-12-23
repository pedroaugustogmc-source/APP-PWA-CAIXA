import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './hooks/useAuth'
import { ProtectedRoute } from './components/ProtectedRoute'
import { Layout } from './components/Layout'
import { IosInstallBanner } from './components/IosInstallBanner'
import { PwaUpdatePrompt } from './components/PwaUpdatePrompt'
import { LoadingSpinner } from './components/LoadingSpinner'
import { LoginPage } from './pages/LoginPage'

// Cada rota carrega sob demanda — só o bundle da tela acessada entra no download inicial.
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })))
const EstoqueAparelhosPage = lazy(() =>
  import('./pages/EstoqueAparelhosPage').then((m) => ({ default: m.EstoqueAparelhosPage })),
)
const EstoqueAcessoriosPage = lazy(() =>
  import('./pages/EstoqueAcessoriosPage').then((m) => ({ default: m.EstoqueAcessoriosPage })),
)
const VitrinePage = lazy(() => import('./pages/VitrinePage').then((m) => ({ default: m.VitrinePage })))
const VitrineAparelhoPage = lazy(() =>
  import('./pages/VitrineAparelhoPage').then((m) => ({ default: m.VitrineAparelhoPage })),
)
const VitrineAjustesPage = lazy(() =>
  import('./pages/VitrineAjustesPage').then((m) => ({ default: m.VitrineAjustesPage })),
)
const VendasPage = lazy(() => import('./pages/VendasPage').then((m) => ({ default: m.VendasPage })))
const NovaVendaPage = lazy(() => import('./pages/NovaVendaPage').then((m) => ({ default: m.NovaVendaPage })))
const ContasPagarPage = lazy(() => import('./pages/ContasPagarPage').then((m) => ({ default: m.ContasPagarPage })))
const ContasReceberPage = lazy(() =>
  import('./pages/ContasReceberPage').then((m) => ({ default: m.ContasReceberPage })),
)
const CashbackPage = lazy(() => import('./pages/CashbackPage').then((m) => ({ default: m.CashbackPage })))
const ClientesPage = lazy(() => import('./pages/ClientesPage').then((m) => ({ default: m.ClientesPage })))
const ConfiguracoesPage = lazy(() =>
  import('./pages/ConfiguracoesPage').then((m) => ({ default: m.ConfiguracoesPage })),
)
const CatalogoPublicoPage = lazy(() =>
  import('./pages/CatalogoPublicoPage').then((m) => ({ default: m.CatalogoPublicoPage })),
)
const RendaPage = lazy(() => import('./pages/RendaPage').then((m) => ({ default: m.RendaPage })))
const MesadaPage = lazy(() => import('./pages/MesadaPage').then((m) => ({ default: m.MesadaPage })))
const InvestimentosPage = lazy(() =>
  import('./pages/InvestimentosPage').then((m) => ({ default: m.InvestimentosPage })),
)

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <IosInstallBanner />
        <Suspense fallback={<LoadingSpinner />}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/catalogo/:lojaId" element={<CatalogoPublicoPage />} />
            <Route element={<ProtectedRoute />}>
              <Route element={<Layout />}>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/estoque" element={<Navigate to="/estoque/aparelhos" replace />} />
                <Route path="/estoque/aparelhos" element={<EstoqueAparelhosPage />} />
                <Route path="/estoque/acessorios" element={<EstoqueAcessoriosPage />} />
                <Route path="/estoque/vitrine" element={<VitrinePage />} />
                <Route path="/estoque/vitrine/ajustes" element={<VitrineAjustesPage />} />
                <Route path="/estoque/vitrine/:id" element={<VitrineAparelhoPage />} />
                <Route path="/vendas" element={<VendasPage />} />
                <Route path="/vendas/nova" element={<NovaVendaPage />} />
                <Route path="/financeiro" element={<Navigate to="/financeiro/pagar" replace />} />
                <Route path="/financeiro/pagar" element={<ContasPagarPage />} />
                <Route path="/financeiro/receber" element={<ContasReceberPage />} />
                <Route path="/financeiro/cashback" element={<CashbackPage />} />
                <Route path="/financeiro/clientes" element={<ClientesPage />} />
                <Route path="/config" element={<ConfiguracoesPage />} />
                <Route path="/pessoal" element={<Navigate to="/pessoal/renda" replace />} />
                <Route path="/pessoal/renda" element={<RendaPage />} />
                <Route path="/pessoal/mesada" element={<MesadaPage />} />
                <Route path="/pessoal/investimentos" element={<InvestimentosPage />} />
              </Route>
            </Route>
          </Routes>
        </Suspense>
        <PwaUpdatePrompt />
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
