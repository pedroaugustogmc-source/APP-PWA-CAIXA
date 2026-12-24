import { useEffect, useState, type FormEvent } from 'react'
import { Card, CardLabel } from './Card'
import { Button } from './Button'
import { ErrorMessage } from './ErrorMessage'
import { inputClass } from './Field'
import { useAuth } from '../hooks/useAuth'
import { codigoAtivo, comecarCodigo, confirmarCodigo, desligarCodigo, enviarLinkNovaSenha, googleLigado, type CodigoCadastro } from '../lib/contaSegura'
import { aparelhoTemBiometria, biometriaLigada, desligarBiometria, ligarBiometria } from '../lib/biometria'

function Linha({ titulo, texto, children }: { titulo: string; texto: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="text-[15px] font-medium text-grafite">{titulo}</p>
        <p className="mt-0.5 text-[13.5px] leading-snug text-suave">{texto}</p>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">{children}</div>
    </div>
  )
}

/** Ajustes › Segurança da conta: código em 2 etapas, Face ID/digital, senha e Google. */
export function SegurancaContaCard() {
  const { session } = useAuth()
  const email = session?.user.email ?? ''
  const userId = session?.user.id ?? ''

  const [codigo, setCodigo] = useState<{ ativo: boolean; factorId: string | null } | null>(null)
  const [cadastro, setCadastro] = useState<CodigoCadastro | null>(null)
  const [digitado, setDigitado] = useState('')
  const [temBio, setTemBio] = useState(false)
  const [bioLigada, setBioLigada] = useState(() => biometriaLigada(userId))
  const [google, setGoogle] = useState<boolean | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  useEffect(() => {
    void codigoAtivo().then(setCodigo)
    void aparelhoTemBiometria().then(setTemBio)
    void googleLigado().then(setGoogle)
  }, [])

  function limpar() {
    setErro(null)
    setAviso(null)
  }

  async function iniciarCodigo() {
    limpar()
    setOcupado(true)
    const r = await comecarCodigo()
    setOcupado(false)
    if (r.error) return setErro(r.error)
    setCadastro(r.dados)
  }

  async function concluirCodigo(e: FormEvent) {
    e.preventDefault()
    if (!cadastro) return
    limpar()
    setOcupado(true)
    const r = await confirmarCodigo(cadastro.factorId, digitado)
    setOcupado(false)
    if (r.error) return setErro(r.error)
    setCadastro(null)
    setDigitado('')
    setCodigo(await codigoAtivo())
    setAviso('Código em 2 etapas ligado. Da próxima vez que entrar, o app pede os 6 números.')
  }

  async function tirarCodigo() {
    if (!codigo?.factorId) return
    if (!window.confirm('Desligar o código em 2 etapas? A conta fica protegida só pela senha.')) return
    limpar()
    setOcupado(true)
    const r = await desligarCodigo(codigo.factorId)
    setOcupado(false)
    if (r.error) return setErro(r.error)
    setCodigo(await codigoAtivo())
    setAviso('Código em 2 etapas desligado.')
  }

  async function alternarBio() {
    limpar()
    if (bioLigada) {
      desligarBiometria()
      setBioLigada(false)
      return setAviso('Face ID / digital desligado neste aparelho.')
    }
    setOcupado(true)
    const r = await ligarBiometria(userId, email)
    setOcupado(false)
    if (r.error) return setErro(r.error)
    setBioLigada(true)
    setAviso('Pronto. Ao abrir o app neste aparelho, ele pede o Face ID ou a digital.')
  }

  async function trocarSenha() {
    limpar()
    setOcupado(true)
    const r = await enviarLinkNovaSenha(email)
    setOcupado(false)
    if (r.error) return setErro(r.error)
    setAviso(`Mandamos para ${email} um link para criar a senha nova.`)
  }

  return (
    <Card as="section" aria-labelledby="seguranca-conta">
      <CardLabel>
        <span id="seguranca-conta">Segurança da conta</span>
      </CardLabel>
      <div className="divide-y divide-linha">
        <Linha
          titulo="Código em 2 etapas"
          texto={
            codigo?.ativo
              ? 'Ligado. Além da senha, o app pede os 6 números do app autenticador.'
              : 'Além da senha, pede os 6 números de um app autenticador (Senhas do iPhone, Google Authenticator ou Authy).'
          }
        >
          {codigo === null ? null : codigo.ativo ? (
            <Button size="sm" variant="secondary" disabled={ocupado} onClick={() => void tirarCodigo()}>
              Desligar
            </Button>
          ) : (
            !cadastro && (
              <Button size="sm" variant="primary" disabled={ocupado} onClick={() => void iniciarCodigo()}>
                Ligar
              </Button>
            )
          )}
        </Linha>

        {cadastro && (
          <form onSubmit={concluirCodigo} className="space-y-3 py-4" data-cadastro-codigo>
            <p className="text-[14px] leading-snug text-grafite">
              1. No app autenticador, toque em adicionar e aponte a câmera para o quadrado abaixo. No celular, você pode copiar a chave e colar no app.
            </p>
            <img
              className="mx-auto w-44 rounded-2xl bg-white p-2"
              alt="QR do código em 2 etapas"
              src={cadastro.qrSvg.startsWith('data:') ? cadastro.qrSvg : `data:image/svg+xml;utf-8,${encodeURIComponent(cadastro.qrSvg)}`}
            />
            <p className="break-all rounded-xl bg-vitrine px-3 py-2 text-center font-mono text-[13px] text-grafite">{cadastro.segredo}</p>
            <p className="text-[14px] leading-snug text-grafite">2. Digite os 6 números que aparecem no app:</p>
            <input
              className={`${inputClass} text-center text-[20px] tracking-[0.4em] tabular-nums`}
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="000000"
              aria-label="Código de 6 números"
              value={digitado}
              onChange={(e) => setDigitado(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
            />
            <div className="flex gap-2">
              <Button type="submit" size="sm" variant="primary" disabled={ocupado || digitado.length !== 6}>
                Confirmar e ligar
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setCadastro(null)}>
                Cancelar
              </Button>
            </div>
          </form>
        )}

        <Linha
          titulo="Face ID / digital neste aparelho"
          texto={
            !temBio
              ? 'Este aparelho ou navegador não tem Face ID ou digital disponível.'
              : bioLigada
                ? 'Ligado. O app abre só com o seu rosto ou a sua digital.'
                : 'Ao abrir o app, ele pede o rosto ou a digital. Nada da sua biometria sai do celular.'
          }
        >
          {temBio && (
            <Button size="sm" variant={bioLigada ? 'secondary' : 'primary'} disabled={ocupado} onClick={() => void alternarBio()}>
              {bioLigada ? 'Desligar' : 'Ligar'}
            </Button>
          )}
        </Linha>

        <Linha titulo="Senha" texto={`Manda para ${email || 'o seu e-mail'} um link para criar uma senha nova.`}>
          <Button size="sm" variant="secondary" disabled={ocupado || !email} onClick={() => void trocarSenha()}>
            Trocar senha
          </Button>
        </Linha>

        <Linha
          titulo="Entrar com Google"
          texto={google ? 'Ligado: o botão aparece na tela de entrar.' : 'Ainda não ligado. Precisa de um cadastro no Google Cloud (o Claude guia).'}
        >
          <span
            className={`rounded-full px-2.5 py-1 text-[12px] font-medium ${google ? 'bg-ok/10 text-ok' : 'bg-grafite/5 text-suave'}`}
          >
            {google === null ? '…' : google ? 'Ligado' : 'Desligado'}
          </span>
        </Linha>
      </div>
      {erro && (
        <div className="mt-3">
          <ErrorMessage message={erro} />
        </div>
      )}
      {aviso && (
        <p role="status" className="mt-3 rounded-2xl border border-ok/30 bg-ok/5 px-4 py-3 text-[14px] text-ok">
          {aviso}
        </p>
      )}
    </Card>
  )
}
