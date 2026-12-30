import { useState, type FormEvent, type ReactNode } from 'react'
import { Modal } from './Modal'
import { Field, inputClass } from './Field'
import { DateInput } from './DateInput'
import { ErrorMessage } from './ErrorMessage'
import { Button } from './Button'
import { IconPlus } from './icons'
import { custoTotalAparelho, todayISO } from '../lib/calculations'
import { formatBRL } from '../lib/format'
import { imeiValido } from '../lib/luhn'
import type { Aparelho, Categoria, CondicaoAparelho, CustoExtra, Fornecedor } from '../types/domain'
import type { AparelhoInput } from '../hooks/useAparelhos'
import type { FornecedorInput } from '../hooks/useFornecedores'
import { BotaoLerImei } from './BotaoLerImei'
import { BotaoLerPrint } from './BotaoLerPrint'
import { imeiRepetido, modeloDoCatalogo, sugerirModeloPeloImei, type AparelhoConhecido } from '../lib/imeiCamera'
import { PrecoInteligenteCard } from './PrecoInteligenteCard'
import { usePrecosMercado } from '../hooks/usePrecosMercado'
import { LinhaDoTempoAparelho } from './LinhaDoTempoAparelho'

interface Props {
  categorias: Categoria[]
  fornecedores: Fornecedor[]
  aparelhoInicial?: Aparelho | null
  /** Aparelho novo já preenchido (JARVIS: "cadastra iPhone 13 128 azul bateria 89 por 2100"). Só vale sem aparelhoInicial. */
  preenchimento?: PreenchimentoAparelho | null
  onClose: () => void
  onSubmit: (
    input: AparelhoInput,
    categoria: Categoria | null,
    fornecedor: Fornecedor | null,
  ) => Promise<{ error: string | null }>
  onCriarCategoria: (nome: string) => Promise<{ error: string | null; categoria?: Categoria }>
  onCriarFornecedor: (input: FornecedorInput) => Promise<{ error: string | null; fornecedor?: Fornecedor }>
  /** Aparelhos já cadastrados: avisam IMEI repetido e sugerem o modelo pelo começo do IMEI. */
  conhecidos?: AparelhoConhecido[]
}

const CONDICAO_LABELS: Record<CondicaoAparelho, string> = {
  novo: 'Lacrado',
  seminovo: 'Seminovo',
  vitrine: 'Vitrine',
  defeito: 'Com defeito',
}

export interface PreenchimentoAparelho {
  nome?: string | null
  modelo?: string | null
  cor?: string | null
  capacidade_gb?: number | null
  bateria_saude?: number | null
  condicao?: CondicaoAparelho | null
  custo_compra?: number | null
  preco_sugerido?: number | null
}

