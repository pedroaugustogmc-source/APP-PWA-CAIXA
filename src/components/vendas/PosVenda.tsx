import { useState } from 'react'
import { CHECKLIST_ENTREGA, descontoDaVenda } from '../../lib/vendaExtras'
import { enviarFotoEntrega, mudarAutorizacaoFoto, type FotoEntrega, type VendaExtra } from '../../lib/vendaExtrasApi'
import { lerLojaAtual } from '../../lib/vitrineApi'
import { formatBRL } from '../../lib/format'

// No cartão de cada venda (lote "vendas", 25/12/2026, noite): checklist de entrega, desconto dado,
// venda casada e foto da entrega com a autorização do cliente. Tudo só no painel.

const dataHora = (iso: string) => {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Fortaleza', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(d)
}

export function ResumoEntrega({ extra, temAparelho }: { extra?: VendaExtra; temAparelho: boolean }) {
  // Venda de antes do checklist existir: não polui o cartão.
  if (!extra) return null
  const desconto = descontoDaVenda(
    extra.itens.map((i) => ({ nome: i.nome, quantidade: i.quantidade, precoTabela: i.preco_tabela, precoVendido: i.preco_vendido, custo: i.custo })),
  )
  const c = extra.checklist ?? {}
  const marcados = CHECKLIST_ENTREGA.filter((i) => c[i.id] === true).length
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
      {temAparelho &&
        (c.venda_antiga ? (
          <span className="rounded-full bg-vitrine px-2.5 py-0.5 text-grafite" data-checklist-venda="antiga">
            Venda antiga (já entregue)
          </span>
        ) : (
          <span
            className={`rounded-full px-2.5 py-0.5 ${marcados === CHECKLIST_ENTREGA.length ? 'bg-profit/10 text-profit' : 'bg-loss/10 text-loss'}`}
            title={CHECKLIST_ENTREGA.map((i) => `${c[i.id] ? '✓' : '✗'} ${i.titulo}`).join('\n')}
            data-checklist-venda={marcados === CHECKLIST_ENTREGA.length ? 'completo' : 'incompleto'}
          >
            Entrega conferida {marcados}/{CHECKLIST_ENTREGA.length}
          </span>
        ))}
      {desconto.total > 0 && (
        <span className="rounded-full bg-alerta/10 px-2.5 py-0.5 font-medium text-alerta" data-desconto-venda={desconto.total}>
          Desconto {formatBRL(desconto.total)} (saiu do lucro)
        </span>
      )}
      {extra.venda_casada && (
        <span className="rounded-full bg-vitrine px-2.5 py-0.5 text-grafite" data-venda-casada-feita>
          Capa e carregador junto
        </span>
      )}
    </div>
  )
}

