import { DepreciacaoModelosManager } from './DepreciacaoModelosManager'
import { BotaoLerImei } from './BotaoLerImei'
import { MembrosLojaManager } from './MembrosLojaManager'
import { NotaFiscal } from './NotaFiscal'
import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Card, CardLabel } from './Card'
import { inputClass } from './Field'
import { useVitrine } from '../hooks/useVitrine'
import { imeiValido, LINK_CONSULTA_IMEI, soDigitos } from '../lib/integracoes'
import { formatarReais, lerReais, tabelaParcelas } from '../loja/lib/dinheiro'
import { copiarTexto } from '../lib/copiar'
import { imagemTabelaCliente, linhasParaCliente, nomeArquivoTabela, textoParaCliente } from '../lib/tabelaCliente'

const copiar = copiarTexto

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
  const [copiado, setCopiado] = useState<null | { tipo: 'ok' | 'erro'; texto: string }>(null)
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

  const titulo = aparelho.trim() || null
  const rodape = (config?.nome_publico as string | undefined)?.trim() || 'PhoneItz'
  const linhasCliente = preco && tabela.length ? linhasParaCliente(preco, tabela) : []

  function avisar(tipo: 'ok' | 'erro', texto: string) {
    setCopiado({ tipo, texto })
    window.setTimeout(() => setCopiado(null), 4000)
  }

  function baixar(imagem: Blob) {
    const url = URL.createObjectURL(imagem)
    const a = document.createElement('a')
    a.href = url
    a.download = nomeArquivoTabela(titulo)
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 5000)
  }

  // Imagem no mesmo modelo da tabela, só com o que o cliente paga. A imagem vai pronta para colar no WhatsApp.
  async function copiarTabela() {
    if (!linhasCliente.length) return
    const gerar = imagemTabelaCliente(titulo, linhasCliente, rodape)
    const podeCopiarImagem = typeof ClipboardItem !== 'undefined' && !!navigator.clipboard?.write
    if (podeCopiarImagem) {
      try {
        // O Safari do iPhone só aceita a imagem se ela for entregue ainda dentro do toque (por isso a promessa).
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': gerar })])
        return avisar('ok', 'Tabela copiada. No WhatsApp, cole na conversa do cliente e envie.')
      } catch {
        /* segue para compartilhar ou baixar */
      }
    }
    try {
      const imagem = await gerar
      const arquivo = new File([imagem], nomeArquivoTabela(titulo), { type: 'image/png' })
      if (navigator.canShare?.({ files: [arquivo] })) {
        await navigator.share({ files: [arquivo] })
        return avisar('ok', 'Escolha o WhatsApp e a conversa do cliente.')
      }
      baixar(imagem)
      avisar('ok', 'Este navegador não copia imagem: a tabela foi baixada. Mande a imagem no WhatsApp.')
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return
      avisar('erro', 'Não deu para copiar a tabela. Use "Copiar como texto".')
    }
  }

  async function copiarTexto() {
    if (!linhasCliente.length) return
    const ok = await copiar(textoParaCliente(titulo, linhasCliente))
    avisar(ok ? 'ok' : 'erro', ok ? 'Texto copiado. É só colar no WhatsApp.' : 'Não deu para copiar. Selecione a tabela e copie na mão.')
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
          <div className="overflow-hidden rounded-2xl border border-linha" data-tabela-parcelas>
            <table className="w-full text-sm tabular-nums">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr>
                  <th className="px-2 py-2 font-medium sm:px-3">Parcelas</th>
                  <th className="px-2 py-2 text-right font-medium sm:px-3">
                    <span className="sm:hidden">Cliente paga</span>
                    <span className="hidden sm:inline">Parcela</span>
                  </th>
                  <th className="hidden px-2 py-2 text-right font-medium sm:table-cell sm:px-3">Cliente paga no total</th>
                  <th className="px-2 py-2 text-right font-medium sm:px-3">Você recebe</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {linhasCliente.map((l, i) => (
                  <tr key={l.rotulo} data-linha-parcela={l.rotulo}>
                    <td className="px-2 py-2 text-slate-700 sm:px-3">{l.rotulo}</td>
                    <td className="whitespace-nowrap px-2 py-2 text-right font-semibold text-slate-900 sm:px-3">
                      {formatarReais(l.parcela)}
                      {/* No celular o total vai embaixo da parcela; no computador tem coluna própria. */}
                      <span className="block text-[12px] font-normal text-slate-500 sm:hidden">total {formatarReais(l.total)}</span>
                    </td>
                    <td className="hidden whitespace-nowrap px-2 py-2 text-right text-slate-700 sm:table-cell sm:px-3">{formatarReais(l.total)}</td>
                    <td className="whitespace-nowrap px-2 py-2 text-right text-profit sm:px-3">{formatarReais(i === 0 ? preco : (tabela[i - 1]?.recebido ?? preco))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs leading-relaxed text-slate-500">
            A taxa da maquininha vai para o cliente: no cartão você recebe o mesmo que no Pix (os centavos a mais vêm da parcela arredondada para
            cima). Para o cliente vai só a parcela e o total que ele paga; a coluna "Você recebe" fica só aqui.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className={botaoPrincipal} onClick={() => void copiarTabela()} data-copiar-tabela>
              Copiar tabela para o cliente
            </button>
            <button
              type="button"
              onClick={() => void copiarTexto()}
              data-copiar-texto
              className="min-h-11 rounded-full border border-linha-forte px-4 text-[14px] font-medium text-grafite hover:bg-creme"
            >
              Copiar como texto
            </button>
          </div>
          {copiado && (
            <p className={`text-xs ${copiado.tipo === 'ok' ? 'font-medium text-profit' : 'text-loss'}`} role="status" data-aviso-copia>
              {copiado.texto}
            </p>
          )}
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
          descricao="Puxa os dados da venda (CPF opcional) e gera o comprovante em PDF aqui mesmo, com histórico."
          situacao="funcionando"
        >
          <NotaFiscal />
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
