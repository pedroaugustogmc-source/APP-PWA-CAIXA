import { ROTA_LOGIN_PAINEL } from '../lib/acessoPainel'
import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Marca } from '../components/Marca'
import { Button } from '../components/Button'
import { CampoSenha } from '../components/CampoSenha'
import { ErrorMessage } from '../components/ErrorMessage'
import { LoadingSpinner } from '../components/LoadingSpinner'
import { useAuth } from '../hooks/useAuth'
import { faltaNaSenha, salvarNovaSenha } from '../lib/contaSegura'

/** Aberta pelo link do e-mail de "Esqueci a senha": cria a senha nova. */
export function NovaSenhaPage() {
  const { session, loading } = useAuth()
  const navigate = useNavigate()
  const [senha, setSenha] = useState('')
  const [confirmacao, setConfirmacao] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [esperou, setEsperou] = useState(false)
  const falta = faltaNaSenha(senha)

  // O link do e-mail traz a sessão de recuperação; dá um instante para ela chegar.
  useEffect(() => {
    const t = window.setTimeout(() => setEsperou(true), 2500)
    return () => window.clearTimeout(t)
  }, [])

  async function salvar(e: FormEvent) {
    e.preventDefault()
    setErro(null)
    if (falta.length) return setErro(`A senha precisa ter ${falta.join(', ')}.`)
    if (senha !== confirmacao) return setErro('As duas senhas estão diferentes.')
    setSalvando(true)
    const { error } = await salvarNovaSenha(senha)
    setSalvando(false)
    if (error) return setErro(error)
    navigate('/', { replace: true })
  }

  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <Marca tamanho="grande" />
        </div>
        {loading || (!session && !esperou) ? (
          <LoadingSpinner label="Abrindo o link…" />
        ) : !session ? (
          <div className="rounded-3xl border border-linha bg-papel p-6 text-center">
            <p className="text-[15px] font-medium text-grafite">Esse link venceu ou já foi usado.</p>
            <p className="mt-1 text-[14px] text-suave">Peça outro na tela de entrar, em &quot;Esqueci a senha&quot;.</p>
            <Button variant="primary" fullWidth className="mt-4" onClick={() => navigate(ROTA_LOGIN_PAINEL, { replace: true })}>
              Ir para entrar
            </Button>
          </div>
        ) : (
          <form onSubmit={salvar} className="space-y-4 rounded-3xl border border-linha bg-papel p-6">
            <div>
              <h2 className="text-[18px] font-semibold text-grafite">Criar senha nova</h2>
              <p className="mt-1 text-[14px] text-suave">8 caracteres ou mais, com letra e número.</p>
            </div>
            <div>
              <CampoSenha id="nova-senha" rotulo="Senha nova" valor={senha} aoMudar={setSenha} autoComplete="new-password" />
              {senha && falta.length > 0 && <p className="mt-1.5 text-[12.5px] text-suave">Falta: {falta.join(', ')}.</p>}
            </div>
            <CampoSenha id="nova-senha-2" rotulo="Repita a senha nova" valor={confirmacao} aoMudar={setConfirmacao} autoComplete="new-password" />
            {erro && <ErrorMessage message={erro} />}
            <Button type="submit" variant="primary" fullWidth disabled={salvando}>
              {salvando ? 'Salvando…' : 'Salvar senha nova'}
            </Button>
          </form>
        )}
      </div>
    </div>
  )
}