export function FotoDaEntrega({ vendaId, fotos, urls, dono, aoMudar }: { vendaId: string; fotos: FotoEntrega[]; urls: Record<string, string>; dono: boolean; aoMudar: () => void }) {
  const [autorizou, setAutorizou] = useState(false)
  const [aberto, setAberto] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function enviar(arquivo: File | undefined) {
    if (!arquivo) return
    setErro(null)
    setEnviando(true)
    const { lojaId } = await lerLojaAtual()
    if (!lojaId) {
      setEnviando(false)
      return setErro('Não achei a loja. Entre de novo e tente.')
    }
    const r = await enviarFotoEntrega(lojaId, vendaId, arquivo, autorizou)
    setEnviando(false)
    if (r.error) return setErro(r.error)
    setAberto(false)
    setAutorizou(false)
    aoMudar()
  }

  async function trocarAutorizacao(f: FotoEntrega) {
    setErro(null)
    const r = await mudarAutorizacaoFoto(f.id, !f.autorizou_postar)
    if (r.error) return setErro(r.error)
    aoMudar()
  }

  return (
    <div className="space-y-2" data-foto-entrega={fotos.length}>
      {fotos.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {fotos.map((f) => (
            <li key={f.id} className="w-28">
              <a href={urls[f.caminho]} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-xl border border-linha bg-vitrine">
                {urls[f.caminho] ? <img src={urls[f.caminho]} alt={`Foto da entrega, ${dataHora(f.tirada_em)}`} className="aspect-square w-full object-cover" loading="lazy" /> : <div className="aspect-square" />}
              </a>
              <p className="mt-0.5 text-[11px] text-suave">{dataHora(f.tirada_em)}</p>
              {dono ? (
                <button type="button" onClick={() => void trocarAutorizacao(f)} className={`text-[11.5px] font-medium underline underline-offset-2 ${f.autorizou_postar ? 'text-profit' : 'text-suave'}`} data-autorizacao={f.autorizou_postar ? 'sim' : 'nao'}>
                  {f.autorizou_postar ? 'Pode postar' : 'Não postar'}
                </button>
              ) : (
                <p className={`text-[11.5px] font-medium ${f.autorizou_postar ? 'text-profit' : 'text-suave'}`} data-autorizacao={f.autorizou_postar ? 'sim' : 'nao'}>
                  {f.autorizou_postar ? 'Pode postar' : 'Não postar'}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
      {aberto ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-2xl bg-creme px-3 py-2" data-foto-entrega-painel>
          <label className="inline-flex min-h-9 items-center gap-2 text-[13px] text-grafite">
            <input type="checkbox" checked={autorizou} onChange={(e) => setAutorizou(e.target.checked)} className="h-4.5 w-4.5 accent-grafite" data-autorizou-postar />
            Cliente autorizou postar
          </label>
          <label className={`inline-flex min-h-9 cursor-pointer items-center rounded-full bg-grafite px-3.5 text-[13.5px] font-medium text-creme ${enviando ? 'opacity-60' : ''}`}>
            <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={enviando} onChange={(e) => void enviar(e.target.files?.[0])} data-enviar-foto-entrega />
            {enviando ? 'Enviando…' : 'Tirar ou escolher a foto'}
          </label>
          <button type="button" onClick={() => setAberto(false)} className="text-[13px] font-medium text-suave underline underline-offset-2">
            Voltar
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => setAberto(true)} className="inline-flex min-h-9 items-center rounded-full border border-linha px-3.5 text-[13.5px] font-medium text-grafite hover:border-linha-forte" data-abrir-foto-entrega>
          {fotos.length ? '+ Mais uma foto da entrega' : '+ Foto da entrega'}
        </button>
      )}
      {erro && <p className="text-[12.5px] text-loss">{erro}</p>}
    </div>
  )
}

export function FormDevolucao({ total, aoConfirmar, aoFechar }: { total: number; aoConfirmar: (e: { motivo: string; valor: number; destino: 'estoque' | 'separado' }) => Promise<{ error: string | null }>; aoFechar: () => void }) {
  const [motivo, setMotivo] = useState('')
  const [valor, setValor] = useState(total.toFixed(2).replace('.', ','))
  const [destino, setDestino] = useState<'estoque' | 'separado'>('estoque')
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)

  async function confirmar() {
    const v = Number(valor.replace(/\./g, '').replace(',', '.'))
    if (motivo.trim().length < 3) return setErro('Escreva o motivo da devolução.')
    if (!Number.isFinite(v) || v < 0 || v > total + 0.001) return setErro(`O valor devolvido vai de R$ 0 até ${formatBRL(total)}.`)
    setErro(null)
    setSalvando(true)
    const r = await aoConfirmar({ motivo: motivo.trim(), valor: v, destino })
    setSalvando(false)
    if (r.error) setErro(r.error)
  }

  return (
    <div className="w-full space-y-3 rounded-2xl border border-linha bg-creme p-3.5" role="group" aria-label="Registrar devolução" data-form-devolucao>
      <div>
        <p className="text-[14px] font-semibold text-grafite">Registrar devolução</p>
        <p className="text-[12.5px] leading-snug text-suave">A venda fica no histórico, marcada como devolvida, e sai das contas. Nada é apagado.</p>
      </div>
      <label className="block text-[13px] text-suave">
        Motivo
        <textarea value={motivo} onChange={(e) => setMotivo(e.target.value.slice(0, 300))} rows={2} className="mt-1 block w-full rounded-xl border border-linha-forte bg-papel px-3 py-2 text-[15px] text-grafite" data-devolucao-motivo />
      </label>
      <label className="block text-[13px] text-suave">
        Quanto voltou para o cliente (R$)
        <input inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} className="mt-1 block w-40 rounded-xl border border-linha-forte bg-papel px-3 py-2 text-[15px] tabular-nums text-grafite" data-devolucao-valor />
      </label>
      <fieldset className="space-y-1.5">
        <legend className="text-[13px] text-suave">O aparelho</legend>
        <label className="flex min-h-10 items-center gap-2.5 text-[14px] text-grafite">
          <input type="radio" name="destino" checked={destino === 'estoque'} onChange={() => setDestino('estoque')} className="h-4.5 w-4.5 accent-grafite" data-devolucao-destino="estoque" />
          Volta para o estoque para vender de novo
        </label>
        <label className="flex min-h-10 items-center gap-2.5 text-[14px] text-grafite">
          <input type="radio" name="destino" checked={destino === 'separado'} onChange={() => setDestino('separado')} className="h-4.5 w-4.5 accent-grafite" data-devolucao-destino="separado" />
          Fica separado (voltou com problema)
        </label>
      </fieldset>
      <p className="text-[12px] leading-snug text-suave">O aparelho que veio na troca, se teve, continua no estoque: combine com o cliente.</p>
      {erro && <p className="text-[13px] font-medium text-loss">{erro}</p>}
      <div className="flex gap-2">
        <button type="button" disabled={salvando} onClick={() => void confirmar()} className="min-h-10 flex-1 rounded-full bg-grafite px-4 text-[14px] font-medium text-creme disabled:opacity-50" data-devolucao-confirmar>
          {salvando ? 'Registrando…' : 'Registrar devolução'}
        </button>
        <button type="button" onClick={aoFechar} className="min-h-10 rounded-full border border-linha px-4 text-[14px] font-medium text-grafite">
          Voltar
        </button>
      </div>
    </div>
  )
}
