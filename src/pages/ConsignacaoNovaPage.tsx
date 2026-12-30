import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '../components/Button'
import { ErrorMessage } from '../components/ErrorMessage'
import { Field, inputClass } from '../components/Field'
import { LoadingSpinner } from '../components/LoadingSpinner'
import { BotaoLerImei } from '../components/BotaoLerImei'
import { MODELOS_APPLE } from '../loja/lib/catalogo-apple'
import { imeiValido } from '../lib/luhn'
import { centavosParaCampo, lerReais } from '../lib/vitrine'
import {
  ITENS_PROCEDENCIA,
  ORIGENS,
  comissaoConsignado,
  cpfValido,
  limites,
  ofertaDupla,
  procedenciaCompleta,
  repasseConsignado,
  sobraConsignado,
  type Procedencia,
} from '../lib/consignacao'
import { useConsignacoes } from '../hooks/useConsignacoes'
import { usePrecosMercado } from '../hooks/usePrecosMercado'
import { enviarFotoConsignacao, LADOS_ENTRADA, type LadoEntrada } from '../lib/consignacaoFotos'
import { precoContraMercado } from '../lib/saudeEstoque'
import { lerLojaAtual } from '../lib/vitrineApi'

const real = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 })
const gb = (g: number) => (g >= 1024 ? `${g / 1024} TB` : `${g} GB`)
const so = (s: string, n: number) => s.replace(/\D/g, '').slice(0, n)

function Secao({ titulo, dica, children }: { titulo: string; dica?: string; children: ReactNode }) {
  return (
    <section aria-label={titulo} className="space-y-3 rounded-3xl border border-linha bg-papel p-4 sm:p-5">
      <div>
        <h3 className="text-[15px] font-semibold text-grafite">{titulo}</h3>
        {dica && <p className="mt-0.5 text-[13px] leading-snug text-suave">{dica}</p>}
      </div>
      {children}
    </section>
  )
}

const PROC_VAZIA: Procedencia = { imei_anatel: false, sem_icloud: false, documento_conferido: false, face_id: false, pecas_ok: false, origem: '' }

