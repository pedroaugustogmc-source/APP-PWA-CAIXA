import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { LoadingSpinner } from '../components/LoadingSpinner'
import { ErrorMessage } from '../components/ErrorMessage'
import { Button } from '../components/Button'
import { Card, CardLabel } from '../components/Card'
import { Field, inputClass } from '../components/Field'
import { useVitrine } from '../hooks/useVitrine'
import { salvarConfig } from '../lib/vitrineApi'
import { centavosParaCampo, lerReais, lerTaxa, normalizarWhatsapp, slugValido, taxaParaCampo } from '../lib/vitrine'

interface Form {
  nome_publico: string
  slug: string
  cidade: string
  whatsapp: string
  mensagem_padrao: string
  instagram: string
  aviso_topo: string
  taxas: string[]
  mostrar_vendidos: boolean
  marca_nas_fotos: boolean
  ativa: boolean
  texto_como_comprar: string
  lucro_minimo: string
}

export function VitrineAjustesPage() {
  const v = useVitrine(false)
  const [f, setF] = useState<Form | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null)

  useEffect(() => {
    if (v.config && !f) {
      const c = v.config
      setF({
        nome_publico: c.nome_publico,
        slug: c.slug,
        cidade: c.cidade ?? '',
        whatsapp: c.whatsapp ?? '',
        mensagem_padrao: c.mensagem_padrao ?? '',
        instagram: c.instagram ?? '',
        aviso_topo: c.aviso_topo ?? '',
        taxas: Array.from({ length: 12 }, (_, i) => taxaParaCampo(c.taxas_bp[i])),
        mostrar_vendidos: c.mostrar_vendidos,
        marca_nas_fotos: c.marca_nas_fotos,
        ativa: c.ativa,
        texto_como_comprar: c.texto_como_comprar ?? '',
        lucro_minimo: centavosParaCampo(v.privado?.lucro_minimo_centavos ?? 25000),
      })
    }
  }, [v.config, v.privado, f])

  if (v.carregando && !v.config) return <LoadingSpinner />
  if (!v.config || !f || !v.lojaId) {
    return (
      <div className="space-y-3">
        <Voltar />
        {v.erro ? <ErrorMessage message={v.erro} /> : <p className="text-sm text-slate-500">Ligue a vitrine primeiro.</p>}
      </div>
    )
  }
  if (!v.dono) {
    return (
      <div className="space-y-3">
        <Voltar />
        <p className="text-sm text-slate-500">Só o dono da loja mexe nos ajustes da vitrine.</p>
      </div>
    )
  }

  const mudar = (p: Partial<Form>) => setF({ ...f, ...p })

  async function salvar() {
    if (!f || !v.lojaId) return
    setMsg(null)
    const erroDe = (texto: string) => setMsg({ ok: false, texto })
    if (f.nome_publico.trim().length < 2) return erroDe('Escreva o nome que o cliente vê.')
    if (!slugValido(f.slug)) return erroDe('Endereço: de 3 a 40 letras minúsculas, números ou hífen.')
    const whatsapp = f.whatsapp.trim() ? normalizarWhatsapp(f.whatsapp) : null
    if (f.whatsapp.trim() && !whatsapp) return erroDe('WhatsApp inválido. Escreva com DDD, ex.: (99) 98123-4567.')
    if (f.ativa && !whatsapp) return erroDe('Para pôr a loja no ar, preencha o WhatsApp da loja.')
    const instagram = f.instagram.trim().replace(/^@/, '')
    if (instagram && !/^[A-Za-z0-9._]{1,30}$/.test(instagram)) return erroDe('Instagram: só o @, sem o link.')
    const taxas = f.taxas.map(lerTaxa)
    const ruim = taxas.findIndex((t) => t === undefined)
    if (ruim >= 0) return erroDe(`Taxa de ${ruim + 1}x inválida. Escreva só o número, ex.: 4,99.`)
    const lucroMinimo = f.lucro_minimo.trim() ? lerReais(f.lucro_minimo) : 0
    if (lucroMinimo === null) return erroDe('Lucro mínimo com formato inválido.')
    if (f.ativa && !v.config?.ativa && !confirm('Pôr a loja no ar agora? Os clientes passam a ver tudo o que estiver publicado.')) return

    setOcupado(true)
    const r = await salvarConfig(
      v.lojaId,
      {
        nome_publico: f.nome_publico.trim(),
        slug: f.slug,
        cidade: f.cidade.trim() || null,
        whatsapp,
        mensagem_padrao: f.mensagem_padrao.trim() || null,
        instagram: instagram || null,
        aviso_topo: f.aviso_topo.trim() || null,
        taxas_bp: taxas as (number | null)[],
        mostrar_vendidos: f.mostrar_vendidos,
        marca_nas_fotos: f.marca_nas_fotos,
        ativa: f.ativa,
        texto_como_comprar: f.texto_como_comprar.trim() || null,
      },
      { lucro_minimo_centavos: lucroMinimo },
    )
    setOcupado(false)
    if (r.erro) return erroDe(r.erro.includes('Já existe') ? 'Esse endereço já é de outra loja. Escolha outro.' : r.erro)
    setMsg({ ok: true, texto: 'Ajustes salvos.' })
    await v.recarregar()
  }

  return (
    <div className="space-y-4 pb-6">
      <Voltar />
      <h2 className="text-lg font-bold text-slate-900">Ajustes da vitrine</h2>

      <Card>
        <CardLabel>A loja para o cliente</CardLabel>
        <div className="space-y-3">
          <Field label="Nome que o cliente vê">
            <input className={inputClass} maxLength={60} value={f.nome_publico} onChange={(e) => mudar({ nome_publico: e.target.value })} />
          </Field>
          <Field label="Endereço da loja">
            <input className={inputClass} maxLength={40} value={f.slug} onChange={(e) => mudar({ slug: e.target.value.toLowerCase() })} />
          </Field>
          <Field label="Cidade">
            <input className={inputClass} maxLength={60} value={f.cidade} onChange={(e) => mudar({ cidade: e.target.value })} />
          </Field>
          <Field label="WhatsApp da loja (com DDD)">
            <input className={inputClass} inputMode="tel" value={f.whatsapp} placeholder="(99) 98123-4567" onChange={(e) => mudar({ whatsapp: e.target.value })} />
          </Field>
          <Field label="Instagram (só o @)">
            <input className={inputClass} value={f.instagram} onChange={(e) => mudar({ instagram: e.target.value })} />
          </Field>
          <Field label="Aviso no topo do site (opcional)">
            <input className={inputClass} maxLength={160} value={f.aviso_topo} onChange={(e) => mudar({ aviso_topo: e.target.value })} />
          </Field>
          <Field label="Como comprar (texto da página de ajuda, opcional)">
            <textarea className={inputClass} rows={4} maxLength={4000} value={f.texto_como_comprar} onChange={(e) => mudar({ texto_como_comprar: e.target.value })} />
          </Field>
        </div>
      </Card>

      <Card>
        <CardLabel>Cartão de crédito</CardLabel>
        <p className="mb-3 text-xs text-slate-500">Taxa da maquininha em cada número de parcelas, em %. O site usa para mostrar as parcelas com a taxa embutida. Deixe vazio o que você não oferece.</p>
        <div className="grid grid-cols-3 gap-2">
          {f.taxas.map((t, i) => (
            <Field key={i} label={`${i + 1}x`}>
              <input
                className={inputClass}
                inputMode="decimal"
                value={t}
                onChange={(e) => mudar({ taxas: f.taxas.map((x, j) => (j === i ? e.target.value : x)) })}
              />
            </Field>
          ))}
        </div>
      </Card>

      <Card>
        <CardLabel>Só você vê</CardLabel>
        <Field label="Lucro mínimo por aparelho (R$)">
          <input className={inputClass} inputMode="decimal" value={f.lucro_minimo} onChange={(e) => mudar({ lucro_minimo: e.target.value })} />
        </Field>
        <p className="mt-1 text-xs text-slate-500">O painel avisa quando o preço deixa o lucro abaixo disso.</p>
      </Card>

      <Card>
        <CardLabel>Como a vitrine funciona</CardLabel>
        <div className="space-y-2 text-sm">
          <Interruptor ligado={f.marca_nas_fotos} onChange={(x) => mudar({ marca_nas_fotos: x })}>
            Pôr a marca da loja nas fotos novas
          </Interruptor>
          <Interruptor ligado={f.mostrar_vendidos} onChange={(x) => mudar({ mostrar_vendidos: x })}>
            Mostrar os vendidos no site (prova de que a loja vende)
          </Interruptor>
          <Interruptor ligado={f.ativa} onChange={(x) => mudar({ ativa: x })}>
            <strong>Loja no ar</strong>: os clientes veem o que está publicado
          </Interruptor>
        </div>
      </Card>

      {msg && (
        <div role="status" className={`rounded-lg px-3 py-2 text-sm ${msg.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-loss/5 text-loss'}`}>
          {msg.texto}
        </div>
      )}
      <Button variant="primary" fullWidth disabled={ocupado} onClick={salvar}>
        {ocupado ? 'Salvando…' : 'Salvar ajustes'}
      </Button>
    </div>
  )
}

function Voltar() {
  return (
    <Link to="/estoque/vitrine" className="inline-block text-sm font-semibold text-slate-500 hover:text-slate-900">
      ← Vitrine
    </Link>
  )
}

function Interruptor({ ligado, onChange, children }: { ligado: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2">
      <span className="text-slate-700">{children}</span>
      <input type="checkbox" role="switch" checked={ligado} onChange={(e) => onChange(e.target.checked)} className="size-5 accent-[#ad5c2f]" />
    </label>
  )
}
