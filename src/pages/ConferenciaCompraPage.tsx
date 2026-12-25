import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Button } from '../components/Button'
import { ErrorMessage } from '../components/ErrorMessage'
import { inputClass } from '../components/Field'
import { LoadingSpinner } from '../components/LoadingSpinner'
import { BotaoLerPrint } from '../components/BotaoLerPrint'
import { useConferenciaCompra, type FotoConferencia } from '../hooks/useConferenciaCompra'
import {
  ITENS_CONFERENCIA,
  TITULO_ITEM,
  compararComCadastro,
  faltaParaConcluir,
  leituraVazia,
  resumoLeitura,
  type DefinicaoItem,
  type ItemConferencia,
  type LeituraPrint,
} from '../lib/conferenciaCompra'
import { hojeNoBrasil } from '../lib/vitrine'

// Conferência de compra com prova + leitura por print (pedido do Pedro, 24/12/2026).
// Só o dono da loja vê. O cliente vê, no máximo, "IMEI consultado na Anatel em DD/MM/AAAA" na Loja,
// e só se o Pedro tocar em "Mostrar na Loja".

const dataBr = (iso: string | null | undefined) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '')
function dataHoraBr(iso: string): string {
  const d = new Date(iso)
  return d.toLocaleString('pt-BR', { timeZone: 'America/Araguaina', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

export default function ConferenciaCompraPage() {
  const { id } = useParams()
  const c = useConferenciaCompra(id)
  const [erroAcao, setErroAcao] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [leitura, setLeitura] = useState<LeituraPrint | null>(null)
  const [dados, setDados] = useState({ vendedor: '', origem_link: '', observacoes: '' })
  const [dataAnatel, setDataAnatel] = useState(hojeNoBrasil())
  // A caixinha muda na hora do toque; o banco confirma logo depois (se falhar, volta e avisa).
  const [marcacoes, setMarcacoes] = useState<Partial<Record<ItemConferencia, boolean>>>({})
  const carregouDados = useRef(false)

  useEffect(() => {
    if (c.conferencia && !carregouDados.current) {
      carregouDados.current = true
      setDados({ vendedor: c.conferencia.vendedor ?? '', origem_link: c.conferencia.origem_link ?? '', observacoes: c.conferencia.observacoes ?? '' })
    }
  }, [c.conferencia])

  if (c.carregando) return <LoadingSpinner />
  if (c.dono === false) {
    return (
      <div className="space-y-3">
        <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-grafite">Conferência de compra</h2>
        <p className="text-[14px] text-suave">Só o dono da loja vê a conferência de compra.</p>
      </div>
    )
  }
  if (!c.aparelho) {
    return (
      <div className="space-y-3">
        <Link to="/estoque/aparelhos" className="text-[14px] font-medium text-suave hover:text-grafite">
          ← Aparelhos
        </Link>
        {c.erro ? <ErrorMessage message={c.erro} /> : <p className="text-[14px] text-suave">Aparelho não encontrado.</p>}
      </div>
    )
  }

  const conf = c.conferencia
  const concluida = !!conf?.concluida_em
  const itens: Partial<Record<ItemConferencia, boolean>> = { ...(conf?.itens ?? {}), ...marcacoes }
  const fotosPorItem = c.fotos.reduce<Partial<Record<ItemConferencia, number>>>((t, f) => ({ ...t, [f.item]: (t[f.item] ?? 0) + 1 }), {})
  const falta = faltaParaConcluir(itens, fotosPorItem)
  const diferencas = leitura ? compararComCadastro(leitura, c.aparelho) : []
  const vazios = leitura
    ? ([
        !c.aparelho.modelo && leitura.modelo ? 'modelo' : null,
        !c.aparelho.capacidade_gb && leitura.capacidadeGb ? 'capacidade' : null,
        c.aparelho.bateria_saude === null && leitura.bateria !== null ? 'bateria' : null,
        !c.aparelho.imei && leitura.imei ? 'IMEI' : null,
        !c.aparelho.imei2 && leitura.imei2 && leitura.imei2 !== c.aparelho.imei ? 'IMEI 2' : null,
      ].filter(Boolean) as string[])
    : []
  const anatelPronta = itens.anatel === true && (fotosPorItem.anatel ?? 0) > 0

  async function acao(p: Promise<{ error: string | null }>, ok?: string) {
    setErroAcao(null)
    setAviso(null)
    const r = await p
    if (r.error) setErroAcao(r.error)
    else if (ok) setAviso(ok)
  }

  async function aoLerPrint(l: LeituraPrint, arquivos: File[], porArquivo: LeituraPrint[]) {
    setLeitura(l)
    // O print lido é prova: cada um vai para o item certo (tela Sobre ou Saúde da bateria) e fica marcado.
    const marcados: Partial<Record<ItemConferencia, boolean>> = {}
    for (let i = 0; i < arquivos.length; i++) {
      const lido = porArquivo[i]
      if (!lido || leituraVazia(lido)) continue
      const item: ItemConferencia = lido.modelo || lido.imei || lido.capacidadeGb || lido.serie ? 'sobre' : 'bateria'
      const r = await c.enviarFotos(item, [arquivos[i]!])
      if (r.error) {
        setErroAcao(r.error)
        return
      }
      marcados[item] = true
    }
    if (concluida) return
    setMarcacoes((m) => ({ ...m, ...marcados }))
    await c.salvar({ itens: { ...itens, ...marcados }, lido: { resumo: resumoLeitura(l), lido_em: new Date().toISOString() } })
  }

  function corrigir() {
    if (!leitura || !c.aparelho) return
    const m: Parameters<typeof c.corrigirCadastro>[0] = {}
    if (leitura.modelo) m.modelo = leitura.modelo.nome
    if (leitura.capacidadeGb) m.capacidade_gb = leitura.capacidadeGb
    if (leitura.bateria !== null) m.bateria_saude = leitura.bateria
    const imeis = [c.aparelho.imei, c.aparelho.imei2].map((x) => (x ?? '').replace(/\D/g, ''))
    if (leitura.imei && !imeis.includes(leitura.imei)) m.imei = leitura.imei
    if (leitura.imei2 && !imeis.includes(leitura.imei2) && leitura.imei2 !== m.imei) m.imei2 = leitura.imei2
    void acao(c.corrigirCadastro(m), 'Cadastro atualizado com o que o print mostra.')
    setLeitura(null)
  }

  function concluir() {
    if (!window.confirm('Depois de concluída, a conferência vira prova: o checklist trava e as fotos não podem mais ser apagadas. Concluir agora?')) return
    void acao(c.concluir(), 'Conferência concluída e guardada como prova.')
  }

  return (
    <div className={`space-y-5 ${concluida ? '' : 'pb-28'}`}>
      <div className="space-y-2">
        <Link to="/estoque/aparelhos" className="text-[14px] font-medium text-suave hover:text-grafite">
          ← Aparelhos
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-grafite">Conferência de compra</h2>
            <p className="mt-1 break-words text-[14px] leading-snug text-suave">
              {c.aparelho.nome ?? c.aparelho.modelo ?? 'Aparelho'}
              {c.aparelho.data_compra ? ` · comprado em ${dataBr(c.aparelho.data_compra)}` : ''}. Só você vê; fica guardada como prova de procedência.
            </p>
          </div>
          <span
            data-situacao-conferencia={concluida ? 'concluida' : 'aberta'}
            className={`shrink-0 rounded-full px-3 py-1 text-[12.5px] font-medium ${concluida ? 'bg-ok/10 text-ok' : 'bg-vitrine text-grafite'}`}
          >
            {concluida ? `Concluída em ${dataHoraBr(conf!.concluida_em!)}` : falta.length ? `Faltam ${falta.length} obrigatório${falta.length > 1 ? 's' : ''}` : 'Pronta para concluir'}
          </span>
        </div>
      </div>

      {c.erro && <ErrorMessage message={c.erro} />}
      {erroAcao && <ErrorMessage message={erroAcao} />}
      {aviso && (
        <p role="status" className="rounded-2xl bg-ok/10 px-3 py-2 text-[13.5px] text-ok" data-aviso-conferencia>
          {aviso}
        </p>
      )}

      <section aria-label="Ler print do iPhone" className="space-y-3 rounded-3xl border border-linha bg-papel p-4 sm:p-5">
        <div>
          <h3 className="text-[16px] font-semibold text-grafite">Ler print do iPhone</h3>
          <p className="mt-0.5 text-[13.5px] leading-snug text-suave">
            Tire print de Ajustes › Geral › Sobre e de Ajustes › Bateria › Saúde da Bateria. O app confere com o cadastro e guarda os prints como prova.
          </p>
        </div>
        <BotaoLerPrint semConferirDono rotulo="Escolher os prints do iPhone" aoLer={aoLerPrint} />
        {leitura && (
          <div className="space-y-2" data-comparacao-print>
            {diferencas.length === 0 && vazios.length === 0 ? (
              <p className="rounded-2xl bg-ok/10 px-3 py-2 text-[13.5px] text-ok" data-print-bate>
                O print bate com o cadastro.
              </p>
            ) : (
              <div className="space-y-2 rounded-2xl border border-alerta/30 bg-alerta/5 px-3 py-2.5 text-[13.5px]" data-print-diferente>
                {diferencas.map((d) => (
                  <p key={d.campo} className="text-alerta">
                    {d.campo === 'imei' ? 'IMEI' : d.campo[0]!.toUpperCase() + d.campo.slice(1)} diferente: no cadastro {d.noCadastro}, no print {d.noPrint}.
                  </p>
                ))}
                {diferencas.some((d) => d.campo === 'imei') && <p className="font-medium text-alerta">IMEI diferente é sinal de troca de aparelho ou de placa: confira antes de pagar.</p>}
                {vazios.length > 0 && <p className="text-grafite">O print tem o que falta no cadastro: {vazios.join(', ')}.</p>}
                <Button size="sm" variant="primary" onClick={corrigir}>
                  Corrigir o cadastro com o print
                </Button>
              </div>
            )}
          </div>
        )}
      </section>

      <section aria-label="Checklist" className="space-y-3">
        <h3 className="px-1 text-[13px] font-semibold uppercase tracking-[0.08em] text-suave">Checklist com prova</h3>
        {ITENS_CONFERENCIA.map((def) => (
          <CartaoItem
            key={def.chave}
            def={def}
            marcado={itens[def.chave] === true}
            fotos={c.fotos.filter((f) => f.item === def.chave)}
            concluida={concluida}
            aoMarcar={async (v) => {
              setMarcacoes((m) => ({ ...m, [def.chave]: v }))
              setErroAcao(null)
              const r = await c.salvar({ itens: { ...itens, [def.chave]: v } })
              if (r.error) {
                setMarcacoes((m) => {
                  const resto = { ...m }
                  delete resto[def.chave]
                  return resto
                })
                setErroAcao(r.error)
              }
            }}
            aoEnviar={(arquivos) => acao(c.enviarFotos(def.chave, arquivos))}
            aoApagar={(f) => {
              if (window.confirm('Apagar esta foto?')) void acao(c.apagarFoto(f))
            }}
          />
        ))}
      </section>

      {c.vitrine && anatelPronta && (
        <section aria-label="O que o cliente vê" className="space-y-2 rounded-3xl border border-linha bg-papel p-4 sm:p-5" data-anatel-loja>
          <h3 className="text-[16px] font-semibold text-grafite">O que o cliente pode ver</h3>
          {c.vitrine.imei_consultado && c.vitrine.imei_consultado_em ? (
            <p className="text-[13.5px] text-suave">
              A Loja ({c.vitrine.codigo}) já mostra: <span className="text-grafite">IMEI regular, consultado na Anatel em {dataBr(c.vitrine.imei_consultado_em)}</span>. O número do IMEI nunca aparece.
            </p>
          ) : (
            <>
              <p className="text-[13.5px] leading-snug text-suave">
                Na Loja ({c.vitrine.codigo}), o cliente vê só a frase <span className="text-grafite">"IMEI regular, consultado na Anatel em {dataBr(dataAnatel)}"</span>, sem o número e sem as fotos.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <input type="date" aria-label="Data da consulta na Anatel" value={dataAnatel} max={hojeNoBrasil()} onChange={(e) => setDataAnatel(e.target.value)} className={`${inputClass} max-w-[11rem]`} />
                <Button size="sm" variant="primary" onClick={() => void acao(c.marcarAnatelNaLoja(dataAnatel), 'A Loja agora mostra a consulta da Anatel.')}>
                  Mostrar na Loja
                </Button>
              </div>
            </>
          )}
        </section>
      )}

      <section aria-label="Dados da compra" className="space-y-3 rounded-3xl border border-linha bg-papel p-4 sm:p-5" data-dados-compra>
        <div>
          <h3 className="text-[16px] font-semibold text-grafite">Dados da compra</h3>
          <p className="mt-0.5 text-[13.5px] text-suave">De quem você comprou e onde estava anunciado.</p>
        </div>
        <label className="block space-y-1">
          <span className="text-[14px] font-medium text-grafite">Vendedor (nome e contato)</span>
          <input value={dados.vendedor} disabled={concluida} maxLength={200} onChange={(e) => setDados((d) => ({ ...d, vendedor: e.target.value }))} className={inputClass} />
        </label>
        <label className="block space-y-1">
          <span className="text-[14px] font-medium text-grafite">Link do anúncio</span>
          <input value={dados.origem_link} disabled={concluida} maxLength={500} inputMode="url" onChange={(e) => setDados((d) => ({ ...d, origem_link: e.target.value }))} className={inputClass} />
        </label>
        <label className="block space-y-1">
          <span className="text-[14px] font-medium text-grafite">Observações</span>
          <textarea value={dados.observacoes} maxLength={2000} rows={3} onChange={(e) => setDados((d) => ({ ...d, observacoes: e.target.value }))} className={inputClass} />
        </label>
        <Button
          size="sm"
          onClick={() =>
            void acao(
              c.salvar(
                concluida
                  ? { observacoes: dados.observacoes.trim() || null }
                  : { vendedor: dados.vendedor.trim() || null, origem_link: dados.origem_link.trim() || null, observacoes: dados.observacoes.trim() || null },
              ),
              'Dados da compra salvos.',
            )
          }
        >
          Salvar dados
        </Button>
      </section>

      {!concluida && (
        // Barra fixa igual à da ficha da Loja (a área do app rola por dentro, então "sticky" não flutuaria).
        <div className="fixed inset-x-0 bottom-[calc(4.35rem+env(safe-area-inset-bottom))] z-30 border-t border-linha bg-papel/95 px-4 py-3 backdrop-blur-sm" data-barra-conferencia data-barra-inferior>
          <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-2">
            <p className="min-w-0 flex-1 text-[13px] leading-snug text-suave" role="status">
              {falta.length ? `Falta: ${falta.map((k) => TITULO_ITEM[k]).join(', ')}.` : 'Tudo pronto. Concluir trava a conferência como prova.'}
            </p>
            <Button variant="primary" disabled={falta.length > 0} onClick={concluir}>
              Concluir conferência
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

function CartaoItem({
  def,
  marcado,
  fotos,
  concluida,
  aoMarcar,
  aoEnviar,
  aoApagar,
}: {
  def: DefinicaoItem
  marcado: boolean
  fotos: FotoConferencia[]
  concluida: boolean
  aoMarcar: (v: boolean) => void | Promise<void>
  aoEnviar: (arquivos: File[]) => Promise<void>
  aoApagar: (f: FotoConferencia) => void
}) {
  const entrada = useRef<HTMLInputElement>(null)
  const [enviando, setEnviando] = useState(false)
  const situacao = marcado && fotos.length ? 'ok' : marcado ? 'sem-foto' : fotos.length ? 'sem-marcar' : 'vazio'
  return (
    <div className="space-y-3 rounded-3xl border border-linha bg-papel p-4" data-item={def.chave} data-situacao={situacao}>
      <div className="flex items-start justify-between gap-3">
        <label className="flex min-w-0 items-start gap-3">
          <input
            type="checkbox"
            checked={marcado}
            disabled={concluida}
            onChange={(e) => void aoMarcar(e.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-grafite)]"
            aria-label={`${def.titulo}: conferido`}
          />
          <span className="min-w-0">
            <span className="block text-[15px] font-semibold text-grafite">{def.titulo}</span>
            <span className="mt-0.5 block text-[13px] leading-snug text-suave">{def.dica}</span>
          </span>
        </label>
        {def.obrigatorio && <span className="shrink-0 rounded-full bg-vitrine px-2.5 py-0.5 text-[11.5px] font-medium text-grafite">obrigatório</span>}
      </div>
      {fotos.length > 0 && (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {fotos.map((f) => (
            <div key={f.id} className="relative overflow-hidden rounded-2xl border border-linha bg-vitrine" data-foto-prova>
              {f.url ? (
                <a href={f.url} target="_blank" rel="noreferrer noopener" aria-label={`Abrir foto de ${def.titulo}`}>
                  <img src={f.url} alt={`Prova: ${def.titulo}`} className="aspect-square w-full object-cover" loading="lazy" />
                </a>
              ) : (
                <div className="flex aspect-square items-center justify-center text-[12px] text-suave">foto</div>
              )}
              {!concluida && (
                <button
                  type="button"
                  onClick={() => aoApagar(f)}
                  className="absolute right-1 top-1 rounded-full bg-papel/90 px-2 py-0.5 text-[11.5px] font-medium text-alerta"
                  aria-label={`Apagar foto de ${def.titulo}`}
                >
                  Apagar
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[12.5px] text-suave">
          {situacao === 'ok'
            ? `Conferido · ${fotos.length} foto${fotos.length > 1 ? 's' : ''}`
            : concluida && fotos.length
              ? `${fotos.length} foto${fotos.length > 1 ? 's' : ''} guardada${fotos.length > 1 ? 's' : ''} depois da conclusão`
              : situacao === 'sem-foto'
              ? 'Falta a foto'
              : situacao === 'sem-marcar'
                ? 'Falta marcar como conferido'
                : def.obrigatorio
                  ? 'Falta conferir e fotografar'
                  : 'Opcional'}
        </p>
        <input
          ref={entrada}
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          aria-label={`Adicionar foto: ${def.titulo}`}
          onChange={async (e) => {
            const arquivos = Array.from(e.target.files ?? []).slice(0, 6)
            if (!arquivos.length) return
            setEnviando(true)
            await aoEnviar(arquivos)
            setEnviando(false)
            if (entrada.current) entrada.current.value = ''
          }}
        />
        <Button size="sm" disabled={enviando} onClick={() => entrada.current?.click()}>
          {enviando ? 'Enviando…' : '+ Foto'}
        </Button>
      </div>
    </div>
  )
}
