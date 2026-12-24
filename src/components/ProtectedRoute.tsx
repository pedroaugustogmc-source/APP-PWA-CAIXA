import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { LoadingSpinner } from './LoadingSpinner'
import { Button } from './Button'
import { EscolherLojaScreen } from './EscolherLojaScreen'

function appInstalado(): boolean {
  try {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true
    )
  } catch {
    return false
  }
}

export function ProtectedRoute() {
  const { session, loading, lojaStatus, tentarNovamenteLoja } = useAuth()
  const { pathname, search } = useLocation()

  if (loading) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-slate-50">
        <LoadingSpinner label="Verificando sessão…" />
      </div>
    )
  }
  // Endereço principal sem ninguém logado = cliente vindo do link da bio: vai para a loja.
  // No app instalado (ícone na tela do celular) continua indo para o login do lojista.
  if (!session) return <Navigate to={pathname === '/' && !appInstalado() ? `/loja${search}` : '/login'} replace />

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
        <div className="w-full max-w-sm rounded-xl border border-loss/25 bg-white p-6 text-center shadow-sm">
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