export function AparelhoFormModal({
  categorias,
  fornecedores,
  aparelhoInicial,
  preenchimento: preenchimentoBruto,
  onClose,
  onSubmit,
  onCriarCategoria,
  onCriarFornecedor,
  conhecidos = [],
}: Props) {
  const pre = aparelhoInicial ? null : (preenchimentoBruto ?? null)
  const [nome, setNome] = useState(aparelhoInicial?.nome ?? pre?.nome ?? '')
  const [modelo, setModelo] = useState(aparelhoInicial?.modelo ?? pre?.modelo ?? '')
  const [cor, setCor] = useState(aparelhoInicial?.cor ?? pre?.cor ?? '')
  const [capacidadeGb, setCapacidadeGb] = useState(
    aparelhoInicial?.capacidade_gb ? String(aparelhoInicial.capacidade_gb) : pre?.capacidade_gb ? String(pre.capacidade_gb) : '',
  )
  const [bateriaSaude, setBateriaSaude] = useState(
    aparelhoInicial?.bateria_saude != null ? String(aparelhoInicial.bateria_saude) : pre?.bateria_saude != null ? String(pre.bateria_saude) : '',
  )
  const [imei, setImei] = useState(aparelhoInicial?.imei ?? '')
  const [imei2, setImei2] = useState(aparelhoInicial?.imei2 ?? '')
  const [sugestao, setSugestao] = useState<ReturnType<typeof sugerirModeloPeloImei>>(null)
  const [categoriaId, setCategoriaId] = useState(aparelhoInicial?.categoria_id ?? '')
  const [fornecedorId, setFornecedorId] = useState(aparelhoInicial?.fornecedor_id ?? '')
  const [condicao, setCondicao] = useState<CondicaoAparelho>(aparelhoInicial?.condicao ?? pre?.condicao ?? 'novo')
  const [dataCompra, setDataCompra] = useState(aparelhoInicial?.data_compra ?? todayISO())
  const [custoCompra, setCustoCompra] = useState(aparelhoInicial?.custo_compra ?? pre?.custo_compra ?? 0)
  const [custosExtras, setCustosExtras] = useState<CustoExtra[]>(aparelhoInicial?.custos_extras ?? [])
  const [diasPlanejados, setDiasPlanejados] = useState(
    aparelhoInicial?.dias_planejados ? String(aparelhoInicial.dias_planejados) : '',
  )
  const [observacoes, setObservacoes] = useState(aparelhoInicial?.observacoes ?? '')
  const [precoSugerido, setPrecoSugerido] = useState(
    aparelhoInicial?.preco_sugerido != null ? String(aparelhoInicial.preco_sugerido) : pre?.preco_sugerido != null ? String(pre.preco_sugerido) : '',
  )
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const [criandoCategoria, setCriandoCategoria] = useState(categorias.length === 0)
  const [novaCategoriaNome, setNovaCategoriaNome] = useState('')
  const [criandoCategoriaSubmitting, setCriandoCategoriaSubmitting] = useState(false)

  const [criandoFornecedor, setCriandoFornecedor] = useState(false)
  const [novoFornecedorNome, setNovoFornecedorNome] = useState('')
  const [criandoFornecedorSubmitting, setCriandoFornecedorSubmitting] = useState(false)

  const custoTotal = custoTotalAparelho({ custo_compra: custoCompra, custos_extras: custosExtras })
  const mercado = usePrecosMercado()
  const doCatalogo = modeloDoCatalogo({ nome, modelo })
  const imeiPreenchido = imei.trim().length > 0
  const imeiOk = !imeiPreenchido || imeiValido(imei.trim())
  const imei2Preenchido = imei2.trim().length > 0
  const imei2Ok = !imei2Preenchido || imeiValido(imei2.trim())

  async function handleCriarCategoria() {
    if (!novaCategoriaNome.trim()) return
    setCriandoCategoriaSubmitting(true)
    setError(null)
    const { error, categoria } = await onCriarCategoria(novaCategoriaNome.trim())
    setCriandoCategoriaSubmitting(false)
    if (error) {
      setError(error)
      return
    }
    if (categoria) setCategoriaId(categoria.id)
    setNovaCategoriaNome('')
    setCriandoCategoria(false)
  }

  async function handleCriarFornecedor() {
    if (!novoFornecedorNome.trim()) return
    setCriandoFornecedorSubmitting(true)
    setError(null)
    const { error, fornecedor } = await onCriarFornecedor({ nome: novoFornecedorNome.trim() })
    setCriandoFornecedorSubmitting(false)
    if (error) {
      setError(error)
      return
    }
    if (fornecedor) setFornecedorId(fornecedor.id)
    setNovoFornecedorNome('')
    setCriandoFornecedor(false)
  }

  function adicionarCustoExtra() {
    setCustosExtras([...custosExtras, { label: '', valor: 0 }])
  }

  function atualizarCustoExtra(index: number, campo: 'label' | 'valor', valor: string) {
    setCustosExtras(
      custosExtras.map((c, i) => (i === index ? { ...c, [campo]: campo === 'valor' ? Number(valor) : valor } : c)),
    )
  }

  function removerCustoExtra(index: number) {
    setCustosExtras(custosExtras.filter((_, i) => i !== index))
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!nome.trim()) {
      setError('Dê um nome pro aparelho.')
      return
    }
    if (!modelo.trim()) {
      setError('Informe o modelo.')
      return
    }
    if (!imeiOk) {
      setError('IMEI inválido: confira os 15 dígitos.')
      return
    }
    if (!imei2Ok) {
      setError('IMEI 2 inválido: confira os 15 dígitos.')
      return
    }
    setSubmitting(true)
    setError(null)

    const input: AparelhoInput = {
      nome: nome.trim(),
      categoria_id: categoriaId || null,
      fornecedor_id: fornecedorId || null,
      identificador: null,
      modelo: modelo.trim(),
      cor: cor.trim() || null,
      capacidade_gb: capacidadeGb ? Number(capacidadeGb) : null,
      bateria_saude: bateriaSaude ? Number(bateriaSaude) : null,
      imei: imeiPreenchido ? imei.trim() : null,
      imei2: imei2Preenchido ? imei2.trim() : null,
      condicao,
      data_compra: dataCompra,
      custo_compra: custoCompra,
      custos_extras: custosExtras.filter((c) => c.label.trim() !== ''),
      dias_planejados: diasPlanejados ? Number(diasPlanejados) : null,
      observacoes: observacoes || null,
      preco_sugerido: precoSugerido ? Number(precoSugerido) : null,
    }

    const categoria = categorias.find((c) => c.id === categoriaId) ?? null
    const fornecedor = fornecedores.find((f) => f.id === fornecedorId) ?? null

    const { error } = await onSubmit(input, categoria, fornecedor)
    setSubmitting(false)
    if (error) setError(error)
    else onClose()
  }

  const repetido = imei.replace(/\D/g, '').length === 15 ? imeiRepetido(imei, conhecidos, aparelhoInicial?.id) : null
  const numeroInteiro = (v: string) => v.replace(/\D/g, '')
  const botaoMais = 'flex items-center gap-1 rounded-full px-2 py-1 text-[13px] font-medium text-suave transition-colors hover:bg-vitrine hover:text-grafite'

  return (
    <Modal title={aparelhoInicial ? 'Editar aparelho' : 'Novo aparelho'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4" data-form-aparelho>
        {/* Organizado em blocos (pedido do Pedro, 24/12/2026: o formulário estava desorganizado). */}
        <Bloco titulo="Aparelho">
          {/* Leitura por print (pedido do Pedro, 24/12/2026): só o dono vê o botão. */}
          <BotaoLerPrint
            aoLer={(l) => {
              if (l.modelo) {
                setModelo(l.modelo.nome)
                if (!nome.trim()) setNome(l.modelo.nome.toUpperCase())
                setSugestao(null)
              }
              if (l.capacidadeGb) setCapacidadeGb(String(l.capacidadeGb))
              if (l.bateria !== null) setBateriaSaude(String(l.bateria))
              if (l.imei) setImei(l.imei)
              if (l.imei2 && l.imei2 !== l.imei) setImei2(l.imei2)
            }}
          />
          <Field label="Nome no estoque">
            <input
              type="text"
              required
              autoFocus
              placeholder="Ex.: iPhone 13 128GB"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              className={inputClass}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Modelo">
              <input
                type="text"
                required
                placeholder="Ex.: iPhone 13"
                value={modelo}
                onChange={(e) => setModelo(e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="Cor">
              <input type="text" placeholder="Opcional" value={cor} onChange={(e) => setCor(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Capacidade (GB)">
              <input
                type="text"
                inputMode="numeric"
                placeholder="Ex.: 128"
                value={capacidadeGb}
                onChange={(e) => setCapacidadeGb(numeroInteiro(e.target.value).slice(0, 4))}
                className={inputClass}
              />
            </Field>
            <Field label="Bateria (%)">
              <input
                type="text"
                inputMode="numeric"
                placeholder="Ex.: 89"
                value={bateriaSaude}
                onChange={(e) => {
                  const v = numeroInteiro(e.target.value).slice(0, 3)
                  setBateriaSaude(v && Number(v) > 100 ? '100' : v)
                }}
                className={inputClass}
              />
            </Field>
          </div>
        </Bloco>

        <Bloco titulo="IMEI" dica="Leia pela câmera ou digite os 15 dígitos.">
          <div className="space-y-2">
            <label htmlFor="aparelho-imei" className="block text-[14px] font-medium text-grafite">
              IMEI
            </label>
            <input
              id="aparelho-imei"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="15 dígitos"
              value={imei}
              onChange={(e) => setImei(e.target.value)}
              className={`${inputClass} tabular-nums tracking-[0.04em] ${!imeiOk ? 'border-loss focus:border-loss focus:ring-loss/20' : ''}`}
            />
            {!imeiOk && <p className="text-[13px] text-loss">IMEI inválido: confira os 15 dígitos.</p>}
            <BotaoLerImei
              largo
              titulo="Ler o IMEI"
              aoLer={(lido) => {
                setImei(lido)
                const s = modelo.trim() ? null : sugerirModeloPeloImei(lido, conhecidos)
                setSugestao(s)
              }}
            />
          </div>
          {repetido && (
            <p className="rounded-2xl border border-alerta/30 bg-alerta/5 px-3 py-2 text-[13px] text-alerta" data-imei-repetido>
              Esse IMEI já está cadastrado: {repetido.nome ?? 'outro aparelho'}. Confira antes de salvar.
            </p>
          )}
          {sugestao && !modelo.trim() && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-vitrine px-3 py-2.5" data-sugestao-modelo>
              <p className="text-[13.5px] leading-snug text-grafite">
                Pelo começo do IMEI, parece um <span className="font-medium">{sugestao.modelo.nome}</span> (igual ao {sugestao.igualA}).
              </p>
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  setModelo(sugestao.modelo.nome)
                  if (!nome.trim()) setNome(sugestao.modelo.nome.toUpperCase())
                  setSugestao(null)
                }}
              >
                Usar
              </Button>
            </div>
          )}
          <div className="space-y-2 border-t border-linha pt-3">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="aparelho-imei2" className="text-[14px] font-medium text-grafite">
                IMEI 2 <span className="font-normal text-suave">(dual chip, opcional)</span>
              </label>
              <BotaoLerImei titulo="Ler o IMEI 2" rotulo="Câmera" aoLer={(lido) => setImei2(lido)} />
            </div>
            <input
              id="aparelho-imei2"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="15 dígitos"
              value={imei2}
              onChange={(e) => setImei2(e.target.value)}
              className={`${inputClass} tabular-nums tracking-[0.04em] ${!imei2Ok ? 'border-loss focus:border-loss focus:ring-loss/20' : ''}`}
            />
            {!imei2Ok && <p className="text-[13px] text-loss">IMEI 2 inválido: confira os 15 dígitos.</p>}
          </div>
        </Bloco>

        <Bloco titulo="Origem">
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[14px] font-medium text-grafite">Categoria</span>
              {categorias.length > 0 && (
                <button type="button" onClick={() => setCriandoCategoria((v) => !v)} className={botaoMais}>
                  {criandoCategoria ? 'Cancelar' : (<><IconPlus className="h-3.5 w-3.5" /> Nova</>)}
                </button>
              )}
            </div>
            {criandoCategoria ? (
              <div className="flex gap-2">
                <input
                  type="text"
                  autoFocus
                  placeholder="Ex.: iPhones"
                  value={novaCategoriaNome}
                  onChange={(e) => setNovaCategoriaNome(e.target.value)}
                  className={inputClass}
                />
                <Button type="button" variant="primary" size="sm" onClick={handleCriarCategoria} disabled={criandoCategoriaSubmitting}>
                  Salvar
                </Button>
              </div>
            ) : (
              <select value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)} className={inputClass} aria-label="Categoria">
                <option value="">Nenhuma</option>
                {categorias.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[14px] font-medium text-grafite">Fornecedor</span>
              {fornecedores.length > 0 && (
                <button type="button" onClick={() => setCriandoFornecedor((v) => !v)} className={botaoMais}>
                  {criandoFornecedor ? 'Cancelar' : (<><IconPlus className="h-3.5 w-3.5" /> Novo</>)}
                </button>
              )}
            </div>
            {criandoFornecedor || fornecedores.length === 0 ? (
              <div className="flex gap-2">
                <input
                  type="text"
                  autoFocus={fornecedores.length > 0}
                  placeholder="Ex.: Distribuidora ABC"
                  value={novoFornecedorNome}
                  onChange={(e) => setNovoFornecedorNome(e.target.value)}
                  className={inputClass}
                />
                <Button type="button" variant="primary" size="sm" onClick={handleCriarFornecedor} disabled={criandoFornecedorSubmitting}>
                  Salvar
                </Button>
              </div>
            ) : (
              <select value={fornecedorId} onChange={(e) => setFornecedorId(e.target.value)} className={inputClass} aria-label="Fornecedor">
                <option value="">Nenhum</option>
                {fornecedores.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.nome}
                  </option>
                ))}
              </select>
            )}
          </div>

          <Field label="Condição">
            <select value={condicao} onChange={(e) => setCondicao(e.target.value as CondicaoAparelho)} className={inputClass}>
              {Object.entries(CONDICAO_LABELS).map(([valor, label]) => (
                <option key={valor} value={valor}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
        </Bloco>

        <Bloco titulo="Compra">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Data da compra">
              <DateInput required value={dataCompra} onChange={(e) => setDataCompra(e.target.value)} />
            </Field>
            <Field label="Custo (R$)">
              <input
                type="number"
                min={0}
                step={0.01}
                inputMode="decimal"
                value={custoCompra}
                onChange={(e) => setCustoCompra(Number(e.target.value))}
                className={inputClass}
              />
            </Field>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[14px] font-medium text-grafite">Custos extras</span>
              <button type="button" onClick={adicionarCustoExtra} className={botaoMais}>
                <IconPlus className="h-3.5 w-3.5" /> Adicionar
              </button>
            </div>
            {custosExtras.length === 0 && <p className="text-[13px] text-suave">Frete, película, conserto: o que mais custou para ter esse aparelho.</p>}
            <div className="space-y-2">
              {custosExtras.map((c, i) => (
                <div key={i} className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Ex.: Frete"
                    value={c.label}
                    onChange={(e) => atualizarCustoExtra(i, 'label', e.target.value)}
                    className={inputClass}
                  />
                  <input
                    type="number"
                    min={0}
                    step={0.01}
                    inputMode="decimal"
                    placeholder="R$"
                    value={c.valor}
                    onChange={(e) => atualizarCustoExtra(i, 'valor', e.target.value)}
                    className={`${inputClass} w-24! shrink-0`}
                  />
                  <button
                    type="button"
                    onClick={() => removerCustoExtra(i)}
                    className="shrink-0 self-center rounded-full p-1.5 text-lg leading-none text-suave transition-colors hover:bg-vitrine hover:text-loss"
                    aria-label="Remover custo extra"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between rounded-2xl bg-vitrine px-3.5 py-3 text-[14px]" data-custo-total>
            <span className="text-suave">Custo total do aparelho</span>
            <strong className="tabular-nums text-grafite">{formatBRL(custoTotal)}</strong>
          </div>
        </Bloco>

        <Bloco titulo="Venda">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Preço sugerido (R$)">
              <input
                type="number"
                min={0}
                step={0.01}
                inputMode="decimal"
                placeholder="Opcional"
                value={precoSugerido}
                onChange={(e) => setPrecoSugerido(e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="Vender em até (dias)">
              <input
                type="text"
                inputMode="numeric"
                placeholder="Opcional"
                value={diasPlanejados}
                onChange={(e) => setDiasPlanejados(numeroInteiro(e.target.value).slice(0, 3))}
                className={inputClass}
              />
            </Field>
          </div>
          {mercado.carregando ? (
            <p className="rounded-2xl border border-linha bg-vitrine/50 p-3.5 text-[13px] text-suave" data-preco-carregando>Buscando o preço de mercado…</p>
          ) : (
          <PrecoInteligenteCard
              modeloSlug={doCatalogo?.slug ?? null}
              nomeModelo={doCatalogo?.nome ?? (modelo.trim() || null)}
              capacidadeGb={Number(capacidadeGb) || null}
              condicao={condicao === 'novo' ? 'lacrado' : condicao === 'defeito' ? 'defeito' : 'seminovo'}
              custoCentavos={custoTotal.toNumber() > 0 ? Math.round(custoTotal.toNumber() * 100) : null}
              precos={mercado.precos}
              lucroMinimoCentavos={mercado.lucroMinimo}
              precoAtualCentavos={precoSugerido ? Math.round(Number(precoSugerido) * 100) : null}
              aoUsar={(c) => setPrecoSugerido(String(c / 100))}
            />
          )}
          <p className="text-[12.5px] leading-snug text-suave">
            O preço sugerido já vem preenchido quando você registrar a venda. O preço que o cliente vê na loja você define na Loja, ao publicar.
          </p>
          <Field label="Observações">
            <textarea value={observacoes} onChange={(e) => setObservacoes(e.target.value)} className={inputClass} rows={2} placeholder="Opcional" />
          </Field>
        </Bloco>

        {aparelhoInicial?.status === 'vendido' && <LinhaDoTempoAparelho aparelho={aparelhoInicial} />}

        {error && <ErrorMessage message={error} />}

        <Button type="submit" variant="primary" fullWidth disabled={submitting}>
          {submitting ? 'Salvando…' : aparelhoInicial ? 'Salvar alterações' : 'Salvar aparelho'}
        </Button>
      </form>
    </Modal>
  )
}

function Bloco({ titulo, dica, children }: { titulo: string; dica?: string; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-3xl border border-linha bg-papel p-4" aria-label={titulo}>
      <div>
        <h3 className="text-[12.5px] font-semibold uppercase tracking-[0.08em] text-suave">{titulo}</h3>
        {dica && <p className="mt-0.5 text-[13px] text-suave">{dica}</p>}
      </div>
      {children}
    </section>
  )
}
