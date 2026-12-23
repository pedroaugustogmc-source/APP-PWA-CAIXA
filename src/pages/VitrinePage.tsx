import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { EstoqueSubNav } from '../components/EstoqueSubNav'
import { LoadingSpinner } from '../components/LoadingSpinner'
import { ErrorMessage } from '../components/ErrorMessage'
import { Button } from '../components/Button'
import { Card, CardLabel } from '../components/Card'
import { Field, inputClass } from '../components/Field'
import { useVitrine } from '../hooks/useVitrine'
import { ligarVitrine, marcarAvisado, urlFoto, type VitrineAparelho, type VitrineAviso } from '../lib/vitrineApi'
import {
  compararCodigo,
  faltaParaPublicar,
  formatarCentavos,
  rotuloCapacidade,
  slugValido,
  ROTULO_STATUS,
  type StatusVitrine,
} from '../lib/vitrine'
import { custoTotalAparelho } from '../lib/calculations'

type Filtro = 'publicar' | 'site' | 'vendidos'

const COR_STATUS: Record<StatusVitrine, string> = {
  rascunho: 'bg-slate-100 text-slate-600',
  disponivel: 'bg-emerald-50 text-emerald-700',
  reservado: 'bg-amber-50 text-amber-700',
  vendido: 'bg-slate-900 text-white',
}

