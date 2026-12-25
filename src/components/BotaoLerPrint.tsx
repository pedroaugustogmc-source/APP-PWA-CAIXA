import { useEffect, useRef, useState } from 'react'
import { juntarLeituras, LEITURA_VAZIA, lerPrintDoIphone, leituraVazia, resumoLeitura, type LeituraPrint } from '../lib/conferenciaCompra'
import { souDonoDaLoja } from '../lib/donoDaLoja'

// Leitura por print (pedido do Pedro, 24/12/2026): o print da tela "Sobre" ou "Saúde da Bateria"
// preenche modelo, capacidade, bateria e IMEI. A leitura roda no próprio aparelho, sem custo
// e sem mandar a imagem para fora. Só o dono da loja vê o botão.

interface Props {
  /** Recebe o que foi lido (tudo junto), os arquivos e a leitura de cada arquivo (para guardar cada print no item certo). */
  aoLer: (leitura: LeituraPrint, arquivos: File[], porArquivo: LeituraPrint[]) => void | Promise<void>
  /** Mostra o botão mesmo sem conferir se é o dono (a tela que usa já conferiu). */
  semConferirDono?: boolean
  rotulo?: string
}

export function BotaoLerPrint({ aoLer, semConferirDono, rotulo = 'Ler print da tela Sobre ou Bateria' }: Props) {
  const [dono, setDono] = useState<boolean>(!!semConferirDono)
  const [lendo, setLendo] = useState<string | null>(null)
  const [resultado, setResultado] = useState<{ tipo: 'ok' | 'nada' | 'erro'; texto: string } | null>(null)
  const entrada = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (semConferirDono) return
    let vivo = true
    void souDonoDaLoja().then((d) => vivo && setDono(d))
    return () => {
      vivo = false
    }
  }, [semConferirDono])

  if (!dono) return null

  async function ler(arquivos: File[]) {
    if (!arquivos.length) return
    setResultado(null)
    try {
      const [{ prepararPrintParaLeitura }, { lerTextoLivre }] = await Promise.all([import('../lib/fotosVitrine'), import('../lib/leitorTexto')])
      let total: LeituraPrint = { ...LEITURA_VAZIA }
      const porArquivo: LeituraPrint[] = []
      for (let i = 0; i < arquivos.length; i++) {
        setLendo(arquivos.length > 1 ? `Lendo o print ${i + 1} de ${arquivos.length}…` : 'Lendo o print…')
        const tela = await prepararPrintParaLeitura(arquivos[i]!)
        const texto = await lerTextoLivre(tela)
        const lido = lerPrintDoIphone(texto)
        porArquivo.push(lido)
        total = juntarLeituras(total, lido)
      }
      if (leituraVazia(total)) {
        setResultado({ tipo: 'nada', texto: 'Não consegui ler esse print. Use o print inteiro da tela Sobre (Ajustes › Geral › Sobre) ou da Saúde da Bateria, sem cortar.' })
        return
      }
      await aoLer(total, arquivos, porArquivo)
      setResultado({ tipo: 'ok', texto: `Li do print: ${resumoLeitura(total)}. Confira antes de salvar.` })
    } catch (e) {
      setResultado({ tipo: 'erro', texto: e instanceof Error && e.message ? e.message : 'Não deu para ler o print. Tente de novo.' })
    } finally {
      setLendo(null)
      if (entrada.current) entrada.current.value = ''
    }
  }

  return (
    <div className="space-y-2" data-ler-print>
      <input
        ref={entrada}
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        aria-label="Escolher prints do iPhone"
        data-entrada-print
        onChange={(e) => void ler(Array.from(e.target.files ?? []).slice(0, 3))}
      />
      <button
        type="button"
        disabled={!!lendo}
        onClick={() => entrada.current?.click()}
        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-linha-forte bg-papel px-4 text-[14.5px] font-medium text-grafite transition-colors hover:border-grafite disabled:opacity-60"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <rect x="6" y="2.5" width="12" height="19" rx="2.5" />
          <path d="M9.5 7.5h5M9.5 11h5M9.5 14.5h3" />
        </svg>
        {lendo ?? rotulo}
      </button>
      {lendo && <p className="text-[12.5px] text-suave">Na primeira vez o leitor baixa uns 7 MB; depois fica guardado no aparelho. Nada sai do seu celular.</p>}
      {resultado && (
        <p
          role="status"
          data-resultado-print={resultado.tipo}
          className={`rounded-2xl px-3 py-2 text-[13px] leading-snug ${resultado.tipo === 'ok' ? 'bg-vitrine text-grafite' : 'border border-alerta/30 bg-alerta/5 text-alerta'}`}
        >
          {resultado.texto}
        </p>
      )}
    </div>
  )
}
