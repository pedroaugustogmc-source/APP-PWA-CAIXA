import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { LoadingSpinner } from './LoadingSpinner'
import { Button } from './Button'
import { EscolherLojaScreen } from './EscolherLojaScreen'
import { PortaoSeguranca } from './PortaoSeguranca'
import { destinoSemLogin, marcarAparelhoDoLojista, ROTA_LOGIN_PAINEL } from '../lib/acessoPainel'

export function ProtectedRoute() {
  const { session, loading, lojaStatus, tentarNovamenteLoja, signOut } = useAuth()
  const { pathname, search } = useLocation()
  const navigate = useNavigate()

  if (loading) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-slate-50">
        <LoadingSpinner label="Verificando sessão…" />
      </div>
    )
  }
  // Sem ninguém logado, o painel não se revela: o cliente cai na loja. Só no aparelho em que o
  // Pedro já entrou vai para o login (/paineladmin). Pedido do Pedro, 24/12/2026.
  if (!session) return <Navigate to={destinoSemLogin(pathname, search)} replace />
  marcarAparelhoDoLojista()

  return (
    <PortaoSeguranca
      session={session}
      aoSair={() => {
        void signOut().then(() => navigate(ROTA_LOGIN_PAINEL, { replace: true }))
      }}
    >
      <ConteudoDaLoja lojaStatus={lojaStatus} tentarNovamenteLoja={tentarNovamenteLoja} />
    </PortaoSeguranca>
  )
}

function ConteudoDaLoja({ lojaStatus, tentarNovamenteLoja }: { lojaStatus: ReturnType<typeof useAuth>['lojaStatus']; tentarNovamenteLoja: () => void }) {
  if (lojaStatus === 'preparando' || lojaStatus === 'ociosa') {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-slate-50">
        <LoadingSpinner label="Preparando sua loja…" />
      </div>
    )
  }

  if (lojaStatus === 'escolher') {
    return <EscolherLojaScreen />
  }

  if (lojaStatus === 'erro') {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-sm rounded-3xl border border-loss/25 bg-papel p-6 text-center">
          <p className="text-sm font-medium text-loss">
            Não foi possível preparar sua loja agora. Verifique sua conexão e tente de novo.
          </p>
          <Button variant="primary" fullWidth className="mt-4" onClick={tentarNovamenteLoja}>
            Tentar novamente
          </Button>
        </div>
      </div>
    )
  }

  return <Outlet />
}