export function VitrinePage() {
  const v = useVitrine()
  const [filtro, setFiltro] = useState<Filtro>('publicar')

  const grupos = useMemo(() => {
    const lista = [...(v.painel?.aparelhos ?? [])].sort((a, b) => compararCodigo(a.codigo, b.codigo))
    return {
      publicar: lista.filter((a) => a.status === 'rascunho'),
      site: lista.filter((a) => a.status === 'disponivel' || a.status === 'reservado'),
      vendidos: lista.filter((a) => a.status === 'vendido').reverse(),
    }
  }, [v.painel])

  if (v.carregando && !v.painel && !v.config) {
    return (
      <div>
        <EstoqueSubNav />
        <LoadingSpinner />
      </div>
    )
  }

  if (!v.config) {
    return (
      <div>
        <EstoqueSubNav />
        {v.erro && <ErrorMessage message={v.erro} />}
        {v.lojaId && (v.dono ? <LigarVitrine nomeLoja={v.nomeLoja} aoLigar={v.recarregar} /> : <SemVitrine />)}
      </div>
    )
  }

  const p = v.painel
  const fotosPorAparelho = new Map<string, number>()
  const capa = new Map<string, string>()
  for (const f of p?.fotos ?? []) {
    fotosPorAparelho.set(f.vitrine_aparelho_id, (fotosPorAparelho.get(f.vitrine_aparelho_id) ?? 0) + 1)
    if (!capa.has(f.vitrine_aparelho_id)) capa.set(f.vitrine_aparelho_id, urlFoto(f.caminho_miniatura))
  }
  const lista = grupos[filtro]
  const avisosPendentes = (p?.avisos ?? []).filter((a) => !a.avisado_em)

  return (
    <div className="space-y-4">
      <EstoqueSubNav />

      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-slate-900">Vitrine</h2>
        <Link
          to="/estoque/vitrine/ajustes"
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Ajustes da vitrine
        </Link>
      </div>

      {v.erro && <ErrorMessage message={v.erro} />}

      {v.config.ativa ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          A loja está no ar: os clientes veem o que está como <strong>No site</strong>, <strong>Reservado</strong> e{' '}
          {v.config.mostrar_vendidos ? <strong>Vendido</strong> : 'nada vendido (os vendidos estão escondidos)'}.
        </p>
      ) : (
        <p className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600">
          A vitrine está <strong>escondida</strong>: nenhum cliente vê nada ainda. Arrume os aparelhos com calma; quando
          quiser lançar, ligue em Ajustes da vitrine.
        </p>
      )}

      {p && p.pendencias.length > 0 && (
        <Card>
          <CardLabel>Não entraram na vitrine sozinhos</CardLabel>
          <ul className="space-y-1.5 text-sm text-slate-700">
            {p.pendencias.map((x) => (
              <li key={x.aparelho_id}>
                <strong className="font-semibold">{x.nome ?? 'Aparelho'}</strong>: {x.motivo}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-slate-500">Corrija o cadastro no Estoque (modelo, capacidade ou condição) e ele entra aqui.</p>
        </Card>
      )}

      <div className="flex rounded-lg border border-slate-200 bg-white p-1 text-sm font-semibold" role="tablist">
        {(
          [
            ['publicar', `Para publicar (${grupos.publicar.length})`],
            ['site', `No site (${grupos.site.length})`],
            ['vendidos', `Vendidos (${grupos.vendidos.length})`],
          ] as [Filtro, string][]
        ).map(([chave, rotulo]) => (
          <button
            key={chave}
            type="button"
            role="tab"
            aria-selected={filtro === chave}
            onClick={() => setFiltro(chave)}
            className={`flex-1 rounded-md px-1 py-1.5 text-center text-xs transition-colors sm:text-sm ${
              filtro === chave ? 'bg-brand text-white' : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            {rotulo}
          </button>
        ))}
      </div>

      {lista.length === 0 && (
        <p className="py-8 text-center text-sm text-slate-400">
          {filtro === 'publicar'
            ? 'Nada esperando para publicar. Aparelho que entra no estoque aparece aqui sozinho.'
            : filtro === 'site'
              ? 'Nenhum aparelho publicado ainda.'
              : 'Nenhum aparelho vendido pela vitrine ainda.'}
        </p>
      )}

      <ul className="space-y-3">
        {lista.map((a) => (
          <ItemVitrine
            key={a.id}
            a={a}
            nomeModelo={p?.modelos.get(a.modelo_slug)?.nome ?? a.modelo_slug}
            capa={capa.get(a.id) ?? null}
            qtdFotos={fotosPorAparelho.get(a.id) ?? 0}
            custo={(() => {
              const e = p?.estoque.get(a.aparelho_id)
              return e ? custoTotalAparelho(e).toNumber() : null
            })()}
          />
        ))}
      </ul>

      {p && (
        <Card>
          <CardLabel>Números da vitrine</CardLabel>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <Numero rotulo="Visitas em 7 dias" valor={p.numeros.visitas7} />
            <Numero rotulo="Cliques no WhatsApp em 7 dias" valor={p.numeros.whatsapp7} />
            <Numero rotulo="Visitas em 30 dias" valor={p.numeros.visitas30} />
            <Numero rotulo="Cliques no WhatsApp em 30 dias" valor={p.numeros.whatsapp30} />
          </div>
        </Card>
      )}

      {p && (
        <Avisos
          pendentes={avisosPendentes}
          totalFeitos={p.avisos.length - avisosPendentes.length}
          nomeModelo={(s) => p.modelos.get(s)?.nome ?? s}
          aoMudar={v.recarregar}
        />
      )}
    </div>
  )
}

function Numero({ rotulo, valor }: { rotulo: string; valor: number }) {
  return (
    <div className="rounded-lg bg-slate-50 px-3 py-2">
      <p className="text-xl font-bold text-slate-900 tabular-nums">{valor}</p>
      <p className="text-xs text-slate-500">{rotulo}</p>
    </div>
  )
}

function ItemVitrine({
  a,
  nomeModelo,
  capa,
  qtdFotos,
  custo,
}: {
  a: VitrineAparelho
  nomeModelo: string
  capa: string | null
  qtdFotos: number
  custo: number | null
}) {
  const falta = a.status === 'rascunho' ? faltaParaPublicar(a, qtdFotos) : []
  const lucro = a.preco_centavos !== null && custo !== null ? a.preco_centavos - Math.round(custo * 100) : null
  return (
    <li>
      <Link
        to={`/estoque/vitrine/${a.id}`}
        className="flex gap-3 rounded-xl border border-slate-200/70 bg-white p-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors hover:border-slate-300"
      >
        <div className="h-20 w-16 shrink-0 overflow-hidden rounded-lg bg-slate-100">
          {capa ? (
            <img src={capa} alt="" className="h-full w-full object-cover" loading="lazy" />
          ) : (
            <span className="flex h-full items-center justify-center text-[10px] text-slate-400">sem foto</span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-sm font-semibold text-slate-900">
              <span className="mr-1.5 text-slate-400">{a.codigo}</span>
              {nomeModelo} {rotuloCapacidade(a.capacidade_gb)}
            </p>
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${COR_STATUS[a.status]}`}>
              {ROTULO_STATUS[a.status]}
            </span>
          </div>
          <p className="text-xs text-slate-500">
            {a.cor}
            {a.condicao === 'lacrado' ? ' · lacrado' : a.bateria_saude ? ` · bateria ${a.bateria_saude}%` : ''}
            {` · ${qtdFotos} foto${qtdFotos === 1 ? '' : 's'}`}
          </p>
          <p className="mt-1 text-sm font-semibold text-slate-900">
            {a.preco_centavos !== null ? formatarCentavos(a.preco_centavos) : <span className="text-slate-400">sem preço</span>}
            {lucro !== null && (
              <span className={`ml-2 text-xs font-medium ${lucro < 0 ? 'text-loss' : 'text-slate-500'}`}>
                lucro {formatarCentavos(lucro)}
              </span>
            )}
          </p>
          {falta.length > 0 && <p className="mt-1 text-xs text-amber-700">Falta: {falta.join(', ')}</p>}
        </div>
      </Link>
    </li>
  )
}

function Avisos({
  pendentes,
  totalFeitos,
  nomeModelo,
  aoMudar,
}: {
  pendentes: VitrineAviso[]
  totalFeitos: number
  nomeModelo: (slug: string) => string
  aoMudar: () => Promise<void>
}) {
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  async function avisei(id: string) {
    setOcupado(id)
    setErro(null)
    const r = await marcarAvisado(id, true)
    setOcupado(null)
    if (r.erro) setErro(r.erro)
    else await aoMudar()
  }

  return (
    <Card>
      <CardLabel>Clientes esperando um modelo</CardLabel>
      {erro && <ErrorMessage message={erro} />}
      {pendentes.length === 0 ? (
        <p className="text-sm text-slate-500">
          Ninguém esperando agora.{totalFeitos > 0 && ` ${totalFeitos} já avisado${totalFeitos === 1 ? '' : 's'}.`}
        </p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {pendentes.map((x) => {
            const oque = [x.modelo_slug ? nomeModelo(x.modelo_slug) : x.linha, x.capacidade_gb ? rotuloCapacidade(x.capacidade_gb) : null]
              .filter(Boolean)
              .join(' ')
            return (
              <li key={x.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0 text-sm">
                  <p className="font-semibold text-slate-900">{x.nome}</p>
                  <p className="text-xs text-slate-500">
                    Quer {oque || 'um iPhone'} · desde {new Date(x.criado_em).toLocaleDateString('pt-BR')}
                  </p>
                  {x.observacao && <p className="text-xs text-slate-500">“{x.observacao}”</p>}
                </div>
                <div className="flex shrink-0 gap-2">
                  <a
                    href={`https://wa.me/${x.whatsapp}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-9 items-center rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    WhatsApp
                  </a>
                  <Button size="sm" variant="primary" disabled={ocupado === x.id} onClick={() => avisei(x.id)}>
                    Já avisei
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

function SemVitrine() {
  return (
    <Card>
      <CardLabel>Vitrine da loja</CardLabel>
      <p className="text-sm text-slate-600">A vitrine desta loja ainda não foi ligada. Só o dono da loja liga.</p>
    </Card>
  )
}

function LigarVitrine({ nomeLoja, aoLigar }: { nomeLoja: string | null; aoLigar: () => Promise<void> }) {
  const sugestao = (nomeLoja ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  const [nome, setNome] = useState(nomeLoja ?? '')
  const [slug, setSlug] = useState(sugestao)
  const [cidade, setCidade] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function ligar() {
    setErro(null)
    if (nome.trim().length < 2) return setErro('Escreva o nome que o cliente vai ver.')
    if (!slugValido(slug)) return setErro('O endereço precisa ter de 3 a 40 letras minúsculas, números ou hífen.')
    setOcupado(true)
    const r = await ligarVitrine(slug, nome.trim(), cidade.trim())
    setOcupado(false)
    if (r.erro) setErro(r.erro.includes('Já existe') ? 'Esse endereço já é de outra loja. Escolha outro.' : r.erro)
    else await aoLigar()
  }

  return (
    <Card>
      <CardLabel>Ligar a vitrine da loja</CardLabel>
      <p className="mb-3 text-sm text-slate-600">
        Os aparelhos em estoque viram rascunhos aqui. Nada aparece para o cliente até você publicar cada aparelho e ligar a
        loja em Ajustes.
      </p>
      <div className="space-y-3">
        <Field label="Nome que o cliente vê">
          <input className={inputClass} value={nome} maxLength={60} onChange={(e) => setNome(e.target.value)} />
        </Field>
        <Field label="Endereço da loja (só letras minúsculas, números e hífen)">
          <input className={inputClass} value={slug} maxLength={40} onChange={(e) => setSlug(e.target.value.toLowerCase())} />
        </Field>
        <Field label="Cidade">
          <input className={inputClass} value={cidade} maxLength={60} onChange={(e) => setCidade(e.target.value)} />
        </Field>
        {erro && <ErrorMessage message={erro} />}
        <Button variant="primary" fullWidth disabled={ocupado} onClick={ligar}>
          {ocupado ? 'Ligando…' : 'Ligar a vitrine'}
        </Button>
      </div>
    </Card>
  )
}
