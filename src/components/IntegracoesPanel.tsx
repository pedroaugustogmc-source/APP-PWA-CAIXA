import { DepreciacaoModelosManager } from './DepreciacaoModelosManager'
import { BotaoLerImei } from './BotaoLerImei'
import { MembrosLojaManager } from './MembrosLojaManager'
import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Card, CardLabel } from './Card'
import { inputClass } from './Field'
import { useVitrine } from '../hooks/useVitrine'
import { useVendas } from '../hooks/useVendas'
import { useClientes } from '../hooks/useClientes'
import {
  camposDoComprovante,
  faltaNoComprovante,
  textoDoComprovante,
  type CampoComprovante,
  imeiValido,
  LINK_CONSULTA_IMEI,
  LINK_CONVERSA_COMPROVANTE,
  soDigitos,
} from '../lib/integracoes'
import { formatarReais, formatarReaisCurto, lerReais, tabelaParcelas } from '../loja/lib/dinheiro'

async function copiar(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto)
    return true
  } catch {
    // navegador sem permissão de área de transferência: copia do jeito antigo
    try {
      const area = document.createElement('textarea')
      area.value = texto
      area.setAttribute('readonly', '')
      area.style.position = 'fixed'
      area.style.opacity = '0'
      document.body.appendChild(area)
      area.select()
      const ok = document.execCommand('copy')
      area.remove()
      return ok
    } catch {
      return false
    }
  }
}

type Situacao = 'funcionando'

function Selo({ situacao }: { situacao: Situacao }) {
  void situacao
  return (
    <span className="shrink-0 whitespace-nowrap rounded-full bg-profit/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-profit">
      Funcionando
    </span>
  )
}

function Item({
  titulo,
  descricao,
  situacao,
  children,
  abertoInicial = false,
}: {
  titulo: string
  descricao: string
  situacao: Situacao
  children: ReactNode
  abertoInicial?: boolean
}) {
  return (
    <details className="group rounded-2xl bg-slate-50 open:bg-white open:ring-1 open:ring-slate-200" open={abertoInicial}>
      <summary className="flex min-h-11 cursor-pointer list-none items-start justify-between gap-3 px-3 py-2.5 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="block text-sm font-medium text-slate-900">{titulo}</span>
          <span className="block text-xs text-slate-500">{descricao}</span>
        </span>
        <span className="flex items-center gap-2">
          <Selo situacao={situacao} />
          <span aria-hidden="true" className="text-slate-400 transition-transform group-open:rotate-180">
            ▾
          </span>
        </span>
      </summary>
      <div className="space-y-3 border-t border-slate-200 px-3 pb-3 pt-3">{children}</div>
    </details>
  )
}

function Rotulo({ texto, children }: { texto: string; children: ReactNode }) {
  return (
    <label className="block min-w-0 text-sm">
      <span className="mb-1 block font-medium text-slate-700">{texto}</span>
      {children}
    </label>
  )
}

const botaoPrincipal =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-grafite px-5 py-2.5 text-[15px] font-medium text-creme transition-colors hover:bg-brand-hover active:bg-brand-active disabled:cursor-not-allowed disabled:opacity-50'

/* ---------- Simulador de parcelas ---------- */

