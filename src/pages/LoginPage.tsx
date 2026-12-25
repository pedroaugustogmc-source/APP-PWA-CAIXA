import { useEffect, useState, type FormEvent } from 'react'
import { Marca } from '../components/Marca'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { ErrorMessage } from '../components/ErrorMessage'
import { Field, inputClass } from '../components/Field'
import { Button } from '../components/Button'
import { CampoSenha } from '../components/CampoSenha'
import { enviarLinkNovaSenha, entrarComGoogle, googleLigado } from '../lib/contaSegura'
import { esconderDosBuscadores, marcarAparelhoDoLojista } from '../lib/acessoPainel'
import { guardarPersonalizarApp, querPersonalizarApp } from '../lib/personalizarApp'

// Sem "Criar conta": só o Pedro entra no painel (pedido dele, 24/12/2026). O cadastro também
// está fechado no servidor (Supabase), então nem pela internet dá para criar conta nova.
type Modo = 'entrar' | 'recuperar'

function IconeGoogle() {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" aria-hidden="true">
      <path fill="#4285F4" d="M22.6 12.2c0-.8-.1-1.5-.2-2.2H12v4.2h6c-.3 1.4-1 2.5-2.2 3.3v2.7h3.5c2.1-1.9 3.3-4.7 3.3-8z" />
      <path fill="#34A853" d="M12 23c2.9 0 5.4-1 7.2-2.7l-3.5-2.7c-1 .7-2.2 1-3.7 1-2.8 0-5.2-1.9-6.1-4.5H2.3v2.8C4.1 20.5 7.8 23 12 23z" />
      <path fill="#FBBC05" d="M5.9 14.1c-.2-.7-.3-1.4-.3-2.1s.1-1.4.3-2.1V7.1H2.3C1.5 8.6 1 10.3 1 12s.5 3.4 1.3 4.9l3.6-2.8z" />
      <path fill="#EA4335" d="M12 5.4c1.6 0 3 .6 4.2 1.6l3.1-3.1C17.4 2.1 14.9 1 12 1 7.8 1 4.1 3.5 2.3 7.1l3.6 2.8C6.8 7.3 9.2 5.4 12 5.4z" />
    </svg>
  )
}

export function LoginPage() {
  const { session, signIn } = useAuth()
  const [modo, setModo] = useState<Modo>('entrar')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [manterConectado, setManterConectado] = useState(true)
  const [personalizar, setPersonalizar] = useState(querPersonalizarApp)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [comGoogle, setComGoogle] = useState(false)

  useEffect(() => esconderDosBuscadores(), [])

  useEffect(() => {
    let vivo = true
    void googleLigado().then((ok) => vivo && setComGoogle(ok))
    return () => {
      vivo = false
    }
  }, [])

  if (session) return <Navigate to="/" replace />

  function trocarModo(novoModo: Modo) {
    setModo(novoModo)
    setError(null)
    setAviso(null)
    setPassword('')
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setAviso(null)

    if (modo === 'recuperar') {
      setSubmitting(true)
      const { error } = await enviarLinkNovaSenha(email)
      setSubmitting(false)
      if (error) setError(error)
      else setAviso(`Se existir uma conta com ${email.trim()}, chega um e-mail com o link para criar a senha nova. Confira também o spam.`)
      return
    }

    setSubmitting(true)
    const { error } = await signIn(email, password, manterConectado)
    if (error) setError(error)
    else {
      marcarAparelhoDoLojista()
      guardarPersonalizarApp(personalizar)
    }
    setSubmitting(false)
  }

  async function google() {
    setError(null)
    guardarPersonalizarApp(personalizar)
    const { error } = await entrarComGoogle()
    if (error) setError(error)
  }

  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center">
          <h1 className="mb-1" aria-label="PhoneItz">
            <Marca tamanho="grande" />
          </h1>
          <p className="mt-1 text-center text-sm text-slate-500">Painel da loja · acesso restrito</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 rounded-3xl border border-linha bg-papel p-6">
          {modo === 'recuperar' && (
            <div>
              <h2 className="text-[18px] font-semibold text-grafite">Esqueci a senha</h2>
              <p className="mt-1 text-[14px] leading-snug text-suave">Digite o e-mail da conta. Mandamos um link para você criar uma senha nova.</p>
            </div>
          )}

          <Field label="E-mail">
            <input
              id="email"
              type="email"
              required
              autoComplete="username"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={inputClass}
            />
          </Field>

          {modo !== 'recuperar' && (
            <div>
              <CampoSenha
                id="password"
                rotulo="Senha"
                valor={password}
                aoMudar={setPassword}
                autoComplete="current-password"
              />
              <button type="button" onClick={() => trocarModo('recuperar')} className="mt-2 text-[13.5px] font-medium text-terracota hover:underline">
                Esqueci a senha
              </button>
            </div>
          )}

          {modo === 'entrar' && (
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <input
                type="checkbox"
                checked={manterConectado}
                onChange={(e) => setManterConectado(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 accent-brand focus:ring-2 focus:ring-brand/30"
              />
              Manter conectado neste dispositivo
            </label>
          )}
          {modo === 'entrar' && (
            <label className="flex items-start gap-2 text-sm leading-snug text-slate-600" data-personalizar-app>
              <input
                type="checkbox"
                checked={personalizar}
                onChange={(e) => setPersonalizar(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-brand focus:ring-2 focus:ring-brand/30"
              />
              Quero personalizar o app com a logo e as cores da minha loja
            </label>
          )}

          {error && <ErrorMessage message={error} />}
          {aviso && (
            <p role="status" className="rounded-2xl border border-profit/25 bg-profit/5 px-3 py-2 text-sm font-medium text-profit">
              {aviso}
            </p>
          )}

          <Button type="submit" variant="primary" fullWidth disabled={submitting}>
            {submitting ? 'Enviando…' : modo === 'entrar' ? 'Entrar' : 'Mandar o link'}
          </Button>

          {modo === 'recuperar' && (
            <button type="button" onClick={() => trocarModo('entrar')} className="w-full text-center text-[14px] font-medium text-suave hover:text-grafite">
              ← Voltar para entrar
            </button>
          )}

          {modo !== 'recuperar' && comGoogle && (
            <>
              <div className="flex items-center gap-3 text-[12.5px] text-suave" aria-hidden="true">
                <span className="h-px flex-1 bg-linha" />
                ou
                <span className="h-px flex-1 bg-linha" />
              </div>
              <Button type="button" variant="secondary" fullWidth onClick={() => void google()}>
                <IconeGoogle /> Entrar com Google
              </Button>
            </>
          )}
        </form>
      </div>
    </div>
  )
}
