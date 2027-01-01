import { lazy, Suspense, useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { marcarPainelAberto, rotaSempreClara } from './lib/modoEscuro'
import { AuthProvider } from './hooks/useAuth'
import { ProtectedRoute } from './components/ProtectedRoute'
import { CASHBACK_LIGADO } from './lib/recursos'
import { Layout } from './components/Layout'
import { IosInstallBanner } from './components/IosInstallBanner'
import { PwaUpdatePrompt } from './components/PwaUpdatePrompt'
import { LoadingSpinner } from './components/LoadingSpinner'
import { LoginPage } from './pages/LoginPage'
import { NovaSenhaPage } from './pages/NovaSenhaPage'
import { aparelhoDoLojista, ROTA_LOGIN_PAINEL } from './lib/acessoPainel'

// Cada rota carrega sob demanda — só o bundle da tela acessada entra no download inicial.
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })))
const EstoqueAparelhosPage = lazy(() =>
  import('./pages/EstoqueAparelhosPage').then((m) => ({ default: m.EstoqueAparelhosPage })),
)
const EstoqueAcessoriosPage = lazy(() =>
  import('./pages/EstoqueAcessoriosPage').then((m) => ({ default: m.EstoqueAcessoriosPage })),
)
const VitrinePage = lazy(() => import('./pages/VitrinePage').then((m) => ({ default: m.VitrinePage })))
const VitrineNumerosPage = lazy(() => import('./pages/VitrineNumerosPage').then((m) => ({ default: m.VitrineNumerosPage })))
const VitrineLixeiraPage = lazy(() => import('./pages/VitrineLixeiraPage').then((m) => ({ default: m.VitrineLixeiraPage })))
const VitrineAparelhoPage = lazy(() =>
  import('./pages/VitrineAparelhoPage').then((m) => ({ default: m.VitrineAparelhoPage })),
)
const VitrineAjustesPage = lazy(() =>
  import('./pages/VitrineAjustesPage').then((m) => ({ default: m.VitrineAjustesPage })),
)
const VitrineSistemaPage = lazy(() => import('./pages/VitrineSistemaPage').then((m) => ({ default: m.VitrineSistemaPage })))
const VitrineNovoAparelhoPage = lazy(() => import('./pages/VitrineNovoAparelhoPage').then((m) => ({ default: m.VitrineNovoAparelhoPage })))
const VitrineFerramentaPage = lazy(() => import('./pages/VitrineFerramentaPage').then((m) => ({ default: m.VitrineFerramentaPage })))
const ConsignacoesPage = lazy(() => import('./pages/ConsignacoesPage').then((m) => ({ default: m.ConsignacoesPage })))
const ConsignacaoNovaPage = lazy(() => import('./pages/ConsignacaoNovaPage').then((m) => ({ default: m.ConsignacaoNovaPage })))
const ConferenciaCompraPage = lazy(() => import('./pages/ConferenciaCompraPage'))
const InvestimentosLojaPage = lazy(() => import('./pages/InvestimentosLojaPage'))
const OrigemVendasPage = lazy(() => import('./pages/OrigemVendasPage'))
const AvisosPage = lazy(() => import('./pages/AvisosPage').then((m) => ({ default: m.AvisosPage })))
const VendasPage = lazy(() => import('./pages/VendasPage').then((m) => ({ default: m.VendasPage })))
const NovaVendaPage = lazy(() => import('./pages/NovaVendaPage').then((m) => ({ default: m.NovaVendaPage })))
const ContasPagarPage = lazy(() => import('./pages/ContasPagarPage').then((m) => ({ default: m.ContasPagarPage })))
const GastosPage = lazy(() => import('./pages/GastosPage').then((m) => ({ default: m.GastosPage })))
const FinanceiroResumoPage = lazy(() => import('./pages/FinanceiroResumoPage').then((m) => ({ default: m.FinanceiroResumoPage })))
const ContasReceberPage = lazy(() =>
  import('./pages/ContasReceberPage').then((m) => ({ default: m.ContasReceberPage })),
)
const CashbackPage = lazy(() => import('./pages/CashbackPage').then((m) => ({ default: m.CashbackPage })))
const ClientesPage = lazy(() => import('./pages/ClientesPage').then((m) => ({ default: m.ClientesPage })))
const ConfiguracoesPage = lazy(() =>
  import('./pages/ConfiguracoesPage').then((m) => ({ default: m.ConfiguracoesPage })),
)
// Loja do cliente (link da bio): carrega à parte, sem o peso do painel.
const LojaLayout = lazy(() => import('./loja/paginas/LojaLayout').then((m) => ({ default: m.LojaLayout })))
const LojaInicio = lazy(() => import('./loja/paginas/LojaInicio').then((m) => ({ default: m.LojaInicio })))
const LojaAparelho = lazy(() => import('./loja/paginas/LojaAparelho').then((m) => ({ default: m.LojaAparelho })))
const LojaComoComprar = lazy(() => import('./loja/paginas/LojaTextos').then((m) => ({ default: m.LojaComoComprar })))
const LojaGarantiaTrocas = lazy(() => import('./loja/paginas/LojaTextos').then((m) => ({ default: m.LojaGarantiaTrocas })))
const LojaNaoEncontrada = lazy(() => import('./loja/paginas/LojaTextos').then((m) => ({ default: m.LojaNaoEncontrada })))
const LojaLaudo = lazy(() => import('./loja/paginas/LojaLaudo').then((m) => ({ default: m.LojaLaudo })))
const LojaVender = lazy(() => import('./loja/paginas/LojaVender').then((m) => ({ default: m.LojaVender })))
const LojaModelo = lazy(() => import('./loja/paginas/LojaModelo').then((m) => ({ default: m.LojaModelo })))
const LojaPrivacidade = lazy(() => import('./loja/paginas/LojaPrivacidade').then((m) => ({ default: m.LojaPrivacidade })))
const LojaConsignado = lazy(() => import('./loja/paginas/LojaConsignado').then((m) => ({ default: m.LojaConsignado })))
const SaudeEstoquePage = lazy(() => import('./pages/SaudeEstoquePage').then((m) => ({ default: m.SaudeEstoquePage })))
const InventarioPage = lazy(() => import('./pages/InventarioPage').then((m) => ({ default: m.InventarioPage })))
const VendedoresPage = lazy(() => import('./pages/VendedoresPage').then((m) => ({ default: m.VendedoresPage })))
const CadastroLotePage = lazy(() => import('./pages/CadastroLotePage').then((m) => ({ default: m.CadastroLotePage })))