export function SimuladorParcelas() {
  const { config, carregando, dono } = useVitrine(false)
  const [precoTexto, setPrecoTexto] = useState('')
  const [aparelho, setAparelho] = useState('')
  const [copiado, setCopiado] = useState<null | 'ok' | 'erro'>(null)
  const taxas = useMemo(() => {
    const lista = Array.isArray(config?.taxas_bp) ? (config.taxas_bp as unknown[]) : []
    return Array.from({ length: 12 }, (_, i) => {
      const t = lista[i]
      return typeof t === 'number' && Number.isInteger(t) && t >= 0 && t < 10000 ? t : null
    })
  }, [config])
  const temTaxa = taxas.some((t) => t !== null)
  const preco = precoTexto.trim() ? lerReais(precoTexto) : null
  const precoInvalido = precoTexto.trim() !== '' && (preco === null || preco <= 0)
  const tabela = preco && preco > 0 && temTaxa ? tabelaParcelas(preco, taxas) : []

  async function copiarTabela() {
    if (!preco || tabela.length === 0) return
    const linhas = [
      aparelho.trim() || null,
      `À vista no Pix: ${formatarReaisCurto(preco)}`,
      'No cartão:',
      ...tabela.map((p) => (p.vezes === 1 ? `1x de ${formatarReais(p.parcela)}` : `${p.vezes}x de ${formatarReais(p.parcela)}`)),
    ].filter(Boolean)
    setCopiado((await copiar(linhas.join('\n'))) ? 'ok' : 'erro')
    window.setTimeout(() => setCopiado(null), 3000)
  }

  if (carregando) return <p className="text-xs text-slate-500">Carregando as taxas…</p>

  return (
    <>
      {!temTaxa && (
        <p className="rounded-2xl bg-stale/10 px-3 py-2 text-xs text-slate-700">
          Falta preencher as taxas da maquininha.{' '}
          {dono ? (
            <Link to="/estoque/vitrine/ajustes" className="font-semibold underline underline-offset-2">
              Preencher em Loja › Mais › Configurações
            </Link>
          ) : (
            'Peça para o dono da loja preencher em Loja › Mais › Configurações.'
          )}
        </p>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Rotulo texto="Preço à vista (Pix)">
          <input
            className={inputClass}
            inputMode="decimal"
            placeholder="Ex.: 2.390"
            value={precoTexto}
            onChange={(e) => setPrecoTexto(e.target.value)}
            aria-invalid={precoInvalido || undefined}
          />
        </Rotulo>
        <Rotulo texto="Aparelho (opcional, vai no texto)">
          <input className={inputClass} placeholder="Ex.: iPhone 14 128 GB" value={aparelho} onChange={(e) => setAparelho(e.target.value)} />
        </Rotulo>
      </div>
      {precoInvalido && <p className="text-xs text-loss">Confira o valor. Use só números, por exemplo 2.390 ou 2390,50.</p>}

      {tabela.length > 0 && preco && (
        <>
          <div className="overflow-hidden rounded-2xl border border-linha">
            <table className="w-full text-sm tabular-nums">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr>
                  <th className="px-3 py-2 font-medium">Parcelas</th>
                  <th className="px-3 py-2 text-right font-medium">Cliente paga</th>
                  <th className="hidden px-3 py-2 text-right font-medium sm:table-cell">Total</th>
                  <th className="px-3 py-2 text-right font-medium">Você recebe</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="px-3 py-2 text-slate-700">Pix</td>
                  <td className="px-3 py-2 text-right font-semibold text-slate-900">{formatarReais(preco)}</td>
                  <td className="hidden px-3 py-2 text-right text-slate-500 sm:table-cell">{formatarReais(preco)}</td>
                  <td className="px-3 py-2 text-right text-profit">{formatarReais(preco)}</td>
                </tr>
                {tabela.map((p) => (
                  <tr key={p.vezes}>
                    <td className="px-3 py-2 text-slate-700">{p.vezes}x</td>
                    <td className="px-3 py-2 text-right font-semibold text-slate-900">{formatarReais(p.parcela)}</td>
                    <td className="hidden px-3 py-2 text-right text-slate-500 sm:table-cell">{formatarReais(p.total)}</td>
                    <td className="px-3 py-2 text-right text-profit">{formatarReais(p.recebido)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-slate-500">
            A taxa da maquininha já está dentro da parcela: no cartão você recebe o mesmo que no Pix. Total no cartão em 12x:{' '}
            {formatarReais(tabela[tabela.length - 1]?.total ?? preco)}.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className={botaoPrincipal} onClick={() => void copiarTabela()}>
              Copiar para mandar ao cliente
            </button>
            {copiado === 'ok' && <span className="text-xs font-medium text-profit">Copiado. É só colar no WhatsApp.</span>}
            {copiado === 'erro' && <span className="text-xs text-loss">Não deu para copiar. Selecione a tabela e copie na mão.</span>}
          </div>
        </>
      )}
    </>
  )
}

/* ---------- Restrição de IMEI ---------- */

export function ConsultaImei() {
  const [imei, setImei] = useState('')
  const [aviso, setAviso] = useState<string | null>(null)
  const digitos = soDigitos(imei)
  const valido = imeiValido(digitos)
  const mostrarErro = digitos.length >= 15 && !valido

  async function consultar() {
    const ok = await copiar(digitos)
    setAviso(ok ? 'IMEI copiado. Na consulta oficial, cole no campo, marque o "não sou robô" e toque em Consultar.' : 'Abri a consulta. Digite o IMEI lá.')
    window.open(LINK_CONSULTA_IMEI, '_blank', 'noopener,noreferrer')
  }

  return (
    <>
      <div className="flex justify-end">
        <BotaoLerImei
          aoLer={(lido) => {
            setImei(lido)
            setAviso(null)
          }}
        />
      </div>
      <Rotulo texto="IMEI (15 números)">
        <input
          className={inputClass}
          inputMode="numeric"
          autoComplete="off"
          placeholder="No iPhone: Ajustes › Geral › Sobre, ou disque *#06#"
          value={imei}
          maxLength={20}
          onChange={(e) => {
            setImei(e.target.value)
            setAviso(null)
          }}
          aria-invalid={mostrarErro || undefined}
        />
      </Rotulo>
      {mostrarErro && <p className="text-xs text-loss">Esse IMEI tem algum número errado. Confira de novo no aparelho.</p>}
      {valido && <p className="text-xs font-medium text-profit">IMEI com os números certos.</p>}
      <button type="button" className={botaoPrincipal} disabled={!valido} onClick={() => void consultar()}>
        Copiar e abrir a consulta oficial
      </button>
      {aviso && <p className="text-xs text-slate-600">{aviso}</p>}
      <p className="text-xs text-slate-500">
        A consulta oficial pede o &quot;não sou robô&quot;, por isso o último toque é seu: cole e confirme. iPhone com dois chips tem dois IMEIs, consulte os dois. Se
        aparecer &quot;impedido&quot; ou &quot;restrição de uso&quot;, não compre nem aceite na troca.
      </p>
    </>
  )
}

/* ---------- Comprovante de venda ---------- */

function dataCurta(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  return m ? `${m[3]}/${m[2]}` : iso
}

type Acrescimos = Partial<Record<CampoComprovante['chave'], string>>

const GRUPOS: { id: CampoComprovante['grupo']; titulo: string }[] = [
  { id: 'cliente', titulo: 'Cliente' },
  { id: 'aparelho', titulo: 'Aparelho' },
  { id: 'pagamento', titulo: 'Pagamento' },
]

/**
 * Uma linha do comprovante. O título é fixo (não é campo de texto).
 * O que veio do registro aparece travado: dá para completar ao lado, nunca apagar.
 */
function LinhaComprovante({ campo, valor, onChange }: { campo: CampoComprovante; valor: string; onChange: (v: string) => void }) {
  const id = `comprovante-${campo.chave}`
  return (
    <div className="grid grid-cols-1 gap-1 py-2.5 sm:grid-cols-[11rem_1fr] sm:items-center sm:gap-3">
      <label htmlFor={campo.modo === 'fixo' ? undefined : id} className="text-[13px] font-medium text-slate-600 select-none">
        {campo.titulo}
      </label>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {campo.original && (
          <span
            className="inline-flex min-h-10 max-w-full items-center rounded-xl bg-vitrine px-3 text-sm text-grafite break-all"
            title="Veio do registro da venda. Não dá para apagar aqui."
            data-campo-fixo={campo.chave}
          >
            {campo.original}
          </span>
        )}
        {campo.modo !== 'fixo' && (
          <input
            id={id}
            className={`${inputClass} min-w-0 flex-1 basis-40`}
            value={valor}
            placeholder={campo.modo === 'acrescentar' ? 'Completar (opcional)' : (campo.dica ?? 'Preencher')}
            autoComplete="off"
            inputMode={campo.chave === 'cpf' || campo.chave === 'imei1' || campo.chave === 'imei2' ? 'numeric' : campo.chave === 'telefone' ? 'tel' : undefined}
            onChange={(e) => onChange(e.target.value)}
          />
        )}
      </div>
    </div>
  )
}

/** Também usado na página Loja › Nota fiscal (pedido do Pedro, 24/12/2026). */
export function ComprovanteVenda() {
  const { vendas, loading } = useVendas()
  const { clientes } = useClientes()
  const [vendaId, setVendaId] = useState('')
  const [acrescimos, setAcrescimos] = useState<Acrescimos>({})
  const [aviso, setAviso] = useState<string | null>(null)
  const comAparelho = useMemo(() => vendas.filter((v) => v.status === 'concluida' && v.itens.some((i) => i.aparelho)).slice(0, 60), [vendas])
  const venda = comAparelho.find((v) => v.id === vendaId) ?? null
  const cliente = venda?.cliente_id ? clientes.find((c) => c.id === venda.cliente_id) ?? null : null
  const comprovante = useMemo(() => (venda ? camposDoComprovante(venda, cliente) : null), [venda, cliente])
  const texto = comprovante ? textoDoComprovante(comprovante, acrescimos) : ''
  const falta = comprovante ? faltaNoComprovante(comprovante, acrescimos) : []

  async function mandar() {
    const ok = await copiar(texto)
    setAviso(ok ? 'Copiado. Na conversa do comprovante, cole e envie. O PDF assinado volta lá.' : 'Não deu para copiar. Tente de novo.')
    window.open(LINK_CONVERSA_COMPROVANTE, '_blank', 'noopener,noreferrer')
  }

  if (loading) return <p className="text-xs text-slate-500">Carregando as vendas…</p>
  if (comAparelho.length === 0) return <p className="text-sm text-slate-600">Ainda não tem venda de aparelho registrada no app.</p>

  return (
    <>
      <Rotulo texto="Venda">
        <select
          className={inputClass}
          value={vendaId}
          onChange={(e) => {
            setVendaId(e.target.value)
            setAcrescimos({})
            setAviso(null)
          }}
        >
          <option value="">Escolha a venda</option>
          {comAparelho.map((v) => {
            const a = v.itens.find((i) => i.aparelho)?.aparelho
            return (
              <option key={v.id} value={v.id}>
                {dataCurta(v.data_venda)} · {a?.nome ?? a?.modelo ?? 'Aparelho'} · {v.cliente_nome || 'cliente não informado'}
              </option>
            )
          })}
        </select>
      </Rotulo>
      {comprovante && (
        <>
          {falta.length > 0 ? (
            <p className="rounded-2xl bg-stale/10 px-3 py-2 text-xs text-slate-700">Complete antes de mandar: {falta.join(', ')}.</p>
          ) : (
            <p className="rounded-2xl bg-profit/10 px-3 py-2 text-xs font-medium text-profit">Tudo preenchido. Pode mandar.</p>
          )}
          <div className="space-y-3" data-comprovante-campos>
            {GRUPOS.map((g) => {
              const doGrupo = comprovante.campos.filter((c) => c.grupo === g.id && !c.oculto)
              if (doGrupo.length === 0) return null
              return (
                <div key={g.id} className="rounded-2xl border border-linha bg-papel px-3">
                  <p className="pt-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500">{g.titulo}</p>
                  <div className="divide-y divide-linha">
                    {doGrupo.map((c) => (
                      <LinhaComprovante
                        key={c.chave}
                        campo={c}
                        valor={acrescimos[c.chave] ?? ''}
                        onChange={(v) => {
                          setAcrescimos((atual) => ({ ...atual, [c.chave]: v }))
                          setAviso(null)
                        }}
                      />
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
          <p className="text-xs text-slate-500">
            Os títulos e o que veio do registro da venda ficam travados. Você só preenche o que está em branco ou completa ao lado.
          </p>
          <button type="button" className={botaoPrincipal} onClick={() => void mandar()}>
            Copiar e abrir a conversa do comprovante
          </button>
          {aviso && <p className="text-xs text-slate-600">{aviso}</p>}
        </>
      )}
      <p className="text-xs text-slate-500">
        O documento sai em PDF assinado, com a marca da loja, pela conversa &quot;NOTA FISCAL&quot; do projeto. O CPF do cliente é opcional. Enquanto a loja não tem
        CNPJ, ele é um comprovante de venda, sem valor fiscal: nota fiscal oficial só depois de abrir o MEI. Consulte o IMEI na Anatel no dia da venda.
      </p>
    </>
  )
}

/* ---------- Painel ---------- */

export function IntegracoesPanel() {
  return (
    <Card as="section">
      <CardLabel>Integrações extras</CardLabel>
      <p className="mb-3 text-xs text-slate-500">Ferramentas para o dia a dia da loja. Toque em cada uma para abrir.</p>
      <div className="space-y-2">
        <Item
          titulo="Simulador de parcelas"
          descricao="Calcula as parcelas de 1x a 12x com a taxa da maquininha já embutida."
          situacao="funcionando"
          abertoInicial
        >
          <SimuladorParcelas />
        </Item>
        <Item titulo="Restrição de IMEI" descricao="Consulta oficial da Anatel antes de comprar ou aceitar um aparelho na troca." situacao="funcionando">
          <ConsultaImei />
        </Item>
        <Item
          titulo="Nota fiscal · comprovante de venda"
          descricao="Puxa os dados da venda (CPF opcional) e manda para a conversa que gera o comprovante em PDF assinado."
          situacao="funcionando"
        >
          <ComprovanteVenda />
        </Item>
        <Item
          titulo="Depreciação de modelos"
          descricao="Quanto cada modelo usado perde de valor por mês. Usada para sugerir o valor do aparelho na troca."
          situacao="funcionando"
        >
          <DepreciacaoModelosManager embutido />
        </Item>
        <Item titulo="Membros da loja" descricao="Convide vendedores: eles cadastram aparelhos e registram vendas, sem ver o financeiro." situacao="funcionando">
          <MembrosLojaManager embutido />
        </Item>
      </div>
    </Card>
  )
}