/** Nova consignação (só o dono). Pedido do Pedro, 24/12/2026: "TEM QUE SER BEM FEITO". */
export function ConsignacaoNovaPage() {
  const navigate = useNavigate()
  const { lista, regras, dono, carregando, criar } = useConsignacoes()
  const mercado = usePrecosMercado()

  const [donoNome, setDonoNome] = useState('')
  const [cpf, setCpf] = useState('')
  const [telefone, setTelefone] = useState('')
  const [endereco, setEndereco] = useState('')
  const [slug, setSlug] = useState('')
  const [capacidade, setCapacidade] = useState<number | ''>('')
  const [cor, setCor] = useState('')
  const [bateria, setBateria] = useState('')
  const [imei, setImei] = useState('')
  const [imei2, setImei2] = useState('')
  const [estado, setEstado] = useState('')
  const [acompanha, setAcompanha] = useState('')
  const [proc, setProc] = useState<Procedencia>(PROC_VAZIA)
  const [anuncio, setAnuncio] = useState('')
  const [minimo, setMinimo] = useState('')
  const [pctTexto, setPctTexto] = useState<string | null>(null)
  const [minimaTexto, setMinimaTexto] = useState<string | null>(null)
  const [prazoTexto, setPrazoTexto] = useState<string | null>(null)
  const [exclusividade, setExclusividade] = useState(true)
  const [observacoes, setObservacoes] = useState('')
  const [tentou, setTentou] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [copiado, setCopiado] = useState(false)
  // Fotos de entrada obrigatórias, com data (aprovado pelo Pedro, 25/12/2026, noite).
  const [fotos, setFotos] = useState<Partial<Record<LadoEntrada, File>>>({})
  const [enviandoFotos, setEnviandoFotos] = useState<string | null>(null)
  const previas = useMemo(() => Object.fromEntries(Object.entries(fotos).map(([k, f]) => [k, f ? URL.createObjectURL(f) : ''])) as Partial<Record<LadoEntrada, string>>, [fotos])
  useEffect(() => () => Object.values(previas).forEach((u) => u && URL.revokeObjectURL(u)), [previas])

  const modelo = MODELOS_APPLE.find((m) => m.slug === slug) ?? null
  const ordenados = useMemo(() => [...MODELOS_APPLE].sort((a, b) => b.ordem - a.ordem), [])
  const anuncioC = lerReais(anuncio)
  const minimoC = lerReais(minimo)
  const pct = pctTexto === null ? regras.comissao_pct : Number(pctTexto.replace(',', '.'))
  const minimaC = minimaTexto === null ? Math.round(regras.comissao_minima * 100) : lerReais(minimaTexto)
  const prazo = prazoTexto === null ? regras.prazo_dias : Number(prazoTexto)
  const regra = { comissao_pct: Number.isFinite(pct) ? pct : regras.comissao_pct, comissao_minima: (minimaC ?? 0) / 100 }
  const naLoja = lista.filter((c) => c.status === 'na_loja')
  const lim = limites(naLoja, (anuncioC ?? 0) / 100, regras)
  const medianaMercado = modelo && capacidade ? (mercado.precos.find((p) => p.modelo_slug === modelo.slug && p.capacidade_gb === capacidade)?.mediana_centavos ?? null) : null
  const oferta = anuncioC ? ofertaDupla(anuncioC / 100, regra, medianaMercado !== null ? medianaMercado / 100 : null) : null

  const faltas: string[] = []
  if (donoNome.trim().length < 3) faltas.push('nome do dono')
  if (!cpfValido(cpf)) faltas.push('CPF do dono válido')
  if (so(telefone, 13).length < 10) faltas.push('WhatsApp do dono com DDD')
  if (!modelo) faltas.push('modelo')
  if (!capacidade) faltas.push('capacidade')
  if (!imeiValido(imei)) faltas.push('IMEI válido')
  if (imei2 && !imeiValido(imei2)) faltas.push('IMEI 2 válido (ou deixe vazio)')
  if (imei2 && imei2 === imei) faltas.push('IMEI 2 diferente do IMEI 1')
  if (!procedenciaCompleta(proc)) faltas.push('conferência de procedência completa')
  if (!anuncioC) faltas.push('preço de anúncio')
  if (!minimoC) faltas.push('preço mínimo')
  if (anuncioC && minimoC && minimoC > anuncioC) faltas.push('mínimo menor ou igual ao anúncio')
  if (!Number.isFinite(pct) || pct < 0 || pct > 50) faltas.push('comissão entre 0% e 50%')
  if (minimaC === null) faltas.push('comissão mínima')
  if (!Number.isInteger(prazo) || prazo < 1 || prazo > 180) faltas.push('prazo entre 1 e 180 dias')
  const fotosFaltando = LADOS_ENTRADA.filter((l) => !fotos[l.id])
  if (fotosFaltando.length) faltas.push(`fotos de entrada (${fotosFaltando.map((l) => l.titulo.toLowerCase()).join(', ')})`)
  const mercadoAnuncio = anuncioC && medianaMercado ? precoContraMercado(anuncioC / 100, medianaMercado / 100) : null
  const mercadoMinimo = minimoC && medianaMercado ? precoContraMercado(minimoC / 100, medianaMercado / 100) : null
  const bloqueioLimite = !lim.cabeQtd
    ? `Já tem ${lim.qtd} ${lim.qtd === 1 ? 'aparelho consignado' : 'aparelhos consignados'} na loja: o limite é ${regras.max_aparelhos}. Venda ou devolva um antes, ou mude o limite em Regras.`
    : !lim.cabeValor
      ? `Com este aparelho, os consignados somam ${real(lim.soma + (anuncioC ?? 0) / 100)}: passa do limite de ${real(regras.max_valor)}.`
      : null

  async function salvar(e: FormEvent) {
    e.preventDefault()
    setTentou(true)
    setErro(null)
    if (faltas.length || bloqueioLimite || !modelo || !capacidade || !anuncioC || !minimoC) return
    setSalvando(true)
    const r = await criar({
      nome: [modelo.nome, gb(capacidade), cor].filter(Boolean).join(' '),
      modelo: modelo.nome,
      cor: cor || null,
      capacidade_gb: capacidade,
      bateria_saude: bateria ? Number(bateria) : null,
      imei,
      imei2: imei2 || null,
      dono_nome: donoNome.trim(),
      dono_cpf: so(cpf, 11),
      dono_telefone: so(telefone, 13),
      dono_endereco: endereco.trim() || null,
      preco_anuncio: anuncioC / 100,
      preco_minimo: minimoC / 100,
      comissao_pct: regra.comissao_pct,
      comissao_minima: regra.comissao_minima,
      prazo_dias: prazo,
      exclusividade,
      procedencia: proc,
      estado: estado.trim() || null,
      acompanha: acompanha.trim() || null,
      observacoes: observacoes.trim() || null,
    })
    if (r.error) {
      setSalvando(false)
      setErro(r.error)
      return
    }
    // Sobe as fotos de entrada (a data é a do envio, posta pelo banco). Se alguma falhar, o cartão mostra o que falta.
    if (r.id) {
      const { lojaId } = await lerLojaAtual()
      if (lojaId) {
        let i = 0
        for (const l of LADOS_ENTRADA) {
          const f = fotos[l.id]
          if (!f) continue
          setEnviandoFotos(`Enviando as fotos de entrada… ${++i} de ${LADOS_ENTRADA.length}`)
          await enviarFotoConsignacao(lojaId, r.id, l.id, f)
        }
      }
    }
    setEnviandoFotos(null)
    setSalvando(false)
    navigate('/estoque/consignados', { state: { destacar: r.id ?? '' } })
  }

  if (carregando) return <LoadingSpinner />
  if (dono === false) return <p className="rounded-3xl border border-linha bg-papel p-6 text-center text-[15px] text-suave">Só o dono da loja faz consignação.</p>

  return (
    <form onSubmit={salvar} className="mx-auto max-w-2xl space-y-4 pb-24" noValidate aria-label="Nova consignação">
      <div>
        <Link to="/estoque/consignados" className="text-[14px] text-suave hover:text-grafite">
          ← Consignados
        </Link>
        <h2 className="mt-1 text-[22px] font-semibold tracking-[-0.01em] text-grafite">Nova consignação</h2>
        <p className="mt-1 text-[14px] leading-snug text-suave">
          Aparelho de outra pessoa que você vende e fica com a comissão. Ele fica com você durante o prazo. Só você vê esta tela.
        </p>
      </div>

      <Secao titulo="Dono do aparelho" dica="Vai no contrato. O CPF e o telefone só você vê.">
        <Field label="Nome completo">
          <input className={inputClass} value={donoNome} onChange={(e) => setDonoNome(e.target.value)} autoComplete="off" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="CPF">
            <input className={inputClass} inputMode="numeric" value={cpf} onChange={(e) => setCpf(e.target.value)} placeholder="000.000.000-00" />
          </Field>
          <Field label="WhatsApp">
            <input className={inputClass} inputMode="tel" value={telefone} onChange={(e) => setTelefone(e.target.value)} placeholder="(99) 99999-9999" />
          </Field>
        </div>
        {tentou && cpf && !cpfValido(cpf) && <p className="text-[13px] text-loss">Esse CPF tem algum número errado.</p>}
        <Field label="Endereço (opcional)">
          <input className={inputClass} value={endereco} onChange={(e) => setEndereco(e.target.value)} />
        </Field>
      </Secao>

      <Secao titulo="Aparelho">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Modelo">
            <select
              className={inputClass}
              value={slug}
              onChange={(e) => {
                setSlug(e.target.value)
                setCapacidade('')
                setCor('')
              }}
            >
              <option value="">Escolha</option>
              {ordenados.map((m) => (
                <option key={m.slug} value={m.slug}>
                  {m.nome}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Capacidade">
            <select className={inputClass} value={capacidade} disabled={!modelo} onChange={(e) => setCapacidade(e.target.value ? Number(e.target.value) : '')}>
              <option value="">Escolha</option>
              {modelo?.capacidades.map((c) => (
                <option key={c} value={c}>
                  {gb(c)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Cor">
            <select className={inputClass} value={cor} disabled={!modelo} onChange={(e) => setCor(e.target.value)}>
              <option value="">Escolha</option>
              {modelo?.cores.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Bateria (%)">
            <input className={inputClass} inputMode="numeric" value={bateria} onChange={(e) => setBateria(so(e.target.value, 3).replace(/^(\d{3}).*/, '$1'))} placeholder="Ex.: 88" />
          </Field>
        </div>
        <Field label="IMEI">
          <input id="consignacao-imei" className={inputClass} inputMode="numeric" value={imei} onChange={(e) => setImei(so(e.target.value, 15))} placeholder="15 números" />
        </Field>
        {imei.length === 15 && !imeiValido(imei) && <p className="text-[13px] text-loss">Esse IMEI tem algum número errado. Confira em Ajustes › Geral › Sobre.</p>}
        <BotaoLerImei largo titulo="Ler o IMEI" aoLer={(lido) => setImei(lido)} />
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <Field label="IMEI 2 (opcional)">
              <input className={inputClass} inputMode="numeric" value={imei2} onChange={(e) => setImei2(so(e.target.value, 15))} />
            </Field>
          </div>
          <BotaoLerImei titulo="Ler o IMEI 2" rotulo="Câmera" aoLer={(lido) => setImei2(lido)} />
        </div>
        <Field label="Estado (marcas, defeitos)">
          <textarea className={inputClass} rows={2} value={estado} onChange={(e) => setEstado(e.target.value.slice(0, 500))} placeholder="Ex.: risquinho perto da câmera, tela perfeita" />
        </Field>
        <Field label="Acompanha">
          <input className={inputClass} value={acompanha} onChange={(e) => setAcompanha(e.target.value.slice(0, 200))} placeholder="Ex.: caixa e cabo" />
        </Field>
      </Secao>

      <Secao titulo="Conferência de procedência" dica="Tudo precisa estar conferido. Aparelho sem origem comprovada não entra: recuse.">
        <div className="space-y-2" data-procedencia>
          {ITENS_PROCEDENCIA.map((i) => (
            <label key={i.chave} className="flex cursor-pointer items-start gap-3 rounded-2xl border border-linha bg-creme/40 px-3 py-2.5">
              <input
                type="checkbox"
                className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-grafite)]"
                checked={proc[i.chave]}
                onChange={(e) => setProc((p) => ({ ...p, [i.chave]: e.target.checked }))}
              />
              <span>
                <span className="block text-[14.5px] font-medium text-grafite">{i.rotulo}</span>
                <span className="block text-[12.5px] leading-snug text-suave">{i.dica}</span>
              </span>
            </label>
          ))}
        </div>
        <Field label="Como o dono comprovou a origem">
          <select className={inputClass} value={proc.origem} onChange={(e) => setProc((p) => ({ ...p, origem: e.target.value as Procedencia['origem'] }))}>
            <option value="">Escolha</option>
            {ORIGENS.map((o) => (
              <option key={o.valor} value={o.valor}>
                {o.rotulo}
              </option>
            ))}
          </select>
        </Field>
        {tentou && !procedenciaCompleta(proc) && <p className="text-[13px] font-medium text-loss">Falta conferir a procedência. Se algo não bate, não aceite o aparelho.</p>}
      </Secao>

      <Secao titulo="Fotos de entrada" dica="Obrigatórias: a prova do estado em que o aparelho chegou. A data e a hora ficam registradas e as fotos não se trocam nem se apagam.">
        <div className="grid grid-cols-4 gap-2" data-fotos-entrada-nova>
          {LADOS_ENTRADA.map((l) => (
            <label key={l.id} className="min-w-0 cursor-pointer">
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) setFotos((x) => ({ ...x, [l.id]: f }))
                }}
                data-foto-entrada-nova={l.id}
              />
              <span className={`flex aspect-square items-center justify-center overflow-hidden rounded-xl border ${fotos[l.id] ? 'border-grafite' : tentou ? 'border-dashed border-loss' : 'border-dashed border-linha-forte'} bg-papel`}>
                {previas[l.id] ? <img src={previas[l.id]} alt={l.titulo} className="h-full w-full object-cover" /> : <span className="text-[20px] text-suave" aria-hidden="true">+</span>}
              </span>
              <span className="mt-1 block truncate text-center text-[11.5px] font-medium text-grafite">{l.titulo}</span>
              <span className="block truncate text-center text-[10.5px] text-suave">{l.dica}</span>
            </label>
          ))}
        </div>
        {tentou && fotosFaltando.length > 0 && <p className="text-[13px] font-medium text-loss">Faltam as fotos: {fotosFaltando.map((l) => l.titulo).join(', ')}.</p>}
      </Secao>

      <Secao titulo="Preço e prazo" dica={`Regras atuais: ${regras.comissao_pct}% com mínimo de ${real(regras.comissao_minima)}, ${regras.prazo_dias} dias. Dá para mudar só nesta consignação.`}>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Preço de anúncio (R$)">
            <input className={inputClass} inputMode="decimal" value={anuncio} onChange={(e) => setAnuncio(e.target.value)} placeholder="1.950" />
          </Field>
          <Field label="Preço mínimo (R$)">
            <input className={inputClass} inputMode="decimal" value={minimo} onChange={(e) => setMinimo(e.target.value)} placeholder="1.800" />
          </Field>
          <Field label="Comissão (%)">
            <input className={inputClass} inputMode="decimal" value={pctTexto ?? String(regras.comissao_pct).replace('.', ',')} onChange={(e) => setPctTexto(e.target.value)} />
          </Field>
          <Field label="Comissão mínima (R$)">
            <input className={inputClass} inputMode="decimal" value={minimaTexto ?? centavosParaCampo(Math.round(regras.comissao_minima * 100))} onChange={(e) => setMinimaTexto(e.target.value)} />
          </Field>
          <Field label="Prazo (dias)">
            <input className={inputClass} inputMode="numeric" value={prazoTexto ?? String(regras.prazo_dias)} onChange={(e) => setPrazoTexto(so(e.target.value, 3))} />
          </Field>
        </div>
        <label className="flex cursor-pointer items-start gap-3">
          <input type="checkbox" className="mt-0.5 h-5 w-5 accent-[var(--color-grafite)]" checked={exclusividade} onChange={(e) => setExclusividade(e.target.checked)} />
          <span className="text-[14px] text-grafite">
            Exclusividade: durante o prazo, só você vende o aparelho
            <span className="block text-[12.5px] text-suave">Evita o dono vender por fora enquanto você anuncia.</span>
          </span>
        </label>
        {anuncioC && minimoC && minimoC > anuncioC ? <p className="text-[13px] text-loss">O mínimo não pode passar do preço de anúncio.</p> : null}
        {/* Preço do dono contra o mercado da cidade (aprovado pelo Pedro, 25/12/2026, noite). */}
        {(mercadoAnuncio || mercadoMinimo) && (
          <div className="rounded-2xl bg-vitrine px-3.5 py-2.5 text-[13px] leading-snug" data-consignacao-nova-mercado={mercadoAnuncio?.situacao ?? 'sem'}>
            {mercadoAnuncio && <p className={mercadoAnuncio.situacao === 'muito_acima' ? 'font-medium text-loss' : mercadoAnuncio.situacao === 'acima' ? 'text-alerta' : 'text-grafite'}>Anúncio: {mercadoAnuncio.texto}</p>}
            {mercadoMinimo && <p className="text-suave">Mínimo do dono: {mercadoMinimo.texto}</p>}
          </div>
        )}
        {modelo && capacidade && !medianaMercado && anuncioC ? <p className="text-[12.5px] text-suave">Sem preço de mercado deste modelo e capacidade para comparar. Confira 2 ou 3 anúncios da cidade.</p> : null}
      </Secao>

      {anuncioC && minimoC && minimoC <= anuncioC ? (
        <section aria-label="Resumo da consignação" className="space-y-3 rounded-3xl border border-linha bg-vitrine/60 p-4 sm:p-5" data-resumo-consignacao>
          <h3 className="text-[15px] font-semibold text-grafite">Quanto fica para cada um</h3>
          <div className="overflow-hidden rounded-2xl border border-linha bg-papel text-[14px]">
            <div className="grid grid-cols-[1fr_auto_auto] gap-x-4 border-b border-linha px-3 py-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-suave">
              <span>Vendendo por</span>
              <span className="text-right">Dono recebe</span>
              <span className="text-right">Sobra p/ você</span>
            </div>
            {[
              { rotulo: `${real(anuncioC / 100)} (anúncio)`, p: anuncioC / 100 },
              { rotulo: `${real(minimoC / 100)} (mínimo)`, p: minimoC / 100 },
            ].map((l) => (
              <div key={l.rotulo} className="grid grid-cols-[1fr_auto_auto] gap-x-4 border-b border-linha px-3 py-2 last:border-b-0">
                <span className="text-grafite">{l.rotulo}</span>
                <span className="text-right tabular-nums text-grafite">{real(repasseConsignado(l.p, regra))}</span>
                <span className="text-right font-medium tabular-nums text-ok">{real(sobraConsignado(l.p, regra))}</span>
              </div>
            ))}
          </div>
          <p className="text-[12.5px] leading-snug text-suave">
            Sobra = comissão ({real(comissaoConsignado(anuncioC / 100, regra))} no anúncio) menos R$ 20 de preparo e 3% de reserva de garantia. Não usa nada do seu caixa.
          </p>
          {medianaMercado !== null && anuncioC > medianaMercado * 1.08 && (
            <p className="text-[13px] leading-snug text-alerta">
              O anúncio está {real((anuncioC - medianaMercado) / 100)} acima do mercado de Imperatriz ({real(medianaMercado / 100)}): tende a demorar. Combine um preço mais perto do mercado.
            </p>
          )}
          {oferta && (
            <div className="space-y-2 rounded-2xl border border-linha bg-papel p-3" data-oferta-dupla>
              <p className="text-[12.5px] font-semibold uppercase tracking-[0.06em] text-suave">Oferta dupla para o dono</p>
              <p className="text-[14px] leading-snug text-grafite">{oferta.frase}</p>
              <p className="text-[12.5px] leading-snug text-suave">
                {oferta.usouMercado ? `Compra calculada pelo mercado de Imperatriz (${real(oferta.baseVenda)}). ` : 'Sem preço de mercado deste modelo: compra calculada pelo preço de anúncio. '}
                {oferta.conselho}
              </p>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(oferta.frase).then(() => setCopiado(true))
                  window.setTimeout(() => setCopiado(false), 2000)
                }}
                className="min-h-9 rounded-full border border-linha-forte px-3 text-[13px] font-medium text-grafite hover:border-grafite"
              >
                {copiado ? 'Copiado' : 'Copiar a oferta'}
              </button>
            </div>
          )}
        </section>
      ) : null}

      <Secao titulo="Observações (opcional)">
        <textarea className={inputClass} rows={2} value={observacoes} onChange={(e) => setObservacoes(e.target.value.slice(0, 1000))} />
      </Secao>

      <div className="sticky bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-10 -mx-4 space-y-2 border-t border-linha bg-creme/95 px-4 py-3 backdrop-blur-sm sm:mx-0 sm:rounded-3xl sm:border" role="status">
        {bloqueioLimite && <p className="text-[13px] font-medium text-loss">{bloqueioLimite}</p>}
        {tentou && faltas.length > 0 && <p className="text-[13px] text-loss">Falta: {faltas.join(', ')}.</p>}
        {erro && <ErrorMessage message={erro} />}
        <div className="flex gap-2">
          <Button type="submit" variant="primary" className="flex-1" disabled={salvando}>
            {enviandoFotos ?? (salvando ? 'Salvando…' : 'Aceitar e salvar')}
          </Button>
          <Button type="button" variant="secondary" onClick={() => navigate('/estoque/consignados')} disabled={salvando}>
            Recusar
          </Button>
        </div>
        <p className="text-[12px] text-suave">Ao salvar, o aparelho entra no estoque com custo zero e vira rascunho na Loja. O contrato fica pronto na lista.</p>
      </div>
    </form>
  )
}
