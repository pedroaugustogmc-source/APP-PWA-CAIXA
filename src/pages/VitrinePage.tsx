import { enderecoPublico } from '../lib/enderecoPublico'
import { useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { LoadingSpinner } from '../components/LoadingSpinner'
import { ErrorMessage } from '../components/ErrorMessage'
import { Button } from '../components/Button'
import { Card, CardLabel } from '../components/Card'
import { Field, inputClass } from '../components/Field'
import { Modal } from '../components/Modal'
import { useVitrine } from '../hooks/useVitrine'
import {
  confirmarQueContinua,
  ligarVitrine,
  manterReserva,
  marcarAvisado,
  mudarPreco,
  salvarAparelhoVitrine,
  urlFoto,
  type VitrineAparelho,
} from '../lib/vitrineApi'
import { compararCodigo, faltaParaPublicar, rotuloCapacidade, slugValido, type StatusVitrine } from '../lib/vitrine'
import { custoTotalAparelho } from '../lib/calculations'
import { useConsignadosNaLoja } from '../hooks/useConsignacoes'
import { comissaoConsignado } from '../lib/consignacao'
import { avisosDeDesfecho, avisosNaTela, type AvisoDeDesfecho, type AvisoNaTela } from '../lib/avisosChegaram'
import { horasDesde, precisaConferir, tempoDesde, DIAS_PARA_CONFERIR } from '../loja/lib/datas'
import { DIAS_SUGERIR_BAIXA, DIAS_SUGERIR_MINIMO, sugestaoParaParado, type SugestaoPreco } from '../loja/lib/parados'
import { formatarReaisCurto } from '../loja/lib/dinheiro'
import { IconeAjustes, IconeCartao, IconeDocumento, IconeEscudo, IconeGrafico, IconeLixeira, IconePessoas, IconeSeta, IconeSino, IconeTroca } from '../loja/components/icones'
import { FERRAMENTAS_LOJA } from '../lib/ferramentasLoja'
import type { TipoPdf } from '../lib/vitrinePdf'
import { EscolherPrazoReserva, textoPrazoReserva } from '../components/PrazoReserva'

type Filtro = StatusVitrine | 'todos'

// Mesmas cores e nomes do painel antigo do site.
const ROTULO: Record<StatusVitrine, string> = {
  rascunho: 'Rascunho',
  disponivel: 'Disponível',
  reservado: 'Reservado',
  vendido: 'Vendido',
}
const COR_STATUS: Record<StatusVitrine, string> = {
  rascunho: 'bg-vitrine text-suave',
  disponivel: 'bg-ok/10 text-ok',
  reservado: 'bg-grafite text-creme',
  vendido: 'bg-terracota/10 text-alerta',
}

interface Mensagem {
  ok: boolean
  texto: string
}

interface ParaBaixar {
  a: VitrineAparelho
  nome: string
  atual: number
  sugerido: number
  lucro: number | null
}

export function VitrinePage() {
  const v = useVitrine(true, true)
  // Aparelhos de terceiros (consignação): o lucro é a comissão, não preço − custo.
  const consignados = useConsignadosNaLoja()
  const navigate = useNavigate()
  const [parametros] = useSearchParams()
  const [filtro, setFiltro] = useState<Filtro>(() => {
    const f = parametros.get('filtro')
    return f === 'rascunho' || f === 'disponivel' || f === 'reservado' || f === 'vendido' ? f : 'todos'
  })
  const [busca, setBusca] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [prazoPara, setPrazoPara] = useState<string | null>(null)
  const [mensagem, setMensagem] = useState<Mensagem | null>(null)
  const [baixando, setBaixando] = useState<ParaBaixar | null>(null)
  const [gerando, setGerando] = useState<string | null>(null)

  const p = v.painel
  const nomeModelo = (slug: string) => p?.modelos.get(slug)?.nome ?? slug
  const nome = (a: VitrineAparelho) => `${nomeModelo(a.modelo_slug)} ${rotuloCapacidade(a.capacidade_gb)} ${a.cor}`

  const custoCentavos = useMemo(() => {
    const m = new Map<string, number>()
    for (const a of p?.aparelhos ?? []) {
      const e = p?.estoque.get(a.aparelho_id)
      if (e && !consignados.has(a.aparelho_id)) m.set(a.id, Math.round(custoTotalAparelho(e).toNumber() * 100))
    }
    return m
  }, [p, consignados])

  function vendaDe(a: VitrineAparelho): { preco: number; lucro: number | null } | null {
    const itens = p?.estoque.get(a.aparelho_id)?.venda_itens ?? []
    const v = [...itens].sort((x, y) => y.created_at.localeCompare(x.created_at)).at(0)
    if (!v) return null
    const preco = Math.round(Number(v.preco_unitario) * 100)
    const custo = v.custo_unitario_snapshot !== null ? Math.round(Number(v.custo_unitario_snapshot) * 100) : (custoCentavos.get(a.id) ?? null)
    return { preco, lucro: custo !== null ? preco - custo : null }
  }

  const fotos = useMemo(() => {
    const qtd = new Map<string, number>()
    const capa = new Map<string, string>()
    for (const f of p?.fotos ?? []) {
      qtd.set(f.vitrine_aparelho_id, (qtd.get(f.vitrine_aparelho_id) ?? 0) + 1)
      if (!capa.has(f.vitrine_aparelho_id)) capa.set(f.vitrine_aparelho_id, urlFoto(f.caminho_miniatura))
    }
    return { qtd, capa }
  }, [p])

  if (v.carregando && !v.painel && !v.config) {
    return (
      <div>
        <LoadingSpinner />
      </div>
    )
  }

  if (!v.config) {
    return (
      <div>
        {v.erro && <ErrorMessage message={v.erro} />}
        {v.lojaId && (v.dono ? <LigarVitrine nomeLoja={v.nomeLoja} aoLigar={v.recarregar} /> : <SemVitrine />)}
      </div>
    )
  }

  const config = v.config
  const lucroMinimo = v.privado?.lucro_minimo_centavos ?? 25_000
  const aparelhos = p?.aparelhos ?? []
  const avisosPendentes = (p?.avisos ?? []).filter((a) => !a.avisado_em)
  const avisos = p ? avisosNaTela(avisosPendentes, p.aparelhos, (slug) => p.modelos.get(slug)?.linha, enderecoPublico()) : []
  const avisosQueChegaram = avisos.filter((x) => x.chegou)
  const desfechos = p
    ? avisosDeDesfecho(p.avisos, p.aparelhos, (slug) => p.modelos.get(slug)?.linha, nomeModelo, rotuloCapacidade)
    : []

  const porCodigo = (x: VitrineAparelho, y: VitrineAparelho) => compararCodigo(x.codigo, y.codigo)
  const reservasEsquecidas = aparelhos.filter((a) => a.status === 'reservado' && horasDesde(a.reservado_em) > 24).sort(porCodigo)
  const paraConferir = aparelhos.filter((a) => precisaConferir(a)).sort(porCodigo)
  const parados = aparelhos
    // Consignado tem prazo e mínimo do dono: o aviso dele é outro (Consignados e Avisos).
    .filter((a) => !consignados.has(a.aparelho_id))
    .flatMap((a) => {
      const s = sugestaoParaParado({ ...a, custo_centavos: custoCentavos.get(a.id) ?? null }, lucroMinimo)
      return s ? [{ a, s }] : []
    })
    .sort((x, y) => y.s.dias - x.s.dias || porCodigo(x.a, y.a)) satisfies { a: VitrineAparelho; s: SugestaoPreco }[]

  const termo = busca.trim().toLowerCase()
  const lista = aparelhos
    // Pedido do Pedro (24/12): vendido sai da lista na hora; fica só no filtro "Vendido".
    .filter((a) => (filtro === 'todos' ? a.status !== 'vendido' : a.status === filtro) && (!termo || `${a.codigo} ${nome(a)}`.toLowerCase().includes(termo)))
    .sort(porCodigo)
  const contagem = (s: StatusVitrine) => aparelhos.filter((a) => a.status === s).length

  async function executar(acao: () => Promise<{ erro: string | null; falta?: string[] }>, ok: string, confirmacao?: string) {
    if (confirmacao && !window.confirm(confirmacao)) return
    setOcupado(true)
    setMensagem(null)
    const r = await acao()
    setOcupado(false)
    if (r.erro) setMensagem({ ok: false, texto: r.falta?.length ? `${r.erro} Falta: ${r.falta.join(', ')}.` : r.erro })
    else {
      setMensagem({ ok: true, texto: ok })
      await v.recarregar()
    }
  }

  function publicar(a: VitrineAparelho) {
    const falta = faltaParaPublicar(a, fotos.qtd.get(a.id) ?? 0)
    if (falta.length) {
      navigate(`/estoque/vitrine/${a.id}`)
      return
    }
    void executar(() => salvarAparelhoVitrine(a.id, { status: 'disponivel' }), `${a.codigo} publicado: já aparece na loja.`)
  }

  // Venda de verdade sai pela tela de venda: assim entra no caixa, no lucro do mês e no estoque.
  function vender(a: VitrineAparelho) {
    navigate('/vendas/nova', { state: { aparelhoId: a.aparelho_id } })
  }

  async function baixarPdf(tipo: TipoPdf) {
    if (!p) return
    setGerando(tipo)
    setMensagem(null)
    try {
      const { gerarPdfVitrine, nomeDoArquivo } = await import('../lib/vitrinePdf')
      const itens = aparelhos.map((a) => ({
        aparelho: a,
        nomeModelo: nomeModelo(a.modelo_slug),
        capa: fotos.capa.get(a.id) ?? null,
        custoCentavos: tipo === 'interno' ? (custoCentavos.get(a.id) ?? null) : null,
        entrouEm: p.estoque.get(a.aparelho_id)?.data_compra ?? null,
      }))
      const blob = await gerarPdfVitrine(itens, { instagram: config.instagram, cidade: config.cidade, taxasBp: config.taxas_bp ?? [] }, tipo, '/marca/simbolo.png')
      entregarArquivo(blob, nomeDoArquivo(tipo))
    } catch {
      setMensagem({ ok: false, texto: 'Não consegui montar o PDF. Confira a internet e tente de novo.' })
    } finally {
      setGerando(null)
    }
  }


  return (
    <div className="space-y-6">

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-grafite">Loja</h2>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/estoque/vitrine/nota-fiscal"
            className="inline-flex h-12 items-center justify-center whitespace-nowrap rounded-full border border-linha-forte bg-papel px-5 text-[15px] font-medium text-grafite hover:border-grafite"
          >
            Nota fiscal
          </Link>
          <Link
            to="/estoque/vitrine/novo"
            className="inline-flex h-12 items-center justify-center whitespace-nowrap rounded-full bg-grafite px-5 text-[15px] font-medium text-creme hover:bg-brand-hover"
          >
            Cadastrar aparelho
          </Link>
        </div>
      </div>

      {mensagem && (
        <p
          role="status"
          className={`rounded-2xl border px-4 py-3 text-[14.5px] ${mensagem.ok ? 'border-ok/30 bg-ok/5 text-ok' : 'border-alerta/30 bg-alerta/5 text-alerta'}`}
        >
          {mensagem.texto}
        </p>
      )}
      {v.erro && <ErrorMessage message={v.erro} />}

      {config.ativa ? (
        <p className="rounded-2xl border border-ok/30 bg-ok/5 px-4 py-3 text-[14.5px] text-ok">
          A loja está no ar: os clientes veem o que está <strong className="font-semibold">Disponível</strong>, <strong className="font-semibold">Reservado</strong> e{' '}
          {config.mostrar_vendidos ? <strong className="font-semibold">Vendido</strong> : 'nada vendido (os vendidos estão escondidos)'}.
        </p>
      ) : (
        <p className="rounded-2xl border border-linha bg-papel px-4 py-3 text-[14.5px] text-suave">
          A loja está <strong className="font-semibold text-grafite">escondida</strong>: nenhum cliente vê nada ainda. Arrume os aparelhos com calma; quando quiser lançar, ligue em Configurações.
        </p>
      )}


      {avisosQueChegaram.length > 0 && (
        <a href="#avisos" className="block rounded-3xl border border-ok/30 bg-ok/5 p-5 hover:border-ok/60">
          <p className="text-[15px] font-medium text-ok">
            {avisosQueChegaram.length === 1
              ? `${avisosQueChegaram[0]!.pedido.nome.split(' ')[0]} está esperando um aparelho que você tem agora.`
              : `${avisosQueChegaram.length} clientes estão esperando aparelhos que você tem agora.`}
          </p>
          <p className="mt-1 text-[14px] text-ok">Toque para ver e chamar no WhatsApp com a mensagem pronta.</p>
        </a>
      )}


      {p && p.pendencias.length > 0 && (
        <section className="rounded-3xl border border-alerta/30 bg-papel p-5">
          <h3 className="text-[16px] font-medium text-alerta">Não entraram na loja sozinhos</h3>
          <ul className="mt-2 space-y-1.5 text-[14.5px] text-grafite">
            {p.pendencias.map((x) => (
              <li key={x.aparelho_id}>
                <strong className="font-medium">{x.nome ?? 'Aparelho'}</strong>: {x.motivo}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[13.5px] text-suave">Corrija o cadastro no Estoque (modelo, capacidade ou condição) e ele entra aqui.</p>
        </section>
      )}

      {reservasEsquecidas.length > 0 && (
        <section className="rounded-3xl border border-alerta/30 bg-papel p-5">
          <h3 className="text-[16px] font-medium text-alerta">Reserva esquecida (mais de 24 horas)</h3>
          <ul className="mt-3 space-y-3">
            {reservasEsquecidas.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3">
                <span className="min-w-0 basis-full text-[14.5px] text-grafite sm:basis-0 sm:flex-1">
                  <strong className="font-medium">{a.codigo}</strong> {nome(a)} · reservado {tempoDesde(a.reservado_em)}
                </span>
                <div className="flex flex-wrap gap-2">
                  <BotaoPequeno disabled={ocupado} onClick={() => void executar(() => salvarAparelhoVitrine(a.id, { status: 'disponivel' }), `${a.codigo} voltou para disponível.`)}>
                    Voltar para disponível
                  </BotaoPequeno>
                  <BotaoPequeno disabled={ocupado} onClick={() => vender(a)}>
                    Vendido
                  </BotaoPequeno>
                  <BotaoPequeno disabled={ocupado} onClick={() => void executar(() => manterReserva(a.id), `Reserva do ${a.codigo} mantida por mais 24 horas.`)}>
                    Manter reservado
                  </BotaoPequeno>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {parados.length > 0 && (
        <section className="rounded-3xl border border-linha bg-papel p-5" aria-labelledby="parados">
          <h3 id="parados" className="text-[16px] font-medium text-grafite">
            Parados no site: sugestão de preço
          </h3>
          <p className="mt-0.5 text-[13.5px] text-suave">
            {`Só você vê. Com ${DIAS_SUGERIR_BAIXA} dias no site, 5% a menos; com ${DIAS_SUGERIR_MINIMO}, 10% a menos. Para no preço mínimo (custo mais ${formatarReaisCurto(lucroMinimo)} de lucro). Se o lucro já está abaixo disso, segue em porcentagem, mas nunca abaixo do que você pagou.`}
          </p>
          <ul className="mt-3 space-y-4">
            {parados.map(({ a, s }) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3">
                <div className="min-w-0 basis-full text-[14.5px] text-grafite sm:basis-0 sm:flex-1">
                  <p>
                    <strong className="font-medium">{a.codigo}</strong> {nome(a)}
                    <span className={`ml-2 inline-block rounded-full px-2 py-0.5 text-[12px] font-medium ${s.etapa === 2 ? 'bg-terracota/10 text-alerta' : 'bg-vitrine text-suave'}`}>
                      {s.dias} dias no site
                    </span>
                  </p>
                  {s.sugerido !== null ? (
                    <p className="mt-0.5 text-[13.5px] text-suave">
                      Está {formatarReaisCurto(s.atual)}. Sugestão: <strong className="font-medium text-grafite">{formatarReaisCurto(s.sugerido)}</strong>
                      {s.lucro !== null ? ` (lucro ${formatarReaisCurto(s.lucro)}${s.lucro < lucroMinimo ? ', abaixo do mínimo' : ''})` : '. Cadastre o custo no estoque para ver o lucro.'}
                    </p>
                  ) : (
                    <p className="mt-0.5 text-[13.5px] text-suave">
                      {`Está ${formatarReaisCurto(s.atual)}, ${s.lucro !== null && s.lucro < 0 ? 'abaixo do' : 'no'} que você pagou. Baixar mais daria prejuízo: refaça as fotos e o vídeo e divulgue de novo.`}
                    </p>
                  )}
                </div>
                <div className="flex gap-2">
                  {s.sugerido !== null && (
                    <BotaoPequeno disabled={ocupado} onClick={() => setBaixando({ a, nome: nome(a), atual: s.atual, sugerido: s.sugerido!, lucro: s.lucro })}>
                      Baixar para {formatarReaisCurto(s.sugerido)}
                    </BotaoPequeno>
                  )}
                  <LinkPequeno to={`/estoque/vitrine/${a.id}`}>{s.sugerido !== null ? 'Outro preço' : 'Editar'}</LinkPequeno>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {paraConferir.length > 0 && (
        <section className="rounded-3xl border border-linha bg-papel p-5">
          <h3 className="text-[16px] font-medium text-grafite">Confira se continuam com você</h3>
          <p className="mt-0.5 text-[13.5px] text-suave">{`Disponíveis no site e não conferidos há mais de ${DIAS_PARA_CONFERIR} dias.`}</p>
          <ul className="mt-3 space-y-3">
            {paraConferir.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3">
                <span className="min-w-0 basis-full text-[14.5px] text-grafite sm:basis-0 sm:flex-1">
                  <strong className="font-medium">{a.codigo}</strong> {nome(a)} · conferido {tempoDesde(a.conferido_em)}
                </span>
                <div className="flex gap-2">
                  <BotaoPequeno disabled={ocupado} onClick={() => void executar(() => confirmarQueContinua(a.id), `Anotado: o ${a.codigo} continua com você.`)}>
                    Continua comigo
                  </BotaoPequeno>
                  <BotaoPequeno disabled={ocupado} onClick={() => vender(a)}>
                    Vendido
                  </BotaoPequeno>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="space-y-3">
        <input
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar por código ou modelo"
          aria-label="Buscar aparelho"
          className="block h-12 w-full rounded-xl border border-linha-forte bg-papel px-4 text-[16px] text-grafite placeholder:text-suave/70 focus:border-grafite focus:outline-none"
        />
        <div className="sem-barra -mx-1 flex gap-2 overflow-x-auto px-1" role="group" aria-label="Filtrar por situação">
          {(['todos', 'disponivel', 'reservado', 'rascunho', 'vendido'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setFiltro(s)}
              aria-pressed={filtro === s}
              className={`h-9 shrink-0 rounded-full px-3.5 text-[14px] ${filtro === s ? 'bg-grafite text-creme' : 'border border-linha bg-papel text-grafite'}`}
            >
              {s === 'todos' ? `Todos (${aparelhos.length - contagem('vendido')})` : `${ROTULO[s]} (${contagem(s)})`}
            </button>
          ))}
        </div>
      </div>

      {lista.length === 0 ? (
        <p className="rounded-3xl border border-linha bg-papel px-5 py-8 text-center text-[14.5px] text-suave">
          {aparelhos.length === 0
            ? 'Nenhum aparelho na loja ainda. Todo aparelho cadastrado no estoque entra aqui sozinho, como rascunho.'
            : 'Nenhum aparelho com esse filtro.'}
        </p>
      ) : (
        <ul className="divide-y divide-linha overflow-hidden rounded-3xl border border-linha bg-papel">
          {lista.map((a) => {
            const custo = custoCentavos.get(a.id) ?? null
            const regraConsignado = consignados.get(a.aparelho_id) ?? null
            const lucro = regraConsignado
              ? a.preco_centavos !== null
                ? Math.round(comissaoConsignado(a.preco_centavos / 100, regraConsignado) * 100)
                : null
              : a.preco_centavos !== null && custo !== null
                ? a.preco_centavos - custo
                : null
            // Vendido: lucro de verdade, da venda registrada (preço cobrado menos o custo do momento da venda).
            const venda = a.status === 'vendido' ? vendaDe(a) : null
            const qtd = fotos.qtd.get(a.id) ?? 0
            const capa = fotos.capa.get(a.id)
            const falta = a.status === 'rascunho' ? faltaParaPublicar(a, qtd) : []
            return (
              <li key={a.id} className="p-4">
                <Link to={`/estoque/vitrine/${a.id}`} className="flex gap-3.5">
                  <div className="size-16 shrink-0 overflow-hidden rounded-xl bg-vitrine">
                    {capa && <img src={capa} alt="" className="h-full w-full object-cover" loading="lazy" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2">
                      <span className={`rounded-full px-2 py-0.5 text-[12px] font-medium ${COR_STATUS[a.status]}`}>{ROTULO[a.status]}</span>
                      <span className="text-[13px] text-suave">{a.codigo}</span>
                      {regraConsignado && <span className="rounded-full bg-vitrine px-2 py-0.5 text-[12px] font-medium text-suave">consignado</span>}
                    </p>
                    <p className="mt-1 truncate text-[15.5px] font-medium text-grafite">{nome(a)}</p>
                    <p className="text-[13.5px] text-suave">
                      {a.preco_centavos !== null ? formatarReaisCurto(a.preco_centavos) : 'sem preço'}
                      {lucro !== null && a.status !== 'vendido' && (
                        <span className={lucro < 0 ? 'text-alerta' : ''}>{regraConsignado ? ` · comissão ${formatarReaisCurto(lucro)}` : lucro < 0 ? ` · prejuízo ${formatarReaisCurto(-lucro)}` : ` · lucro ${formatarReaisCurto(lucro)}`}</span>
                      )}
                      {venda && (
                        <span className={venda.lucro !== null && venda.lucro < 0 ? 'text-alerta' : ''}>
                          {` · vendido por ${formatarReaisCurto(venda.preco)}`}
                          {venda.lucro !== null && (venda.lucro < 0 ? ` · prejuízo ${formatarReaisCurto(-venda.lucro)}` : ` · lucro ${formatarReaisCurto(venda.lucro)}`)}
                        </span>
                      )}
                      {` · ${qtd} foto${qtd === 1 ? '' : 's'}`}
                    </p>
                    {falta.length > 0 && (
                      <p className="mt-0.5 text-[13px] text-alerta">
                        Ficha incompleta · {falta.length === 1 ? 'falta 1 item' : `faltam ${falta.length} itens`}
                      </p>
                    )}
                  </div>
                </Link>
                <div className="mt-3 flex flex-wrap gap-2 pl-[4.875rem]">
                  {a.status === 'rascunho' && (
                    <BotaoPequeno disabled={ocupado} onClick={() => publicar(a)}>
                      {falta.length ? 'Completar e publicar' : 'Publicar'}
                    </BotaoPequeno>
                  )}
                  {a.status === 'reservado' && (
                    <BotaoPequeno disabled={ocupado} onClick={() => void executar(() => salvarAparelhoVitrine(a.id, { status: 'disponivel' }), `${a.codigo} voltou para disponível.`)}>
                      Disponível
                    </BotaoPequeno>
                  )}
                  {a.status === 'disponivel' && (
                    <BotaoPequeno disabled={ocupado} onClick={() => setPrazoPara(prazoPara === a.id ? null : a.id)}>
                      Reservado
                    </BotaoPequeno>
                  )}
                  {(a.status === 'disponivel' || a.status === 'reservado') && (
                    <BotaoPequeno disabled={ocupado} onClick={() => vender(a)}>
                      Vendido
                    </BotaoPequeno>
                  )}
                  <LinkPequeno to={`/estoque/vitrine/${a.id}`} sublinhado>
                    Editar
                  </LinkPequeno>
                </div>
                {a.status === 'disponivel' && prazoPara === a.id && (
                  <div className="pl-[4.875rem]">
                    <EscolherPrazoReserva
                      ocupado={ocupado}
                      aoCancelar={() => setPrazoPara(null)}
                      aoEscolher={(iso) => void executar(() => salvarAparelhoVitrine(a.id, { status: 'reservado', reserva_ate: iso }), `${a.codigo} reservado.`).then(() => setPrazoPara(null))}
                    />
                  </div>
                )}
                {a.status === 'reservado' && textoPrazoReserva(a.reserva_ate) && (
                  <p className="mt-1.5 pl-[4.875rem] text-[12.5px] text-suave" data-reserva-ate>
                    {textoPrazoReserva(a.reserva_ate)}
                  </p>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {desfechos.length > 0 && <AvisarDesfecho itens={desfechos} />}

      {p && (
        <div id="avisos" className="scroll-mt-20">
          <Avisos pendentes={avisos} totalFeitos={p.avisos.length - avisosPendentes.length} nomeModelo={nomeModelo} aoMudar={v.recarregar} />
        </div>
      )}

      <section aria-labelledby="atalhos">
        <h3 id="atalhos" className="mb-3 text-[13px] font-medium uppercase tracking-[0.12em] text-suave">
          Mais
        </h3>
        <div className="divide-y divide-linha overflow-hidden rounded-3xl border border-linha bg-papel">
          <Atalho
            href="#avisos"
            icone={<IconeSino />}
            titulo="Pedidos de aviso"
            descricao="Clientes esperando um modelo chegar"
            extra={
              avisosPendentes.length > 0 ? (
                <span className="grid min-w-6 place-items-center rounded-full bg-grafite px-1.5 py-0.5 text-[12px] font-medium text-creme">{avisosPendentes.length}</span>
              ) : null
            }
          />
          <Atalho to="/estoque/vitrine/sistema" icone={<IconeTroca />} titulo="Sistema PHONEITZ" descricao="Estoque ligado direto: muda aqui na hora" />
          <Atalho to="/estoque/vitrine/numeros" icone={<IconeGrafico />} titulo="Números da loja" descricao="Visitas e toques em contato, por aparelho" />
          <Atalho to="/estoque/vitrine/ajustes#precos-mercado" icone={<IconeGrafico />} titulo="Preços de mercado" descricao="Tabela Semanal, semana a semana, e o que mudou" />
          <Atalho to="/estoque/vitrine/ajustes" icone={<IconeAjustes />} titulo="Configurações" descricao="Contato, taxas do cartão e textos da loja" />
          <Atalho to="/estoque/vitrine/parcelas" icone={<IconeCartao />} titulo={FERRAMENTAS_LOJA.parcelas.titulo} descricao={FERRAMENTAS_LOJA.parcelas.descricao} />
          <Atalho to="/estoque/vitrine/imei" icone={<IconeEscudo />} titulo={FERRAMENTAS_LOJA.imei.titulo} descricao={FERRAMENTAS_LOJA.imei.descricao} />
          <Atalho to="/estoque/vitrine/depreciacao" icone={<IconeTroca />} titulo={FERRAMENTAS_LOJA.depreciacao.titulo} descricao={FERRAMENTAS_LOJA.depreciacao.descricao} />
          <Atalho to="/estoque/vitrine/membros" icone={<IconePessoas />} titulo={FERRAMENTAS_LOJA.membros.titulo} descricao={FERRAMENTAS_LOJA.membros.descricao} />
          <Atalho
            onClick={() => void baixarPdf('interno')}
            icone={<IconeDocumento />}
            titulo={gerando === 'interno' ? 'Montando o PDF…' : 'Estoque em PDF'}
            descricao="Completo, com custo e lucro. Só para você"
          />
          <Atalho
            onClick={() => void baixarPdf('clientes')}
            icone={<IconeDocumento />}
            titulo={gerando === 'clientes' ? 'Montando o PDF…' : 'Lista para clientes em PDF'}
            descricao="Só o que está à venda, com preço e parcelas"
          />
          <Atalho to="/estoque/vitrine/lixeira" icone={<IconeLixeira />} titulo="Lixeira" descricao="Dá para restaurar por 30 dias" />
        </div>
      </section>


      {baixando && (
        <Modal title="Baixar o preço" onClose={() => setBaixando(null)}>
          <div className="space-y-4">
            <p className="text-[14.5px] text-suave">
              <span className="font-medium text-grafite">{baixando.a.codigo}</span> · {baixando.nome}
            </p>
            <p className="text-[17px] leading-snug text-grafite">
              Tem certeza que quer baixar de <span className="font-medium">{formatarReaisCurto(baixando.atual)}</span> para{' '}
              <span className="font-semibold text-terracota">{formatarReaisCurto(baixando.sugerido)}</span>?
            </p>
            <div className="rounded-xl bg-vitrine px-3.5 py-3 text-[14px] leading-relaxed text-grafite">
              <p>O preço muda na loja na hora.</p>
              <p className="mt-1">
                O anúncio passa a mostrar: <span className="text-suave line-through">{formatarReaisCurto(baixando.atual)}</span>{' '}
                <span className="font-medium text-terracota">{formatarReaisCurto(baixando.sugerido)}</span>
              </p>
              {baixando.lucro !== null && (
                <p className={`mt-1 ${baixando.lucro < lucroMinimo ? 'text-alerta' : ''}`}>
                  Seu lucro fica em {formatarReaisCurto(baixando.lucro)}
                  {baixando.lucro < lucroMinimo ? `, abaixo do mínimo de ${formatarReaisCurto(lucroMinimo)}.` : '.'}
                </p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button onClick={() => setBaixando(null)} disabled={ocupado}>
                Não, voltar
              </Button>
              <Button
                variant="primary"
                disabled={ocupado}
                onClick={() => {
                  const alvo = baixando
                  setBaixando(null)
                  void executar(() => mudarPreco(alvo.a.id, alvo.sugerido), `Preço do ${alvo.a.codigo} baixado para ${formatarReaisCurto(alvo.sugerido)}.`)
                }}
              >
                {ocupado ? 'Baixando…' : 'Sim, baixar'}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}

/** Entrega um arquivo feito no celular: no iPhone abre o compartilhar (salvar, mandar no WhatsApp); no computador baixa. */
function entregarArquivo(blob: Blob, nomeArquivo: string) {
  const arquivo = new File([blob], nomeArquivo, { type: blob.type })
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean }
  if (nav.canShare?.({ files: [arquivo] }) && /iPhone|iPad|Android/i.test(navigator.userAgent)) {
    nav.share({ files: [arquivo], title: nomeArquivo }).catch(() => undefined)
    return
  }
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = nomeArquivo
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

function BotaoPequeno({ children, onClick, disabled }: { children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex h-9 items-center rounded-full border border-linha-forte bg-papel px-3.5 text-[13.5px] font-medium text-grafite hover:border-grafite disabled:opacity-50"
    >
      {children}
    </button>
  )
}

function LinkPequeno({ to, children, sublinhado }: { to: string; children: ReactNode; sublinhado?: boolean }) {
  return sublinhado ? (
    <Link to={to} className="inline-flex h-9 items-center px-2 text-[13.5px] font-medium text-grafite underline decoration-grafite underline-offset-4">
      {children}
    </Link>
  ) : (
    <Link to={to} className="inline-flex h-9 items-center rounded-full border border-linha-forte bg-papel px-3.5 text-[13.5px] font-medium text-grafite hover:border-grafite">
      {children}
    </Link>
  )
}

const CLASSE_ATALHO = 'flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-vitrine/60 focus-visible:bg-vitrine/60'

function Atalho({
  to,
  href,
  onClick,
  icone,
  titulo,
  descricao,
  extra,
}: {
  to?: string
  href?: string
  onClick?: () => void
  icone: ReactNode
  titulo: string
  descricao: string
  extra?: ReactNode
}) {
  const conteudo = (
    <>
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-vitrine text-grafite">{icone}</span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-[15.5px] font-medium text-grafite">
          {titulo}
          {extra}
        </span>
        <span className="block text-[13.5px] leading-snug text-suave">{descricao}</span>
      </span>
      <IconeSeta className="size-4 shrink-0 text-suave" />
    </>
  )
  if (to)
    return (
      <Link to={to} className={CLASSE_ATALHO}>
        {conteudo}
      </Link>
    )
  if (href)
    return (
      <a href={href} className={CLASSE_ATALHO}>
        {conteudo}
      </a>
    )
  return (
    <button type="button" onClick={onClick} className={CLASSE_ATALHO}>
      {conteudo}
    </button>
  )
}

function Avisos({
  pendentes,
  totalFeitos,
  nomeModelo,
  aoMudar,
}: {
  pendentes: AvisoNaTela[]
  totalFeitos: number
  nomeModelo: (slug: string) => string
  aoMudar: () => Promise<void>
}) {
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const chegaram = pendentes.filter((x) => x.chegou).length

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
      {chegaram > 0 && (
        <p className="mb-2 rounded-2xl bg-profit/10 px-3 py-2 text-sm font-medium text-profit">
          Chegou o que {chegaram === 1 ? '1 cliente pediu' : `${chegaram} clientes pediram`}. Toque em Avisar: a mensagem já vai com o link do aparelho.
        </p>
      )}
      {erro && <ErrorMessage message={erro} />}
      {pendentes.length === 0 ? (
        <p className="text-sm text-slate-500">
          Ninguém esperando agora.{totalFeitos > 0 && ` ${totalFeitos} já avisado${totalFeitos === 1 ? '' : 's'}.`}
        </p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {pendentes.map(({ pedido: x, chegou, link }) => {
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
                  {chegou && (
                    <p className="text-xs font-semibold text-profit">
                      Chegou: {chegou.codigo} {nomeModelo(chegou.modelo_slug)} {rotuloCapacidade(chegou.capacidade_gb)} {chegou.cor}
                    </p>
                  )}
                  {x.observacao && <p className="text-xs text-slate-500">“{x.observacao}”</p>}
                </div>
                <div className="flex shrink-0 gap-2">
                  <a
                    href={link}
                    target="_blank"
                    rel="noreferrer"
                    className={`inline-flex min-h-9 items-center rounded-full px-3.5 text-[13px] font-medium ${
                      chegou ? 'bg-brand text-white hover:bg-brand-hover' : 'border border-slate-300 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {chegou ? 'Avisar' : 'WhatsApp'}
                  </a>
                  <Button size="sm" variant="secondary" disabled={ocupado === x.id} onClick={() => avisei(x.id)}>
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

const CHAVE_DESFECHO = 'phoneitz-desfecho-avisado'

function lerMandados(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(CHAVE_DESFECHO) ?? '[]') as string[])
  } catch {
    return new Set()
  }
}

/** Reservou ou vendeu: quem tinha sido avisado que o aparelho chegou recebe a notícia, com a mensagem pronta. */
function AvisarDesfecho({ itens }: { itens: AvisoDeDesfecho[] }) {
  const [mandados, setMandados] = useState<Set<string>>(() => lerMandados())
  const pendentes = itens.filter((i) => !mandados.has(i.chave))
  if (pendentes.length === 0) return null

  function marcar(chave: string) {
    const novo = new Set(mandados)
    novo.add(chave)
    setMandados(novo)
    try {
      localStorage.setItem(CHAVE_DESFECHO, JSON.stringify([...novo].slice(-500)))
    } catch {
      // sem armazenamento: some só até recarregar
    }
  }

  return (
    <Card>
      <CardLabel>Avisar que o aparelho já foi</CardLabel>
      <p className="mb-2 text-xs text-slate-500">Você avisou estas pessoas que o aparelho tinha chegado. Ele foi reservado ou vendido: mande a notícia, a mensagem já está pronta.</p>
      <ul className="divide-y divide-slate-100">
        {pendentes.map((i) => (
          <li key={i.chave} className="flex items-center justify-between gap-3 py-2.5">
            <div className="min-w-0 text-sm">
              <p className="font-semibold text-slate-900">{i.pedido.nome}</p>
              <p className="text-xs text-slate-500">
                {i.aparelho.codigo} · {i.aparelho.status === 'reservado' ? 'reservado' : 'vendido'}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <a
                href={i.link}
                target="_blank"
                rel="noreferrer"
                onClick={() => marcar(i.chave)}
                className="inline-flex min-h-9 items-center rounded-full bg-brand px-3 text-xs font-medium text-white hover:bg-brand-hover"
              >
                Avisar no WhatsApp
              </a>
              <Button size="sm" variant="secondary" onClick={() => marcar(i.chave)}>
                Já avisei
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function SemVitrine() {
  return (
    <Card>
      <CardLabel>Loja online</CardLabel>
      <p className="text-sm text-slate-600">A loja online ainda não foi ligada. Só o dono liga.</p>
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
      <CardLabel>Ligar a loja online</CardLabel>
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
          {ocupado ? 'Ligando…' : 'Ligar a loja online'}
        </Button>
      </div>
    </Card>
  )
}
