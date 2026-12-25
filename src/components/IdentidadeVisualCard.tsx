import { useEffect, useRef, useState } from 'react'
import { Button } from './Button'
import { ErrorMessage } from './ErrorMessage'
import { lerLojaAtual } from '../lib/vitrineApi'
import { aplicarIdentidadeSalva, ErroLogo, prepararLogo, salvarIdentidade, useIdentidade, voltarAoPadrao } from '../lib/identidadeVisual'
import { aplicarTema, type Tema } from '../lib/temaDaLogo'
import { querPersonalizarApp } from '../lib/personalizarApp'

/**
 * Identidade visual (pedido do Pedro, 24/12/2026): o dono envia a logo, o app tira as cores dela
 * e mostra a prévia no app inteiro antes de salvar. Salvo, vale no painel e na loja dos clientes.
 * compacto: versão do Início, que só aparece enquanto a loja não tem logo e só para quem marcou,
 * na tela de entrar, que quer personalizar o app.
 */
export function IdentidadeVisualCard({ compacto = false }: { compacto?: boolean }) {
  const identidade = useIdentidade()
  const [loja, setLoja] = useState<{ lojaId: string | null; dono: boolean } | null>(null)
  const [previa, setPrevia] = useState<{ logo: string; tema: Tema } | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [trabalhando, setTrabalhando] = useState(false)
  const entrada = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let vivo = true
    void lerLojaAtual()
      .then((l) => vivo && setLoja({ lojaId: l.lojaId, dono: l.dono }))
      .catch(() => vivo && setLoja({ lojaId: null, dono: false }))
    return () => {
      vivo = false
    }
  }, [])

  // Saiu da tela com uma prévia aberta: volta às cores salvas (as do momento em que sair).
  useEffect(() => () => aplicarIdentidadeSalva(), [])

  // No Início, só para quem marcou na tela de entrar que quer personalizar o app (em Ajustes aparece sempre).
  if (compacto && (identidade?.logo || !loja?.dono || !querPersonalizarApp())) return null

  async function escolher(arquivo: File | undefined) {
    if (!arquivo) return
    setErro(null)
    setTrabalhando(true)
    try {
      const pronto = await prepararLogo(arquivo)
      setPrevia(pronto)
      aplicarTema(pronto.tema)
    } catch (e) {
      setErro(e instanceof ErroLogo ? e.message : 'Não consegui ler essa imagem. Tente outra.')
    }
    setTrabalhando(false)
    if (entrada.current) entrada.current.value = ''
  }

  function cancelar() {
    setPrevia(null)
    setErro(null)
    aplicarTema(identidade?.tema ?? null)
  }

  async function aplicar() {
    if (!previa || !loja?.lojaId) return
    setTrabalhando(true)
    const { error } = await salvarIdentidade({ lojaId: loja.lojaId, logo: previa.logo, tema: previa.tema })
    setTrabalhando(false)
    if (error) return setErro(error)
    setPrevia(null)
  }

  async function padrao() {
    if (!loja?.lojaId || !confirm('Voltar às cores e ao logo padrão no painel e na loja?')) return
    setTrabalhando(true)
    const { error } = await voltarAoPadrao(loja.lojaId)
    setTrabalhando(false)
    if (error) setErro(error)
  }

  const mostrar = previa ?? (identidade?.logo || identidade?.tema ? { logo: identidade.logo, tema: identidade.tema } : null)

  return (
    <section className="rounded-3xl border border-linha bg-papel p-5" aria-label="Identidade visual" id="identidade" data-identidade-visual>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-[16px] font-medium text-grafite">{compacto ? 'Deixe o app com a cara da sua loja' : 'Identidade visual'}</h3>
          <p className="mt-1 text-[13.5px] leading-snug text-suave">
            Envie a logo da loja: o painel e a loja dos clientes ficam com as cores dela, sempre fáceis de ler.
          </p>
        </div>
      </div>

      {loja && !loja.dono && !compacto && <p className="mt-3 text-[13.5px] text-suave">Só o dono da loja pode trocar a logo e as cores.</p>}

      {mostrar && (
        <div className="mt-4 flex items-center gap-4 rounded-2xl border border-linha bg-creme p-3.5" data-previa-identidade={previa ? 'nova' : 'salva'}>
          {mostrar.logo && (
            <img src={mostrar.logo} alt="Logo da loja" className="h-14 w-auto max-w-[45%] shrink-0 object-contain" style={{ height: 56 }} />
          )}
          {mostrar.tema && (
            <div className="flex min-w-0 flex-1 flex-wrap gap-2">
              {(
                [
                  ['Principal', mostrar.tema.grafite],
                  ['Destaque', mostrar.tema.terracota],
                  ['Fundo', mostrar.tema.creme],
                ] as const
              ).map(([rotulo, cor]) => (
                <span key={rotulo} className="inline-flex items-center gap-1.5 text-[12.5px] text-suave">
                  <span className="size-5 rounded-full border border-linha-forte" style={{ background: cor }} aria-hidden="true" />
                  {rotulo}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {previa && (
        <p className="mt-3 text-[13.5px] leading-snug text-grafite" role="status">
          Prévia: o app já está com as cores novas. Se gostou, toque em <span className="font-medium">Aplicar</span>.
        </p>
      )}

      {erro && (
        <div className="mt-3">
          <ErrorMessage message={erro} />
        </div>
      )}

      {loja?.dono && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <input
            ref={entrada}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            aria-label="Escolher a logo"
            onChange={(e) => void escolher(e.target.files?.[0])}
          />
          {previa ? (
            <>
              <Button variant="primary" onClick={() => void aplicar()} disabled={trabalhando}>
                {trabalhando ? 'Salvando…' : 'Aplicar no painel e na loja'}
              </Button>
              <Button variant="secondary" onClick={cancelar} disabled={trabalhando}>
                Cancelar
              </Button>
            </>
          ) : (
            <>
              <Button variant={identidade?.logo ? 'secondary' : 'primary'} onClick={() => entrada.current?.click()} disabled={trabalhando}>
                {trabalhando ? 'Lendo a logo…' : identidade?.logo ? 'Trocar a logo' : 'Enviar a logo'}
              </Button>
              {(identidade?.logo || identidade?.tema) && !compacto && (
                <button type="button" onClick={() => void padrao()} disabled={trabalhando} className="rounded-full px-3 py-2 text-[13.5px] font-medium text-suave hover:text-grafite">
                  Voltar ao padrão
                </button>
              )}
            </>
          )}
        </div>
      )}
      {loja?.dono && !previa && <p className="mt-2 text-[12.5px] text-suave">PNG com fundo transparente fica melhor. JPG e WebP também servem.</p>}
    </section>
  )
}
