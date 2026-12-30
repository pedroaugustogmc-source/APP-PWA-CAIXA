import { Component, type ReactNode } from 'react'

// Rede de segurança de cada tela do painel: se uma tela falhar (ou não puder ser baixada sem internet),
// só ela mostra o aviso; o menu, a barra de cima e o resto do app continuam funcionando.

interface Props {
  children: ReactNode
}
interface Estado {
  erro: Error | null
}

export function ehFalhaDeDownload(e: unknown): boolean {
  const m = e instanceof Error ? `${e.name} ${e.message}` : String(e)
  return /dynamically imported module|Importing a module script failed|ChunkLoadError|Loading chunk|error loading dynamically imported/i.test(m)
}

export class ErroDeTela extends Component<Props, Estado> {
  state: Estado = { erro: null }

  static getDerivedStateFromError(erro: Error): Estado {
    return { erro }
  }

  componentDidCatch(erro: Error) {
    // Fica no console para o diagnóstico; a tela mostra só o aviso.
    console.warn('Tela com erro:', erro.message)
  }

  render() {
    const { erro } = this.state
    if (!erro) return this.props.children
    const download = ehFalhaDeDownload(erro)
    const semRede = typeof navigator !== 'undefined' && navigator.onLine === false
    return (
      <div role="alert" className="rounded-3xl border border-linha bg-papel p-6 text-center" data-erro-tela={download ? 'download' : 'tela'}>
        <p className="text-[16px] font-semibold text-grafite">{download && semRede ? 'Esta tela ainda não está neste aparelho' : download ? 'Não consegui abrir esta tela' : 'Algo deu errado nesta tela'}</p>
        <p className="mx-auto mt-1.5 max-w-sm text-[14px] leading-relaxed text-suave">
          {download && semRede
            ? 'Sem internet ela não abre. As outras telas que você já abriu continuam funcionando; esta abre quando a internet voltar.'
            : download
              ? 'Pode ser a internet oscilando ou uma versão nova do painel. Toque abaixo para tentar de novo.'
              : 'Seus dados estão salvos. Toque abaixo para abrir a tela de novo.'}
        </p>
        <button
          type="button"
          onClick={() => (download ? window.location.reload() : this.setState({ erro: null }))}
          className="mt-4 inline-flex min-h-10 items-center rounded-full bg-grafite px-5 text-[14px] font-medium text-creme"
          data-erro-tela-tentar
        >
          Tentar de novo
        </button>
      </div>
    )
  }
}
