import { useState, type ReactNode } from 'react'
import { useInstallPrompt } from '../hooks/useInstallPrompt'
import { Card, CardLabel } from './Card'
import { Button } from './Button'
import { ErrorMessage } from './ErrorMessage'
import { IconDownload, IconShare } from './icons'

type Aparelho = 'iphone' | 'android' | 'computador'

function aparelhoAtual(): Aparelho {
  const ua = navigator.userAgent
  if (/iPad|iPhone|iPod/.test(ua) && !('MSStream' in window)) return 'iphone'
  if (/Android/.test(ua)) return 'android'
  return 'computador'
}

const ROTULO: Record<Aparelho, string> = {
  iphone: 'iPhone',
  android: 'Samsung / Android',
  computador: 'Computador',
}

function Passos({ itens }: { itens: ReactNode[] }) {
  return (
    <ol className="space-y-1.5 text-[13.5px] leading-snug text-slate-600">
      {itens.map((item, i) => (
        <li key={i} className="flex gap-2.5">
          <span className="grid size-5 shrink-0 place-items-center rounded-full bg-slate-100 text-[11px] font-semibold text-slate-700">{i + 1}</span>
          <span className="min-w-0">{item}</span>
        </li>
      ))}
    </ol>
  )
}

const b = (t: string) => <strong className="font-semibold text-slate-800">{t}</strong>

/** Passo a passo para instalar o PHONEITZ no iPhone, no Samsung (Android) e no computador. */
export function InstalarAppCard() {
  const { disponivel, instalado, instalar } = useInstallPrompt()
  const [erro, setErro] = useState<string | null>(null)
  const [aba, setAba] = useState<Aparelho>(aparelhoAtual)

  async function handleInstalar() {
    setErro(null)
    const { error } = await instalar()
    if (error) setErro(error)
  }

  return (
    <Card as="section">
      <CardLabel>
        <IconDownload className="h-4 w-4" /> Instalar o app
      </CardLabel>

      {instalado ? (
        <p className="text-sm text-slate-600">O PHONEITZ já está instalado neste aparelho.</p>
      ) : (
        <>
          <p className="mb-3 text-xs text-slate-500">
            Instalado, ele abre como um app, sem a barra do navegador, fica na tela inicial e recebe as notificações dos Avisos.
          </p>

          {disponivel && (
            <div className="mb-4">
              {erro && <ErrorMessage message={erro} />}
              <Button variant="primary" fullWidth onClick={handleInstalar}>
                <IconDownload className="h-3.5 w-3.5" /> Instalar PHONEITZ agora
              </Button>
            </div>
          )}

          <div className="mb-3 flex rounded-lg border border-slate-200 p-1 text-[13px] font-semibold" role="group" aria-label="Seu aparelho">
            {(['iphone', 'android', 'computador'] as Aparelho[]).map((a) => (
              <button
                key={a}
                type="button"
                aria-pressed={aba === a}
                onClick={() => setAba(a)}
                className={`min-h-9 flex-1 rounded-md px-1 transition-colors ${aba === a ? 'bg-brand text-white' : 'text-slate-500 hover:text-slate-900'}`}
              >
                {ROTULO[a]}
              </button>
            ))}
          </div>

          {aba === 'iphone' && (
            <Passos
              itens={[
                <>Abra este site no {b('Safari')} (no iPhone, só o Safari instala).</>,
                <>
                  Toque em {b('Compartilhar')} <IconShare className="inline h-3.5 w-3.5 -translate-y-px align-middle" /> (o quadrado com a seta, na barra de baixo).
                </>,
                <>Role a lista e toque em {b('Adicionar à Tela de Início')}.</>,
                <>Toque em {b('Adicionar')}, no canto de cima.</>,
                <>Abra o PHONEITZ pelo ícone novo na tela. Para receber notificações, vá em {b('Avisos')} e toque em {b('Ligar')}.</>,
              ]}
            />
          )}

          {aba === 'android' && (
            <div className="space-y-4">
              <div>
                <p className="mb-2 text-[13px] font-semibold text-slate-800">No Chrome</p>
                <Passos
                  itens={[
                    <>Abra este site no {b('Chrome')}.</>,
                    <>Toque nos {b('3 pontinhos ⋮')}, no canto de cima.</>,
                    <>Toque em {b('Instalar app')} (em alguns aparelhos aparece {b('Adicionar à tela inicial')}).</>,
                    <>Confirme em {b('Instalar')}.</>,
                  ]}
                />
              </div>
              <div>
                <p className="mb-2 text-[13px] font-semibold text-slate-800">No Samsung Internet</p>
                <Passos
                  itens={[
                    <>Abra este site no {b('Samsung Internet')}.</>,
                    <>Toque no {b('menu ☰')} (as 3 linhas, embaixo).</>,
                    <>Toque em {b('Adicionar página a')} e depois em {b('Tela inicial')}.</>,
                    <>Confirme em {b('Adicionar')}.</>,
                  ]}
                />
              </div>
              <p className="text-[13px] leading-snug text-slate-500">
                Depois abra pelo ícone novo. Para receber notificações, vá em {b('Avisos')}, toque em {b('Ligar')} e aceite quando o celular perguntar.
              </p>
            </div>
          )}

          {aba === 'computador' && (
            <div className="space-y-2 text-[13.5px] leading-snug text-slate-600">
              <p>
                {b('Chrome ou Edge:')} clique no ícone <IconDownload className="inline h-3 w-3 -translate-y-px align-middle" /> na barra de endereço, ou no menu {b('⋮')} →{' '}
                {b('Instalar PHONEITZ…')}
              </p>
              <p>
                {b('Safari (Mac):')} menu {b('Arquivo')} → {b('Adicionar ao Dock…')}
              </p>
              <p>{b('Firefox:')} ainda não instala apps no computador. Use Chrome, Edge ou Safari.</p>
            </div>
          )}
        </>
      )}
    </Card>
  )
}
