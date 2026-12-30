import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAparelhos } from '../hooks/useAparelhos'
import { EstoqueSubNav } from '../components/EstoqueSubNav'
import { lerPrintDoIphone, type LeituraPrint } from '../lib/conferenciaCompra'
import { MODELOS_APPLE } from '../loja/lib/catalogo-apple'
import { agruparLeituras, conferirLinha, nomeDoAparelhoLote, type LinhaLote } from '../lib/loteCadastro'
import { todayISO } from '../lib/calculations'

// Cadastro em lote (aprovado pelo Pedro, 25/12/2026, noite): vários prints da tela Sobre de uma vez.
// A leitura roda no próprio aparelho (a imagem não sai dele). Nada é salvo antes de conferir.

interface Linha extends LinhaLote {
  cor: string
  custo: string
  dataCompra: string
  condicao: 'seminovo' | 'novo'
  resultado?: 'ok' | string
}

const campo = 'w-full rounded-xl border border-linha-forte bg-papel px-3 py-2 text-[14.5px] text-grafite'

export function CadastroLotePage() {
  const { aparelhos, criar } = useAparelhos()
  const [linhas, setLinhas] = useState<Linha[]>([])
  const [ignorados, setIgnorados] = useState<number[]>([])
  const [lendo, setLendo] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const entrada = useRef<HTMLInputElement>(null)
  const hoje = todayISO()

  async function ler(arquivos: File[]) {
    if (!arquivos.length) return
    setErro(null)
    try {
      const [{ prepararPrintParaLeitura }, { lerTextoLivre }] = await Promise.all([import('../lib/fotosVitrine'), import('../lib/leitorTexto')])
      const porArquivo: LeituraPrint[] = []
      for (let i = 0; i < arquivos.length; i++) {
        setLendo(`Lendo o print ${i + 1} de ${arquivos.length}…`)
        porArquivo.push(lerPrintDoIphone(await lerTextoLivre(await prepararPrintParaLeitura(arquivos[i]!))))
      }
      const g = agruparLeituras(porArquivo)
      setLinhas((antes) => [...antes, ...g.linhas.map((l) => ({ ...l, chave: `${Date.now()}-${l.chave}`, cor: '', custo: '', dataCompra: hoje, condicao: 'seminovo' as const }))])
      setIgnorados(g.ignorados)
      if (!g.linhas.length) setErro('Não achei IMEI nesses prints. Use o print inteiro da tela Sobre (Ajustes › Geral › Sobre).')
    } catch (e) {
      setErro(e instanceof Error && e.message ? e.message : 'Não deu para ler os prints. Tente de novo.')
    } finally {
      setLendo(null)
      if (entrada.current) entrada.current.value = ''
    }
  }

  const imeisNoEstoque = useMemo(() => new Set(aparelhos.flatMap((a) => [a.imei, a.imei2]).filter((x): x is string => !!x)), [aparelhos])
  const conferencias = linhas.map((l) =>
    l.resultado === 'ok'
      ? { ok: true, problemas: [] }
      : conferirLinha(
          { modelo: l.modelo, capacidadeGb: l.capacidadeGb, imei: l.imei, custo: Number(l.custo.replace(/\./g, '').replace(',', '.')), dataCompra: l.dataCompra },
          { imeisNoEstoque, imeisNoLote: linhas.filter((x) => x.resultado !== 'ok').map((x) => x.imei ?? ''), hoje },
        ),
  )
  const pendentes = linhas.filter((l) => l.resultado !== 'ok')
  const prontas = pendentes.length > 0 && linhas.every((l, i) => l.resultado === 'ok' || conferencias[i]!.ok)
  const mudar = (chave: string, p: Partial<Linha>) => setLinhas((ls) => ls.map((l) => (l.chave === chave ? { ...l, ...p } : l)))

  async function cadastrar() {
    setSalvando(true)
    setErro(null)
    for (const l of linhas) {
      if (l.resultado === 'ok' || !l.modelo) continue
      const { error } = await criar({
        nome: nomeDoAparelhoLote(l.modelo, l.capacidadeGb, l.cor),
        categoria_id: null,
        fornecedor_id: null,
        identificador: null,
        modelo: l.modelo.nome,
        cor: l.cor.trim() || null,
        capacidade_gb: l.capacidadeGb,
        bateria_saude: l.condicao === 'novo' ? null : l.bateria,
        imei: l.imei,
        imei2: l.imei2,
        condicao: l.condicao,
        data_compra: l.dataCompra,
        custo_compra: Number(l.custo.replace(/\./g, '').replace(',', '.')),
        custos_extras: [],
        dias_planejados: null,
        observacoes: l.serie ? `Número de série ${l.serie}` : null,
        preco_sugerido: null,
      })
      mudar(l.chave, { resultado: error ? error : 'ok' })
    }
    setSalvando(false)
  }

  const feitos = linhas.filter((l) => l.resultado === 'ok').length
  return (
    <div className="space-y-4">
      <EstoqueSubNav />
      <div>
        <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-grafite">Cadastrar vários por print</h2>
        <p className="mt-0.5 text-[13.5px] leading-snug text-suave">
          Escolha os prints da tela Sobre de cada aparelho (Ajustes › Geral › Sobre). Se tiver o da Saúde da Bateria, mande logo depois do Sobre do mesmo aparelho. A leitura é feita aqui no celular.
        </p>
      </div>

      <section className="rounded-3xl border border-linha bg-papel p-4" data-lote>
        <input ref={entrada} type="file" accept="image/*" multiple className="hidden" onChange={(e) => void ler([...(e.target.files ?? [])])} data-lote-arquivos />
        <button
          type="button"
          onClick={() => entrada.current?.click()}
          disabled={!!lendo || salvando}
          className="flex min-h-12 w-full items-center justify-center rounded-2xl border border-dashed border-linha-forte bg-vitrine/60 px-4 text-[14.5px] font-medium text-grafite hover:border-grafite disabled:opacity-60"
          data-lote-escolher
        >
          {lendo ?? (linhas.length ? 'Ler mais prints' : 'Escolher os prints')}
        </button>
        {erro && <p className="mt-2 text-[13.5px] text-loss">{erro}</p>}
        {ignorados.length > 0 && (
          <p className="mt-2 text-[12.5px] text-suave" data-lote-ignorados>
            {ignorados.length === 1 ? `O print ${ignorados[0]} ficou de fora` : `Os prints ${ignorados.join(', ')} ficaram de fora`} (sem IMEI e sem um Sobre antes dele).
          </p>
        )}
      </section>

      {linhas.map((l, i) => {
        const c = conferencias[i]!
        const capacidades = l.modelo?.capacidades ?? [64, 128, 256, 512, 1024]
        return (
          <section key={l.chave} className={`rounded-3xl border p-4 ${l.resultado === 'ok' ? 'border-profit/40 bg-profit/[0.05]' : 'border-linha bg-papel'}`} data-lote-linha={l.imei ?? i}>
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-[14.5px] font-semibold text-grafite">
                {l.modelo ? nomeDoAparelhoLote(l.modelo, l.capacidadeGb, l.cor) : `Aparelho ${i + 1}`}
              </p>
              {l.resultado !== 'ok' ? (
                <button type="button" onClick={() => setLinhas((ls) => ls.filter((x) => x.chave !== l.chave))} className="text-[12.5px] text-suave underline underline-offset-2">
                  Tirar
                </button>
              ) : (
                <span className="text-[13px] font-medium text-profit">Cadastrado</span>
              )}
            </div>
            <p className="text-[12px] text-suave">
              IMEI final {l.imei?.slice(-4) ?? '—'} · print {l.prints.join(' e ')}
              {l.bateria !== null ? ` · bateria ${l.bateria}%` : ''}
            </p>
            {l.resultado !== 'ok' && (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <label className="text-[12px] text-suave">
                  Modelo
                  <select value={l.modelo?.slug ?? ''} onChange={(e) => mudar(l.chave, { modelo: MODELOS_APPLE.find((m) => m.slug === e.target.value) ?? null })} className={`${campo} mt-0.5`}>
                    <option value="">Escolha</option>
                    {MODELOS_APPLE.map((m) => (
                      <option key={m.slug} value={m.slug}>
                        {m.nome}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-[12px] text-suave">
                  Capacidade
                  <select value={l.capacidadeGb ?? ''} onChange={(e) => mudar(l.chave, { capacidadeGb: Number(e.target.value) || null })} className={`${campo} mt-0.5`}>
                    <option value="">Escolha</option>
                    {capacidades.map((g) => (
                      <option key={g} value={g}>
                        {g >= 1024 ? `${g / 1024} TB` : `${g} GB`}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-[12px] text-suave">
                  Quanto pagou (R$)
                  <input inputMode="decimal" value={l.custo} onChange={(e) => mudar(l.chave, { custo: e.target.value })} className={`${campo} mt-0.5 tabular-nums`} data-lote-custo />
                </label>
                <label className="text-[12px] text-suave">
                  Data da compra
                  <input type="date" max={hoje} value={l.dataCompra} onChange={(e) => mudar(l.chave, { dataCompra: e.target.value })} className={`${campo} mt-0.5`} />
                </label>
                <label className="text-[12px] text-suave">
                  Cor
                  <input value={l.cor} onChange={(e) => mudar(l.chave, { cor: e.target.value })} list={`cores-${l.chave}`} className={`${campo} mt-0.5`} />
                  <datalist id={`cores-${l.chave}`}>{(l.modelo?.cores ?? []).map((c2) => <option key={c2} value={c2} />)}</datalist>
                </label>
                <label className="text-[12px] text-suave">
                  Tipo
                  <select value={l.condicao} onChange={(e) => mudar(l.chave, { condicao: e.target.value as Linha['condicao'] })} className={`${campo} mt-0.5`}>
                    <option value="seminovo">Seminovo</option>
                    <option value="novo">Lacrado</option>
                  </select>
                </label>
              </div>
            )}
            {l.resultado && l.resultado !== 'ok' && <p className="mt-2 text-[13px] text-loss">{l.resultado}</p>}
            {l.resultado !== 'ok' && !c.ok && (
              <p className="mt-2 text-[12.5px] text-alerta" data-lote-problemas>
                Falta: {c.problemas.join(' · ')}
              </p>
            )}
          </section>
        )
      })}

      {linhas.length > 0 && (
        <div className="sticky bottom-24 z-10 rounded-3xl border border-linha bg-papel/95 p-3 backdrop-blur-sm">
          {feitos > 0 && pendentes.length === 0 ? (
            <p className="text-center text-[14px] font-medium text-profit" data-lote-pronto>
              {feitos} {feitos === 1 ? 'aparelho cadastrado' : 'aparelhos cadastrados'}.{' '}
              <Link to="/estoque/aparelhos" className="text-grafite underline underline-offset-2">
                Ver no estoque
              </Link>
            </p>
          ) : (
            <button type="button" disabled={!prontas || salvando} onClick={() => void cadastrar()} className="min-h-12 w-full rounded-full bg-grafite text-[15px] font-medium text-creme disabled:opacity-50" data-lote-cadastrar>
              {salvando ? 'Cadastrando…' : `Cadastrar ${pendentes.length} ${pendentes.length === 1 ? 'aparelho' : 'aparelhos'}`}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