/** O endereço antigo /login não revela o painel: no aparelho do Pedro leva ao login novo, nos outros à loja. */
function LoginAntigo() {
  return <Navigate to={aparelhoDoLojista() ? ROTA_LOGIN_PAINEL : '/loja'} replace />
}

/** Loja do cliente, login e troca de senha nunca ficam escuros (o modo escuro é só do painel). */
function ModoDaRota() {
  const { pathname } = useLocation()
  useEffect(() => {
    if (rotaSempreClara(pathname)) marcarPainelAberto(false)
  }, [pathname])
  return null
}

function App() {
  return (
    <BrowserRouter>
      <ModoDaRota />
      <AuthProvider>
        <IosInstallBanner />
        <Suspense fallback={<LoadingSpinner />}>
          <Routes>
            {/* Login escondido: só por este endereço (pedido do Pedro, 24/12/2026). */}
            <Route path={ROTA_LOGIN_PAINEL} element={<LoginPage />} />
            <Route path="/painel-admin" element={<Navigate to={ROTA_LOGIN_PAINEL} replace />} />
            <Route path="/login" element={<LoginAntigo />} />
            <Route path="/nova-senha" element={<NovaSenhaPage />} />
            {/* O catálogo antigo virou a loja do cliente: link velho leva para lá. */}
            <Route path="/catalogo/:lojaId" element={<Navigate to="/loja" replace />} />
            {/* Link do dono do consignado: funciona mesmo com a loja fora do ar e não conta visita (fica fora da moldura da loja). */}
            <Route path="/loja/consignado/:token" element={<LojaConsignado />} />
            <Route path="/loja" element={<LojaLayout />}>
              <Route index element={<LojaInicio />} />
              <Route path="aparelho/:slug" element={<LojaAparelho />} />
              <Route path="laudo/:slug" element={<LojaLaudo />} />
              <Route path="como-comprar" element={<LojaComoComprar />} />
              <Route path="vender" element={<LojaVender />} />
              <Route path="modelo/:slug" element={<LojaModelo />} />
              <Route path="garantia-e-trocas" element={<LojaGarantiaTrocas />} />
              <Route path="privacidade" element={<LojaPrivacidade />} />
              <Route path="*" element={<LojaNaoEncontrada />} />
            </Route>
            <Route element={<ProtectedRoute />}>
              <Route element={<Layout />}>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/estoque" element={<Navigate to="/estoque/aparelhos" replace />} />
                <Route path="/estoque/aparelhos" element={<EstoqueAparelhosPage />} />
                <Route path="/estoque/saude" element={<SaudeEstoquePage />} />
                <Route path="/estoque/inventario" element={<InventarioPage />} />
                <Route path="/estoque/vendedores" element={<VendedoresPage />} />
                <Route path="/estoque/aparelhos/lote" element={<CadastroLotePage />} />
                <Route path="/estoque/lacrados" element={<EstoqueAparelhosPage aba="lacrados" />} />
                <Route path="/estoque/seminovos" element={<EstoqueAparelhosPage aba="seminovos" />} />
                <Route path="/estoque/acessorios" element={<EstoqueAcessoriosPage />} />
                <Route path="/estoque/consignados" element={<ConsignacoesPage />} />
                <Route path="/estoque/consignados/nova" element={<ConsignacaoNovaPage />} />
                <Route path="/estoque/aparelhos/:id/conferencia" element={<ConferenciaCompraPage />} />
                {/* "O que comprar agora" mora na aba Investimentos do Financeiro (pedido do Pedro, 25/12/2026). */}
                <Route path="/estoque/o-que-comprar" element={<Navigate to="/financeiro/investimentos" replace />} />
                {/* Conferir Pix saiu (pedido do Pedro, 25/12/2026). Link antigo volta para Vendas. */}
                <Route path="/vendas/conferir-pix" element={<Navigate to="/vendas" replace />} />
                <Route path="/vendas/origem" element={<OrigemVendasPage />} />
                <Route path="/estoque/vitrine" element={<VitrinePage />} />
                <Route path="/estoque/vitrine/ajustes" element={<VitrineAjustesPage />} />
                <Route path="/estoque/vitrine/numeros" element={<VitrineNumerosPage />} />
                <Route path="/estoque/vitrine/lixeira" element={<VitrineLixeiraPage />} />

                <Route path="/estoque/vitrine/integracoes" element={<Navigate to="/estoque/vitrine#atalhos" replace />} />

                <Route path="/estoque/vitrine/sistema" element={<VitrineSistemaPage />} />
                <Route path="/estoque/vitrine/novo" element={<VitrineNovoAparelhoPage />} />
                <Route path="/estoque/vitrine/nota-fiscal" element={<VitrineFerramentaPage ferramenta="nota-fiscal" />} />
                <Route path="/estoque/vitrine/parcelas" element={<VitrineFerramentaPage ferramenta="parcelas" />} />
                <Route path="/estoque/vitrine/imei" element={<VitrineFerramentaPage ferramenta="imei" />} />
                <Route path="/estoque/vitrine/depreciacao" element={<VitrineFerramentaPage ferramenta="depreciacao" />} />
                <Route path="/estoque/vitrine/membros" element={<VitrineFerramentaPage ferramenta="membros" />} />
                <Route path="/estoque/vitrine/:id" element={<VitrineAparelhoPage />} />
                <Route path="/avisos" element={<AvisosPage />} />
                <Route path="/vendas" element={<VendasPage />} />
                <Route path="/vendas/nova" element={<NovaVendaPage />} />
                <Route path="/financeiro" element={<Navigate to="/financeiro/resumo" replace />} />
                <Route path="/financeiro/resumo" element={<FinanceiroResumoPage />} />
                <Route path="/financeiro/gastos" element={<GastosPage />} />
                <Route path="/financeiro/pagar" element={<ContasPagarPage />} />
                <Route path="/financeiro/receber" element={<ContasReceberPage />} />
                <Route path="/financeiro/cashback" element={CASHBACK_LIGADO ? <CashbackPage /> : <Navigate to="/financeiro/resumo" replace />} />
                <Route path="/financeiro/clientes" element={<ClientesPage />} />
                <Route path="/financeiro/investimentos" element={<InvestimentosLojaPage />} />
                <Route path="/config" element={<ConfiguracoesPage />} />
                {/* "Minha vida financeira" saiu da plataforma (pedido do Pedro, 24/12/2026). Os dados continuam guardados. */}
                <Route path="/pessoal/*" element={<Navigate to="/financeiro" replace />} />
                {/* Endereço digitado errado: volta para o Início em vez de ficar uma tela em branco. */}
                <Route path="*" element={<Navigate to="/" replace />} />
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
