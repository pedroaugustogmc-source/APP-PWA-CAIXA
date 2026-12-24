import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { Marca } from './Marca'
import { Button } from './Button'
import { ErrorMessage } from './ErrorMessage'
import { LoadingSpinner } from './LoadingSpinner'
import { inputClass } from './Field'
import { codigoAtivo, confirmarCodigo, precisaDoCodigo } from '../lib/contaSegura'
import { biometriaJaDesbloqueou, biometriaLigada, desbloquearComBiometria } from '../lib/biometria'

type Etapa = 'verificando' | 'codigo' | 'biometria' | 'liberado'

function Moldura({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <Marca tamanho="grande" />
        </div>
        {children}
      </div>
    </div>
  )
}

/**
 * Depois da senha: pede o código do app autenticador (quem ligou as 2 etapas)
 * e o Face ID/digital (quem ligou neste aparelho). Só então mostra o painel.
 */
export function PortaoSeguranca({ session, aoSair, children }: { session: Session; aoSair: () => void; children: ReactNode }) {
  const [etapa, setEtapa] = useState<Etapa>('verificando')
  const [codigo, setCodigo] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const userId = session.user.id

  const decidir = useCallback(async () => {
    if (await precisaDoCodigo()) return setEtapa('codigo')
    if (biometriaLigada(userId) && !biometriaJaDesbloqueou()) return setEtapa('biometria')
    setEtapa('liberado')
  }, [userId])

  useEffect(() => {
    void decidir()
  }, [decidir])

  async function enviarCodigo(e: FormEvent) {
    e.preventDefault()
    setErro(null)
    setOcupado(true)
    const { factorId } = await codigoAtivo()
    if (!factorId) {
      setOcupado(false)
      return void decidir()
    }
    const { error } = await confirmarCodigo(factorId, codigo)
    setOcupado(false)
    if (error) return setErro(error)
    setCodigo('')
    void decidir()
  }

  async function usarBiometria() {
    setErro(null)
    setOcupado(true)
    const ok = await desbloquearComBiometria()
    setOcupado(false)
    if (ok) void decidir()
    else setErro('Não reconheceu. Tente de novo ou entre com a senha.')
  }

  // Abre o Face ID sozinho ao chegar na trava (o aparelho ainda pede o toque do dono).
  useEffect(() => {
    if (etapa === 'biometria') void usarBiometria()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [etapa])

  if (etapa === 'liberado') return <>{children}</>
  if (etapa === 'verificando') {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-slate-50">
        <LoadingSpinner label="Verificando sessão…" />
      </div>
    )
  }

  if (etapa === 'codigo') {
    return (
      <Moldura>
        <form onSubmit={enviarCodigo} className="space-y-4 rounded-3xl border border-linha bg-papel p-6" data-portao="codigo">
          <div>
            <h2 className="text-[18px] font-semibold text-grafite">Código de segurança</h2>
            <p className="mt-1 text-[14px] leading-snug text-suave">Abra o app autenticador do seu celular e digite os 6 números do PhoneItz.</p>
          </div>
          <input
            className={`${inputClass} text-center text-[22px] tracking-[0.4em] tabular-nums`}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={7}
            placeholder="000000"
            aria-label="Código de 6 números"
            value={codigo}
            onChange={(e) => setCodigo(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
            autoFocus
          />
          {erro && <ErrorMessage message={erro} />}
          <Button type="submit" variant="primary" fullWidth disabled={ocupado || codigo.length !== 6}>
            {ocupado ? 'Conferindo…' : 'Confirmar'}
          </Button>
          <button type="button" onClick={aoSair} className="w-full text-center text-[14px] font-medium text-suave hover:text-grafite">
            Sair e entrar com outra conta
          </button>
        </form>
      </Moldura>
    )
  }

  return (
    <Moldura>
      <div className="space-y-4 rounded-3xl border border-linha bg-papel p-6 text-center" data-portao="biometria">
        <div>
          <h2 className="text-[18px] font-semibold text-grafite">Painel travado</h2>
          <p className="mt-1 text-[14px] leading-snug text-suave">Use o Face ID ou a digital deste aparelho para abrir.</p>
        </div>
        {erro && <ErrorMessage message={erro} />}
        <Button variant="primary" fullWidth disabled={ocupado} onClick={() => void usarBiometria()}>
          {ocupado ? 'Esperando o aparelho…' : 'Desbloquear'}
        </Button>
        <button type="button" onClick={aoSair} className="w-full text-center text-[14px] font-medium text-suave hover:text-grafite">
          Entrar com a senha
        </button>
      </div>
    </Moldura>
  )
}
