import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { LoadingSpinner } from '../components/LoadingSpinner'
import { ErrorMessage } from '../components/ErrorMessage'
import { Button } from '../components/Button'
import { Card, CardLabel } from '../components/Card'
import { PrecosMercadoCard } from '../components/PrecosMercadoCard'
import { inputClass } from '../components/Field'
import { useVitrine } from '../hooks/useVitrine'
import { salvarConfig } from '../lib/vitrineApi'
import { centavosParaCampo, lerReais, lerTaxa, normalizarWhatsapp, slugValido, taxaParaCampo } from '../lib/vitrine'
import { calcularParcela, formatarReais } from '../loja/lib/dinheiro'
import { textoComoComprar, textoComoComprarParaSalvar } from '../loja/lib/textos'

// Mesma página "Configurações" do painel antigo do site da PhoneItz, com tudo o que ela tinha,
// mais o que só existe no app (nome, endereço, cidade e o botão de pôr a loja no ar).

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
  texto_garantia_trocas: string
  lucro_minimo: string
  vendedor_nome: string
  vendedor_documento: string
  vendedor_endereco: string
  vendedor_email: string
}

const PRECO_EXEMPLO = 239000

export function VitrineAjustesPage() {
  const v = useVitrine(false)
  const [f, setF] = useState<Form | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null)

  useEffect(() => {
    if (v.config && !f) {
      const c = v.config
      const p = v.privado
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
        texto_como_comprar: textoComoComprar({ whatsapp: c.whatsapp, texto_como_comprar: c.texto_como_comprar }),
        texto_garantia_trocas: c.texto_garantia_trocas ?? '',
        lucro_minimo: centavosParaCampo(p?.lucro_minimo_centavos ?? 25000),
        vendedor_nome: p?.vendedor_nome ?? '',
        vendedor_documento: p?.vendedor_documento ?? '',
        vendedor_endereco: p?.vendedor_endereco ?? '',
        vendedor_email: p?.vendedor_email ?? '',
      })
    }
  }, [v.config, v.privado, f])

  if (v.carregando && !v.config) return <LoadingSpinner />
  if (!v.config || !f || !v.lojaId) {
    return (
      <div className="space-y-3">
        <Voltar />
        {v.erro ? <ErrorMessage message={v.erro} /> : <p className="text-sm text-slate-500">Ligue a loja online primeiro.</p>}
      </div>
    )
  }
  if (!v.dono) {
    return (
      <div className="space-y-3">
        <Voltar />
        <p className="text-sm text-slate-500">Só o dono mexe nas configurações da loja.</p>
      </div>
    )
  }

  const mudar = (p: Partial<Form>) => setF({ ...f, ...p })
  const whatsappValido = normalizarWhatsapp(f.whatsapp)
  const taxasLidas = f.taxas.map(lerTaxa)
  const taxa12 = taxasLidas[11]
  const exemplo12 = typeof taxa12 === 'number' ? calcularParcela(PRECO_EXEMPLO, taxa12, 12) : null

  async function salvar() {
    if (!f || !v.lojaId || !v.config) return
    setMsg(null)
    const erroDe = (texto: string) => setMsg({ ok: false, texto })
    if (f.nome_publico.trim().length < 2) return erroDe('Escreva o nome que o cliente vê.')
    if (!slugValido(f.slug)) return erroDe('Endereço: de 3 a 40 letras minúsculas, números ou hífen.')
    const whatsapp = f.whatsapp.trim() ? normalizarWhatsapp(f.whatsapp) : null
    if (f.whatsapp.trim() && !whatsapp) return erroDe('WhatsApp inválido. Escreva com DDD, ex.: (99) 98123-4567.')
    const instagram = f.instagram.trim().replace(/^@/, '')
    if (instagram && !/^[A-Za-z0-9._]{1,30}$/.test(instagram)) return erroDe('Instagram: só o @, sem o link.')
    const ruim = taxasLidas.findIndex((t) => t === undefined)
    if (ruim >= 0) return erroDe(`Taxa de ${ruim + 1}x inválida. Escreva só o número, ex.: 4,99.`)
    const lucroMinimo = f.lucro_minimo.trim() ? lerReais(f.lucro_minimo) : 0
    if (lucroMinimo === null) return erroDe('Lucro mínimo com formato inválido.')
    const email = f.vendedor_email.trim()
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return erroDe('E-mail do vendedor inválido.')
    if (f.ativa && !v.config.ativa && !confirm(whatsapp ? 'Pôr a loja no ar agora? Os clientes passam a ver tudo o que estiver publicado.' : 'Pôr a loja no ar sem WhatsApp? Os clientes passam a ver tudo o que estiver publicado e falam com você pelo Instagram, até você preencher o número.')) return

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
        taxas_bp: taxasLidas as (number | null)[],
        mostrar_vendidos: f.mostrar_vendidos,
        marca_nas_fotos: f.marca_nas_fotos,
        ativa: f.ativa,
        // Texto padrão sem mudança fica vazio no banco, para continuar acompanhando o canal de contato.
        texto_como_comprar: textoComoComprarParaSalvar(f.texto_como_comprar.trim() || null),
        texto_garantia_trocas: f.texto_garantia_trocas.trim() || null,
      },
      {
        lucro_minimo_centavos: lucroMinimo,
        vendedor_nome: f.vendedor_nome.trim() || null,
        vendedor_documento: f.vendedor_documento.trim() || null,
        vendedor_endereco: f.vendedor_endereco.trim() || null,
        vendedor_email: email || null,
      },
    )
    setOcupado(false)
    if (r.erro) return erroDe(r.erro.includes('Já existe') ? 'Esse endereço já é de outra loja. Escolha outro.' : r.erro)
    setMsg({ ok: true, texto: 'Configurações salvas. A loja já mostra o que mudou.' })
    // Apagou o "Como comprar"? Volta o texto padrão na tela também.
    if (!f.texto_como_comprar.trim()) mudar({ texto_como_comprar: textoComoComprar({ whatsapp, texto_como_comprar: null }) })
    await v.recarregar()
  }

  return (
    <div className="space-y-4 pb-24">
      <Voltar />
      <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-grafite">Configurações</h2>

      <Card>
        <CardLabel>A loja</CardLabel>
        <div className="space-y-3">
          <Campo rotulo="Nome que o cliente vê">
            <input className={inputClass} maxLength={60} value={f.nome_publico} onChange={(e) => mudar({ nome_publico: e.target.value })} />
          </Campo>
          <Campo rotulo="Endereço da loja" ajuda="Letras minúsculas, números ou hífen.">
            <input className={inputClass} maxLength={40} value={f.slug} onChange={(e) => mudar({ slug: e.target.value.toLowerCase() })} />
          </Campo>
          <Campo rotulo="Cidade">
            <input className={inputClass} maxLength={60} value={f.cidade} onChange={(e) => mudar({ cidade: e.target.value })} />
          </Campo>
          <Interruptor ligado={f.ativa} onChange={(x) => mudar({ ativa: x })}>
            <strong>Loja no ar</strong>: os clientes veem o que está publicado
          </Interruptor>
        </div>
      </Card>

      <Card>
        <CardLabel>Contato</CardLabel>
        <div className="space-y-3">
          <Campo rotulo="WhatsApp da loja" ajuda="Com DDD. Todo botão de compra do site abre este WhatsApp.">
            <input
              className={inputClass}
              inputMode="tel"
              autoComplete="off"
              value={f.whatsapp}
              placeholder="(99) 98123-4567"
              onChange={(e) => mudar({ whatsapp: e.target.value })}
            />
          </Campo>
          {whatsappValido && (
            <a
              href={`https://wa.me/${whatsappValido}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block text-sm font-semibold text-slate-700 underline underline-offset-4 hover:text-slate-900"
            >
              Testar este número
            </a>
          )}
          <Campo rotulo="@ do Instagram">
            <input className={inputClass} autoComplete="off" value={f.instagram} onChange={(e) => mudar({ instagram: e.target.value })} />
          </Campo>
        </div>
      </Card>

      <Card>
        <CardLabel>Taxas do cartão (InfinitePay)</CardLabel>
        <p className="mb-3 text-xs leading-relaxed text-slate-500">
          Copie do app da InfinitePay a taxa de cada parcela, em %. Deixe vazio o que você não oferece. O cliente paga a taxa e você recebe o preço
          à vista inteiro.
        </p>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {f.taxas.map((t, i) => (
            <label key={i} className="block min-w-0 text-sm">
              <span className="mb-1 block font-medium text-slate-700">{i + 1}x (%)</span>
              <input
                className={`${inputClass} ${taxasLidas[i] === undefined ? '!border-loss' : ''}`}
                inputMode="decimal"
                placeholder="—"
                aria-invalid={taxasLidas[i] === undefined}
                value={t}
                onChange={(e) => mudar({ taxas: f.taxas.map((x, j) => (j === i ? e.target.value : x)) })}
              />
            </label>
          ))}
        </div>
        {exemplo12 && (
          <p className="mt-3 text-sm text-slate-600">
            Exemplo: um aparelho de {formatarReais(PRECO_EXEMPLO)} em 12x fica{' '}
            <strong className="text-slate-900">12x de {formatarReais(exemplo12.parcela)}</strong> (total {formatarReais(exemplo12.total)}).
          </p>
        )}
      </Card>

      <Card>
        <CardLabel>Textos do site</CardLabel>
        <p className="mb-3 text-xs text-slate-500">O que você escrever aqui aparece no site do jeito que está.</p>
        <div className="space-y-4">
          <Campo
            rotulo='Página "Como comprar"'
            ajuda="Cada passo: título na primeira linha e explicação embaixo, com uma linha em branco entre os passos. Uma frase sozinha aparece no fim, sem número. Se apagar tudo, volta o texto padrão."
          >
            <textarea
              className={inputClass}
              rows={12}
              maxLength={4000}
              value={f.texto_como_comprar}
              onChange={(e) => mudar({ texto_como_comprar: e.target.value })}
            />
          </Campo>
          <Campo rotulo='Página "Garantia e trocas"' ajuda="Vazio = a página não aparece.">
            <textarea
              className={inputClass}
              rows={5}
              maxLength={6000}
              value={f.texto_garantia_trocas}
              onChange={(e) => mudar({ texto_garantia_trocas: e.target.value })}
            />
          </Campo>
          <Campo rotulo="Aviso no topo do site (opcional)" ajuda='Uma linha. Ex.: "Atendimento até 20h".'>
            <input className={inputClass} maxLength={160} value={f.aviso_topo} onChange={(e) => mudar({ aviso_topo: e.target.value })} />
          </Campo>
        </div>
      </Card>

      <Card>
        <CardLabel>Dados do vendedor (rodapé)</CardLabel>
        <p className="mb-3 text-xs leading-relaxed text-slate-500">
          A lei de venda pela internet pede nome, CPF ou CNPJ e endereço visíveis. Confirme com o contador o que colocar. Só aparece o que for
          preenchido.
        </p>
        <div className="space-y-3">
          <Campo rotulo="Nome ou razão social">
            <input className={inputClass} maxLength={120} value={f.vendedor_nome} onChange={(e) => mudar({ vendedor_nome: e.target.value })} />
          </Campo>
          <Campo rotulo="CPF ou CNPJ">
            <input
              className={inputClass}
              maxLength={30}
              inputMode="numeric"
              autoComplete="off"
              value={f.vendedor_documento}
              onChange={(e) => mudar({ vendedor_documento: e.target.value })}
            />
          </Campo>
          <Campo rotulo="Endereço">
            <input className={inputClass} maxLength={200} value={f.vendedor_endereco} onChange={(e) => mudar({ vendedor_endereco: e.target.value })} />
          </Campo>
          <Campo rotulo="E-mail">
            <input
              className={inputClass}
              type="email"
              maxLength={120}
              autoComplete="off"
              value={f.vendedor_email}
              onChange={(e) => mudar({ vendedor_email: e.target.value })}
            />
          </Campo>
        </div>
      </Card>

      <Card>
        <CardLabel>Site e painel</CardLabel>
        <div className="space-y-2 text-sm">
          <Interruptor ligado={f.mostrar_vendidos} onChange={(x) => mudar({ mostrar_vendidos: x })}>
            Mostrar "Aparelhos vendidos" na loja
          </Interruptor>
          <Interruptor ligado={f.marca_nas_fotos} onChange={(x) => mudar({ marca_nas_fotos: x })}>
            Colocar a marca da PhoneItz nas fotos novas
          </Interruptor>
          <div className="pt-2">
            <Campo rotulo="Lucro mínimo por aparelho (R$)" ajuda="Só você vê. O painel avisa quando o preço menos o custo fica abaixo disso.">
              <input className={inputClass} inputMode="decimal" value={f.lucro_minimo} onChange={(e) => mudar({ lucro_minimo: e.target.value })} />
            </Campo>
          </div>
        </div>
      </Card>

      {/* Base do preço inteligente (pedido do Pedro, 24/12/2026). Salva sozinho, fora do botão de baixo. */}
      <PrecosMercadoCard />

      <div className="sticky bottom-[calc(4.85rem+env(safe-area-inset-bottom))] z-10 space-y-2 rounded-3xl border border-linha bg-papel/95 p-3 shadow-lg backdrop-blur md:bottom-3">
        {msg && (
          <div role="status" className={`rounded-2xl px-3 py-2 text-sm ${msg.ok ? 'bg-ok/10 text-ok' : 'bg-loss/5 text-loss'}`}>
            {msg.texto}
          </div>
        )}
        <Button variant="primary" fullWidth disabled={ocupado} onClick={salvar}>
          {ocupado ? 'Salvando…' : 'Salvar configurações'}
        </Button>
      </div>
    </div>
  )
}

function Voltar() {
  return (
    <Link to="/estoque/vitrine" className="-ml-1 inline-flex min-h-11 items-center rounded-2xl px-1 text-[17px] font-semibold text-slate-700 hover:text-slate-900">
      ← Loja
    </Link>
  )
}

function Campo({ rotulo, ajuda, children }: { rotulo: string; ajuda?: string; children: ReactNode }) {
  return (
    <label className="block min-w-0 text-sm">
      <span className="mb-1 block font-medium text-slate-700">{rotulo}</span>
      {children}
      {ajuda && <span className="mt-1 block text-xs leading-relaxed text-slate-500">{ajuda}</span>}
    </label>
  )
}

function Interruptor({ ligado, onChange, children }: { ligado: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-2xl border border-linha px-3 py-2">
      <span className="text-slate-700">{children}</span>
      <input type="checkbox" role="switch" checked={ligado} onChange={(e) => onChange(e.target.checked)} className="size-5 accent-grafite" />
    </label>
  )
}
