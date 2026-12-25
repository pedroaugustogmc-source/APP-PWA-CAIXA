import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { lerLojaAtual } from '../lib/vitrineApi'
import { lerReais } from '../lib/vitrine'
import { inputClass } from '../components/Field'
import { conferirComprovante, lerComprovante, resumoConferencia, type ItemConferenciaPix, type LeituraComprovante } from '../lib/comprovantePix'

// Conferir comprovante Pix contra golpe (pedido do Pedro, 24/12/2026). Só dentro do painel.
// A leitura roda no próprio aparelho; o print não sai do celular. Fica guardado só o código da
// transação (para pegar comprovante repetido), o valor, a data, quem pagou e o resultado.

const db = supabase as unknown as SupabaseClient
const CHAVE_RECEBEDOR = 'phoneitz.pix.recebedor'
const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const dataBr = (iso: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '')

function hojeBrasil(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Araguaina' }).format(new Date())
}

function lerGuardado(): string {
  try {
    return localStorage.getItem(CHAVE_RECEBEDOR) ?? ''
  } catch {
    return ''
  }
}

export default function ConferirPixPage() {
  const estado = (useLocation().state ?? null) as { valor?: number; cliente?: string } | null
  const [valorTexto, setValorTexto] = useState(estado?.valor ? String(estado.valor).replace('.', ',') : '')
  const [recebedor, setRecebedor] = useState(lerGuardado())
  const [cliente, setCliente] = useState(estado?.cliente ?? '')
  const [lendo, setLendo] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [leitura, setLeitura] = useState<LeituraComprovante | null>(null)
  const [itens, setItens] = useState<ItemConferenciaPix[] | null>(null)
  const entrada = useRef<HTMLInputElement>(null)

  // Sem nome guardado: começa com o nome do vendedor cadastrado na loja (Loja › Ajustes).
  useEffect(() => {
    if (recebedor) return
    let vivo = true
    void (async () => {
      const atual = await lerLojaAtual()
      if (!atual.lojaId) return
      const { data } = await supabase.from('vitrine_lojas_privado').select('vendedor_nome').eq('loja_id', atual.lojaId).maybeSingle()
      if (vivo && data?.vendedor_nome) setRecebedor((r) => r || data.vendedor_nome!)
    })()
    return () => {
      vivo = false
    }
  }, [recebedor])

  async function conferir(arquivo: File) {
    setErro(null)
    setItens(null)
    setLeitura(null)
    setLendo(true)
    try {
      try {
        if (recebedor.trim()) localStorage.setItem(CHAVE_RECEBEDOR, recebedor.trim())
      } catch {
        /* sem armazenamento: segue sem guardar */
      }
      const [{ prepararPrintParaLeitura }, { lerTextoLivre }] = await Promise.all([import('../lib/fotosVitrine'), import('../lib/leitorTexto')])
      const texto = await lerTextoLivre(await prepararPrintParaLeitura(arquivo))
      const l = lerComprovante(texto)
      if (l.valor === null && !l.e2e && !l.data) {
        setErro('Não consegui ler esse comprovante. Mande o print inteiro, sem cortar, com o valor, a data e o código da transação.')
        return
      }
      // O mesmo código já conferido: há mais de 30 minutos é golpe do repetido; há pouco é você conferindo de novo.
      let jaUsadoEm: string | null = null
      let haPouco = false
      if (l.e2e) {
        const { data } = await db.from('pix_conferidos').select('criado_em').eq('e2e', l.e2e).order('criado_em', { ascending: true }).limit(1)
        const primeiro = (data as { criado_em: string }[] | null)?.[0]
        if (primeiro) {
          const minutos = (Date.now() - new Date(primeiro.criado_em).getTime()) / 60_000
          if (minutos > 30) jaUsadoEm = dataBr(primeiro.criado_em.slice(0, 10))
          else haPouco = true
        }
      }
      const valor = valorTexto.trim() ? (lerReais(valorTexto) ?? 0) / 100 : null
      const r = conferirComprovante(l, { valor: valor && valor > 0 ? valor : null, hoje: hojeBrasil(), recebedor: recebedor.trim() || null, cliente: cliente.trim() || null, e2eJaUsadoEm: jaUsadoEm, e2eConferidoHaPouco: haPouco })
      setLeitura(l)
      setItens(r)
      if (l.e2e) {
        await db.from('pix_conferidos').insert({
          e2e: l.e2e,
          valor: l.valor,
          data_pix: l.data,
          pagador: l.pagador ? l.pagador.slice(0, 120) : null,
          resultado: resumoConferencia(r).gravidade,
        })
      }
    } catch (e) {
      setErro(e instanceof Error && e.message ? e.message : 'Não deu para ler o comprovante. Tente de novo.')
    } finally {
      setLendo(false)
      if (entrada.current) entrada.current.value = ''
    }
  }

  const resumo = itens ? resumoConferencia(itens) : null
  const cor = (g: string) => (g === 'grave' ? 'text-loss' : g === 'atencao' ? 'text-alerta' : 'text-ok')

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div className="space-y-1">
        <Link to="/vendas" className="text-[14px] font-medium text-suave hover:text-grafite">
          ← Vendas
        </Link>
        <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-grafite">Conferir comprovante Pix</h2>
        <p className="text-[14px] leading-snug text-suave">
          Mande o print do comprovante que o cliente enviou. O app lê valor, data, quem pagou, quem recebeu e o código da transação, e avisa o que não bate. A leitura é feita no seu celular.
        </p>
      </div>

      <section aria-label="O que esperar" className="space-y-3 rounded-3xl border border-linha bg-papel p-4 sm:p-5">
        <label className="block space-y-1">
          <span className="text-[14px] font-medium text-grafite">Valor da venda (R$)</span>
          <input className={inputClass} inputMode="decimal" placeholder="Ex.: 2.390" value={valorTexto} onChange={(e) => setValorTexto(e.target.value)} />
        </label>
        <label className="block space-y-1">
          <span className="text-[14px] font-medium text-grafite">Seu nome no Pix (quem recebe)</span>
          <input className={inputClass} placeholder="Como aparece no comprovante" value={recebedor} onChange={(e) => setRecebedor(e.target.value)} maxLength={120} />
        </label>
        <label className="block space-y-1">
          <span className="text-[14px] font-medium text-grafite">Nome do cliente (opcional)</span>
          <input className={inputClass} value={cliente} onChange={(e) => setCliente(e.target.value)} maxLength={120} />
        </label>
        <input
          ref={entrada}
          type="file"
          accept="image/*"
          className="sr-only"
          aria-label="Escolher o print do comprovante"
          data-entrada-comprovante
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void conferir(f)
          }}
        />
        <button
          type="button"
          disabled={lendo}
          onClick={() => entrada.current?.click()}
          className="flex min-h-11 w-full items-center justify-center rounded-full bg-grafite px-4 text-[14.5px] font-medium text-creme hover:bg-brand-hover disabled:opacity-60"
        >
          {lendo ? 'Lendo o comprovante…' : 'Escolher o print do comprovante'}
        </button>
      </section>

      {erro && (
        <p role="alert" className="rounded-2xl border border-alerta/30 bg-alerta/5 px-3 py-2 text-[13.5px] text-alerta" data-erro-comprovante>
          {erro}
        </p>
      )}

      {resumo && itens && leitura && (
        <section aria-label="Resultado" className="space-y-3 rounded-3xl border border-linha bg-papel p-4 sm:p-5" data-resultado-pix={resumo.gravidade}>
          <p className={`text-[17px] font-semibold ${cor(resumo.gravidade)}`}>{resumo.titulo}</p>
          <ul className="space-y-1.5">
            {itens.map((i) => (
              <li key={i.chave + i.texto} className="flex items-start gap-2 text-[14px] leading-snug" data-item-pix={i.chave} data-gravidade={i.gravidade}>
                <span aria-hidden className={`mt-0.5 shrink-0 font-semibold ${cor(i.gravidade)}`}>
                  {i.gravidade === 'ok' ? '✓' : i.gravidade === 'atencao' ? '!' : '✕'}
                </span>
                <span className="text-grafite">{i.texto}</span>
              </li>
            ))}
          </ul>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-t border-linha pt-3 text-[13px]" data-lido-pix>
            <dt className="text-suave">Valor</dt>
            <dd className="text-right text-grafite">{leitura.valor !== null ? brl(leitura.valor) : 'não lido'}</dd>
            <dt className="text-suave">Data</dt>
            <dd className="text-right text-grafite">{leitura.data ? `${dataBr(leitura.data)}${leitura.hora ? ` às ${leitura.hora}` : ''}` : 'não lida'}</dd>
            <dt className="text-suave">Quem pagou</dt>
            <dd className="break-words text-right text-grafite">{leitura.pagador ?? 'não lido'}</dd>
            <dt className="text-suave">Quem recebeu</dt>
            <dd className="break-words text-right text-grafite">{leitura.recebedor ?? 'não lido'}</dd>
            <dt className="text-suave">Código</dt>
            <dd className="text-right text-grafite">{leitura.e2e ? `…${leitura.e2e.slice(-10)}` : 'não lido'}</dd>
          </dl>
          <p className="rounded-2xl bg-vitrine px-3 py-2 text-[13px] leading-snug text-grafite">
            Mesmo com tudo certo, só entregue o aparelho depois de ver o valor no extrato do app do banco. Comprovante pode ser montado.
          </p>
        </section>
      )}
    </div>
  )
}
