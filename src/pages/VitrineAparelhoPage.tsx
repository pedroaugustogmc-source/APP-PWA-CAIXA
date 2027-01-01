import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { LoadingSpinner } from '../components/LoadingSpinner'
import { ErrorMessage } from '../components/ErrorMessage'
import { Button } from '../components/Button'
import { EditorFotos, type FotoAjustada } from '../components/EditorFotos'
import { Card, CardLabel } from '../components/Card'
import { PrecoInteligenteCard } from '../components/PrecoInteligenteCard'
import { AssistenteDescontoCard } from '../components/AssistenteDescontoCard'
import { usePrecosMercado } from '../hooks/usePrecosMercado'
import { useConsignadosNaLoja, type RegraDoConsignado } from '../hooks/useConsignacoes'
import { lerSituacaoConferencias } from '../hooks/useConferenciaCompra'
import { souDonoDaLoja } from '../lib/donoDaLoja'
import { codigoConsignacao, comissaoConsignado, repasseConsignado } from '../lib/consignacao'
import { Field, inputClass } from '../components/Field'
import { useVitrine } from '../hooks/useVitrine'
import {
  apagarFoto,
  apagarVideo,
  enviarFoto,
  enviarVideo,
  type EtapaVideo,
  reordenarFotos,
  salvarAparelhoVitrine,
  mandarParaLixeira,
  urlFoto,
  type AtualizacaoAparelho,
  type VitrineAparelho,
  type VitrineFoto,
} from '../lib/vitrineApi'
import {
  centavosParaCampo,
  faltaParaPublicar,
  formatarCentavos,
  hojeNoBrasil,
  lerPecas,
  lerReais,
  rotuloCapacidade,
  ROTULO_ACOMPANHA,
  ESTADOS_ESCOLHA,
  ROTULO_ESTADO,
  ROTULO_PECA,
  ROTULO_PECA_STATUS,
  ROTULO_STATUS,
  type Acompanha,
  type Chip,
  type Estado,
  type Peca,
  type PecaNome,
  type PecaStatus,
  type StatusVitrine,
  type Versao,
} from '../lib/vitrine'
import { custoTotalAparelho } from '../lib/calculations'
import { entregarImagem, gerarStory } from '../lib/storyAnuncio'
import { maiorParcelamento } from '../loja/lib/dinheiro'
import { ModoApresentacao, type ConfigApresentacao } from '../components/ModoApresentacao'
import { copiarTexto } from '../lib/copiar'
import { modeloApple } from '../loja/lib/catalogo-apple'
import { EscolherPrazoReserva, textoPrazoReserva } from '../components/PrazoReserva'

const CAPACIDADES = [64, 128, 256, 512, 1024]

interface Formulario {
  modelo_slug: string
  capacidade_gb: number
  cor: string
  condicao: 'seminovo' | 'lacrado'
  versao: Versao | null
  chip: Chip | null
  estado: Estado | null
  detalhe_estado: string
  bateria_saude: string
  bateria_ciclos: string
  face_id_ok: boolean | null
  face_id_detalhe: string
  pecas: Peca[]
  foto_caixa_ok: boolean
  imei_consultado: boolean
  imei_consultado_em: string
  acompanha: Acompanha[]
  preco: string
}

function formularioDe(a: VitrineAparelho): Formulario {
  return {
    modelo_slug: a.modelo_slug,
    capacidade_gb: a.capacidade_gb,
    cor: a.cor === 'A conferir' ? '' : a.cor,
    condicao: a.condicao,
    versao: a.versao,
    chip: a.chip,
    estado: a.estado,
    detalhe_estado: a.detalhe_estado ?? '',
    bateria_saude: a.bateria_saude?.toString() ?? '',
    bateria_ciclos: a.bateria_ciclos?.toString() ?? '',
    face_id_ok: a.face_id_ok,
    face_id_detalhe: a.face_id_detalhe ?? '',
    pecas: lerPecas(a.pecas),
    foto_caixa_ok: a.foto_caixa_ok,
    imei_consultado: a.imei_consultado,
    imei_consultado_em: a.imei_consultado_em ?? '',
    acompanha: a.acompanha.filter((x): x is Acompanha => x in ROTULO_ACOMPANHA),
    preco: centavosParaCampo(a.preco_centavos),
  }
}

/** Converte o formulário no que vai para o banco. Devolve o erro de digitação, se houver. */
function paraBanco(f: Formulario): { dados: AtualizacaoAparelho; erro: string | null } {
  const inteiro = (t: string, min: number, max: number) => {
    if (!t.trim()) return null
    const n = Number(t)
    return Number.isInteger(n) && n >= min && n <= max ? n : NaN
  }
  const bateria = f.condicao === 'seminovo' ? inteiro(f.bateria_saude, 1, 100) : null
  const ciclos = f.condicao === 'seminovo' ? inteiro(f.bateria_ciclos, 0, 5000) : null
  const preco = f.preco.trim() ? lerReais(f.preco) : null
  if (Number.isNaN(bateria)) return { dados: {}, erro: 'Saúde da bateria: um número de 1 a 100.' }
  if (Number.isNaN(ciclos)) return { dados: {}, erro: 'Ciclos da bateria: um número de 0 a 5000.' }
  if (f.preco.trim() && (preco === null || preco < 1000)) return { dados: {}, erro: 'Preço com formato inválido. Escreva assim: 2.390 ou 2.390,50.' }
  if (f.cor.trim().length > 0 && f.cor.trim().length < 2) return { dados: {}, erro: 'Escreva a cor por extenso.' }
  const seminovo = f.condicao === 'seminovo'
  return {
    erro: null,
    dados: {
      modelo_slug: f.modelo_slug,
      capacidade_gb: f.capacidade_gb,
      cor: f.cor.trim() || 'A conferir',
      condicao: f.condicao,
      versao: f.versao,
      chip: f.chip,
      estado: seminovo ? f.estado : null,
      detalhe_estado: seminovo ? f.detalhe_estado.trim() || null : null,
      bateria_saude: bateria,
      bateria_ciclos: ciclos,
      face_id_ok: seminovo ? f.face_id_ok : null,
      face_id_detalhe: seminovo && f.face_id_ok === false ? f.face_id_detalhe.trim() || null : null,
      pecas: seminovo ? (f.pecas as unknown as AtualizacaoAparelho['pecas']) : [],
      foto_caixa_ok: !seminovo && f.foto_caixa_ok,
      imei_consultado: f.imei_consultado,
      imei_consultado_em: f.imei_consultado ? f.imei_consultado_em || null : null,
      acompanha: f.acompanha,
      preco_centavos: preco,
    },
  }
}

export function VitrineAparelhoPage() {
  const { id } = useParams<{ id: string }>()
  // Veio do "Cadastrar aparelho" da Loja: mostra que já está salvo como rascunho.
  const cadastrado = (useLocation().state as { cadastrado?: string } | null)?.cadastrado ?? null
  const v = useVitrine()
  const consignados = useConsignadosNaLoja()
  // Conferência da compra (0053): atalho só para o dono; para a equipe fica escondido.
  const [conferencias, setConferencias] = useState<Map<string, 'concluida' | 'aberta'> | null>(null)
  useEffect(() => {
    let vivo = true
    void (async () => {
      if (!(await souDonoDaLoja())) return
      const m = await lerSituacaoConferencias()
      if (vivo) setConferencias(m)
    })()
    return () => {
      vivo = false
    }
  }, [])
  const a = v.painel?.aparelhos.find((x) => x.id === id) ?? null
  const fotos = useMemo(() => (v.painel?.fotos ?? []).filter((f) => f.vitrine_aparelho_id === id), [v.painel, id])
  const [f, setF] = useState<Formulario | null>(null)
  const carregadoDe = useRef<string | null>(null)

  useEffect(() => {
    // Preenche o formulário uma vez por aparelho; recarregar fotos não apaga o que a pessoa está digitando.
    if (a && carregadoDe.current !== a.id) {
      carregadoDe.current = a.id
      setF(formularioDe(a))
    }
  }, [a])

  if (v.carregando && !v.painel) return <LoadingSpinner />
  if (!a || !f || !v.painel || !v.config) {
    return (
      <div className="space-y-3">
        <Voltar />
        {v.erro ? <ErrorMessage message={v.erro} /> : <p className="text-sm text-slate-500">Aparelho não encontrado na loja.</p>}
      </div>
    )
  }

  const estoque = v.painel.estoque.get(a.aparelho_id)
  const consignado = consignados.get(a.aparelho_id) ?? null
  const custo = estoque && !consignado ? custoTotalAparelho(estoque).toNumber() : null
  const marca = v.config.marca_nas_fotos ? { texto: v.config.nome_publico, simbolo: v.config.slug === 'phoneitz' } : null
  const nomeModelo = v.painel.modelos.get(f.modelo_slug)?.nome ?? f.modelo_slug

  return (
    <div className="space-y-4 pb-24">
      <Voltar />
      {cadastrado && (
        <p role="status" className="rounded-2xl border border-ok/30 bg-ok/5 px-4 py-3 text-[14px] leading-snug text-ok">
          {cadastrado} cadastrado e salvo como rascunho. Agora é só adicionar as fotos e o preço. Ninguém vê até você publicar.
        </p>
      )}
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-slate-500">{a.codigo}</p>
          <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-grafite">
            {nomeModelo} {rotuloCapacidade(f.capacidade_gb)} {f.cor}
          </h2>
          {estoque && <p className="text-xs text-slate-500">No estoque: {estoque.nome}</p>}
          {estoque && conferencias && (
            <Link
              to={`/estoque/aparelhos/${a.aparelho_id}/conferencia`}
              data-link-conferencia={conferencias.get(a.aparelho_id) ?? 'nenhuma'}
              className={`mt-1 inline-flex min-h-8 items-center rounded-full border px-2.5 text-[12.5px] font-medium ${
                conferencias.get(a.aparelho_id) === 'concluida'
                  ? 'border-ok/30 bg-ok/5 text-ok'
                  : conferencias.get(a.aparelho_id) === 'aberta'
                    ? 'border-alerta/30 bg-alerta/5 text-alerta'
                    : 'border-linha text-suave hover:text-grafite'
              }`}
            >
              {conferencias.get(a.aparelho_id) === 'concluida'
                ? 'Compra conferida ✓'
                : conferencias.get(a.aparelho_id) === 'aberta'
                  ? 'Conferência da compra em aberto'
                  : 'Conferir a compra'}
            </Link>
          )}
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">{ROTULO_STATUS[a.status]}</span>
      </div>

      <AcoesDoAparelho aparelho={a} fotos={fotos} nomeModelo={nomeModelo} config={v.config} />

      <Fotos aparelho={a} fotos={fotos} marca={marca} publicado={a.status !== 'rascunho'} aoMudar={v.recarregar} />

      <Video aparelho={a} marca={marca} aoMudar={v.recarregar} />

      <Formulario
        a={a}
        f={f}
        setF={setF}
        qtdFotos={fotos.length}
        custo={custo}
        consignado={consignado}
        precoSugerido={estoque?.preco_sugerido ?? null}
        lucroMinimo={v.privado?.lucro_minimo_centavos ?? null}
        nomeModelo={nomeModelo}
        modelos={[...v.painel.modelos.values()].filter((m) => m.ativo || m.slug === f.modelo_slug)}
        aoSalvar={v.recarregar}
      />
    </div>
  )
}

/** Mostrar ao cliente (modo apresentação) e etiqueta com QR do aparelho. */
function AcoesDoAparelho({ aparelho, fotos, nomeModelo, config }: { aparelho: VitrineAparelho; fotos: VitrineFoto[]; nomeModelo: string; config: ConfigApresentacao | null }) {
  const [apresentando, setApresentando] = useState(false)
  const [etiqueta, setEtiqueta] = useState<'gerando' | 'pronta' | 'erro' | null>(null)
  const [linkCopiado, setLinkCopiado] = useState<'ok' | 'erro' | null>(null)
  const nome = `${nomeModelo} ${rotuloCapacidade(aparelho.capacidade_gb)} ${aparelho.cor}`
  const [story, setStory] = useState<'gerando' | 'pronto' | 'erro' | null>(null)
  async function fazerStory() {
    const capa = [...fotos].sort((a, b) => a.ordem - b.ordem)[0]
    if (!capa || !aparelho.preco_centavos) return
    setStory('gerando')
    try {
      const taxas = Array.isArray(config?.taxas_bp) ? (config!.taxas_bp as (number | null)[]) : []
      const linha = [rotuloCapacidade(aparelho.capacidade_gb), aparelho.cor, aparelho.condicao === 'lacrado' ? 'Lacrado' : 'Seminovo', aparelho.condicao === 'seminovo' && aparelho.bateria_saude ? `Bateria ${aparelho.bateria_saude}%` : '']
        .filter(Boolean)
        .join(' · ')
      const blob = await gerarStory({ nome: nomeModelo, linha, precoCentavos: aparelho.preco_centavos, maior: maiorParcelamento(aparelho.preco_centavos, taxas), foto: urlFoto(capa.caminho_grande) })
      await entregarImagem(blob, `Story ${nomeModelo.replace(/[^A-Za-z0-9 ]/g, '')} ${aparelho.codigo}.jpg`)
      setStory('pronto')
    } catch {
      setStory('erro')
    }
  }
  async function gerarEtiqueta() {
    setEtiqueta('gerando')
    try {
      const { gerarEtiquetaPdf } = await import('../lib/etiquetaPdf')
      const { compartilharPdf } = await import('../lib/notaFiscalApi')
      const blob = await gerarEtiquetaPdf({
        codigo: aparelho.codigo,
        nome,
        bateria: aparelho.bateria_saude,
        condicao: aparelho.condicao,
        link: `${window.location.origin}/estoque/vitrine/${aparelho.id}`,
        loja: config?.nome_publico?.trim() || 'PhoneItz',
      })
      await compartilharPdf(blob, `Etiqueta ${aparelho.codigo} - ${nome.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9 ]/g, '').trim()}.pdf`)
      setEtiqueta('pronta')
    } catch {
      setEtiqueta('erro')
    }
  }
  return (
    <div className="flex flex-wrap gap-2" data-acoes-aparelho>
      <button type="button" onClick={() => setApresentando(true)} className="inline-flex min-h-10 items-center rounded-full bg-grafite px-4 text-[14px] font-medium text-creme" data-mostrar-cliente>
        Mostrar ao cliente
      </button>
      <button type="button" onClick={() => void gerarEtiqueta()} disabled={etiqueta === 'gerando'} className="inline-flex min-h-10 items-center rounded-full border border-linha bg-papel px-4 text-[14px] font-medium text-grafite disabled:opacity-60" data-etiqueta-qr>
        {etiqueta === 'gerando' ? 'Gerando a etiqueta…' : 'Etiqueta com QR'}
      </button>
      {!!aparelho.preco_centavos && fotos.length > 0 && aparelho.status !== 'vendido' && (
        <button
          type="button"
          disabled={story === 'gerando'}
          onClick={() => void fazerStory()}
          className="inline-flex min-h-10 items-center rounded-full border border-linha bg-papel px-4 text-[14px] font-medium text-grafite disabled:opacity-60"
          data-story
        >
          {story === 'gerando' ? 'Montando o story…' : 'Story pronto'}
        </button>
      )}
      {story === 'pronto' && <span className="self-center text-[12.5px] text-ok" data-story-pronto>Story pronto.</span>}
      {story === 'erro' && <span className="self-center text-[12.5px] text-loss">Não consegui montar o story. Tente de novo.</span>}
      {aparelho.status !== 'rascunho' && (
        <a href={`/loja/laudo/${aparelho.slug}`} target="_blank" rel="noopener" className="inline-flex min-h-10 items-center rounded-full border border-linha bg-papel px-4 text-[14px] font-medium text-grafite" data-abrir-laudo>
          Laudo do aparelho
        </a>
      )}
      {aparelho.status !== 'rascunho' && (
        <button
          type="button"
          onClick={() => void copiarTexto(`${window.location.origin}/loja/laudo/${aparelho.slug}`).then((ok) => setLinkCopiado(ok ? 'ok' : 'erro'))}
          className="inline-flex min-h-10 items-center rounded-full border border-linha bg-papel px-4 text-[14px] font-medium text-grafite"
          data-copiar-laudo
        >
          {linkCopiado === 'ok' ? 'Link copiado' : 'Copiar link do laudo'}
        </button>
      )}
      {etiqueta === 'pronta' && <span className="self-center text-[12.5px] text-ok" data-etiqueta-pronta>Etiqueta pronta (60 × 40 mm).</span>}
      {etiqueta === 'erro' && <span className="self-center text-[12.5px] text-loss">Não consegui gerar a etiqueta. Tente de novo.</span>}
      {apresentando && <ModoApresentacao aparelho={aparelho} fotos={fotos} nomeModelo={nomeModelo} config={config} aoSair={() => setApresentando(false)} />}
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

function Fotos({
  aparelho,
  fotos,
  marca,
  publicado,
  aoMudar,
}: {
  aparelho: VitrineAparelho
  fotos: VitrineFoto[]
  marca: { texto: string; simbolo: boolean } | null
  publicado: boolean
  aoMudar: () => Promise<void>
}) {
  const [progresso, setProgresso] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const entrada = useRef<HTMLInputElement>(null)
  const ocupado = progresso !== null

  // Fotos padronizadas (25/12/2026): toda foto passa pelo editor (corte 4:5, luz e brilho) antes de subir.
  const [paraPadronizar, setParaPadronizar] = useState<File[] | null>(null)
  // Fotos que não subiram (internet caiu, por exemplo): ficam guardadas, já enquadradas, para tentar de novo.
  const [faltaram, setFaltaram] = useState<FotoAjustada[]>([])
  const [aviso, setAviso] = useState<string | null>(null)
  function adicionar(arquivos: FileList | null) {
    if (!arquivos?.length) return
    setErro(null)
    setFaltaram([])
    setAviso(arquivos.length > 12 ? `Você escolheu ${arquivos.length} fotos. Vão 12 por vez; depois escolha as outras.` : null)
    setParaPadronizar([...arquivos].slice(0, 12))
    if (entrada.current) entrada.current.value = ''
  }

  async function enviarPadronizadas(lista: FotoAjustada[]) {
    setParaPadronizar(null)
    if (!lista.length) return
    setErro(null)
    setFaltaram([])
    let proxima = fotos.length ? Math.max(...fotos.map((x) => x.ordem)) + 1 : 0
    const falhas: FotoAjustada[] = []
    const motivos: string[] = []
    for (const [i, item] of lista.entries()) {
      setProgresso(`Preparando e enviando ${i + 1} de ${lista.length}…`)
      let r = await enviarFoto(aparelho, item.arquivo, proxima, marca, item.ajuste)
      // Falha de envio costuma ser a internet oscilando: tenta mais uma vez antes de desistir desta foto.
      if (r.erro?.startsWith('A foto não subiu')) r = await enviarFoto(aparelho, item.arquivo, proxima, marca, item.ajuste)
      if (r.erro) {
        falhas.push(item)
        motivos.push(`Foto ${i + 1}: ${r.erro}`)
      } else proxima++
    }
    setFaltaram(falhas)
    if (motivos.length) setErro(motivos.join(' '))
    setProgresso(null)
    if (entrada.current) entrada.current.value = ''
    await aoMudar()
  }

  async function mover(i: number, direcao: -1 | 1) {
    const nova = [...fotos]
    const j = i + direcao
    if (j < 0 || j >= nova.length) return
    ;[nova[i], nova[j]] = [nova[j]!, nova[i]!]
    setProgresso('Salvando a ordem…')
    const r = await reordenarFotos(nova)
    setProgresso(null)
    if (r.erro) setErro(r.erro)
    await aoMudar()
  }

  async function apagar(foto: VitrineFoto) {
    if (publicado && fotos.length <= 3) {
      setErro('Aparelho publicado precisa de pelo menos 3 fotos. Coloque outra antes de apagar esta.')
      return
    }
    if (!confirm('Apagar esta foto?')) return
    setProgresso('Apagando…')
    const r = await apagarFoto(foto)
    setProgresso(null)
    if (r.erro) setErro(r.erro)
    await aoMudar()
  }

  return (
    <Card>
      <CardLabel>Fotos ({fotos.length})</CardLabel>
      <p className="mb-3 text-xs text-slate-500">
        A primeira é a capa. Só foto real do aparelho, fundo neutro e boa luz. As fotos saem no formato vertical da loja
        {marca ? `, com a marca ${marca.texto}` : ', sem marca'}, e a localização do celular é apagada.
      </p>
      {fotos.length > 0 && (
        <ul className="mb-3 grid grid-cols-3 gap-2">
          {fotos.map((foto, i) => (
            <li key={foto.id} className="overflow-hidden rounded-2xl border border-linha">
              <img src={urlFoto(foto.caminho_miniatura)} alt={`Foto ${i + 1}`} className="aspect-[4/5] w-full object-cover" />
              <div className="flex justify-between bg-white px-1 py-1">
                <button type="button" aria-label="Mover para a esquerda" disabled={ocupado || i === 0} onClick={() => mover(i, -1)} className="px-2 text-slate-500 disabled:opacity-30">
                  ←
                </button>
                <button type="button" aria-label="Apagar foto" disabled={ocupado} onClick={() => apagar(foto)} className="px-2 text-xs font-semibold text-loss disabled:opacity-30">
                  Apagar
                </button>
                <button type="button" aria-label="Mover para a direita" disabled={ocupado || i === fotos.length - 1} onClick={() => mover(i, 1)} className="px-2 text-slate-500 disabled:opacity-30">
                  →
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <input
        ref={entrada}
        type="file"
        accept="image/*,.heic,.heif"
        multiple
        className="hidden"
        onChange={(e) => adicionar(e.target.files)}
      />
      {erro && <ErrorMessage message={erro} />}
      {aviso && <p className="text-xs text-slate-500">{aviso}</p>}
      {faltaram.length > 0 && !ocupado && (
        <Button fullWidth onClick={() => void enviarPadronizadas(faltaram)} className="mt-2" data-foto-tentar>
          Tentar de novo {faltaram.length === 1 ? 'a foto que faltou' : `as ${faltaram.length} fotos que faltaram`}
        </Button>
      )}
      <Button fullWidth disabled={ocupado} onClick={() => entrada.current?.click()} className="mt-2">
        {progresso ?? 'Adicionar fotos'}
      </Button>
      {paraPadronizar && <EditorFotos arquivos={paraPadronizar} aoConcluir={(l) => void enviarPadronizadas(l)} aoCancelar={() => setParaPadronizar(null)} />}
    </Card>
  )
}

function segundos(s: number) {
  const t = Math.round(s)
  return t < 60 ? `${t} s` : `${Math.floor(t / 60)} min ${String(t % 60).padStart(2, '0')} s`
}

/** Mantém a tela do celular acesa enquanto prepara e envia (se o celular bloquear, o preparo para). */
async function manterTelaAcesa(): Promise<() => void> {
  try {
    const trava = await navigator.wakeLock?.request('screen')
    return () => void trava?.release().catch(() => undefined)
  } catch {
    return () => undefined
  }
}

/** Vídeo do aparelho (opcional), igual ao painel antigo do site: entra depois das fotos na página do aparelho. */
function Video({
  aparelho: a,
  marca,
  aoMudar,
}: {
  aparelho: VitrineAparelho
  marca: { texto: string; simbolo: boolean } | null
  aoMudar: () => Promise<void> | void
}) {
  const entrada = useRef<HTMLInputElement>(null)
  const cancelamento = useRef<AbortController | null>(null)
  const [etapa, setEtapa] = useState<EtapaVideo | null>(null)
  const [apagando, setApagando] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null)
  const ocupado = etapa !== null || apagando
  const temVideo = !!(a.video_caminho && a.video_capa)

  async function escolher(arquivo: File | undefined) {
    if (entrada.current) entrada.current.value = ''
    if (!arquivo) return
    setMsg(null)
    const controle = new AbortController()
    cancelamento.current = controle
    const soltarTela = await manterTelaAcesa()
    try {
      const r = await enviarVideo(a, arquivo, marca, setEtapa, controle.signal)
      setMsg(r.erro ? { ok: false, texto: r.erro } : { ok: true, texto: `Vídeo salvo. ${r.notas ?? ''}`.trim() })
      if (!r.erro) await aoMudar()
    } finally {
      soltarTela()
      cancelamento.current = null
      setEtapa(null)
    }
  }

  async function apagar() {
    if (!window.confirm('Apagar o vídeo deste aparelho? As fotos continuam.')) return
    setApagando(true)
    setMsg(null)
    const r = await apagarVideo(a)
    setApagando(false)
    setMsg(r.erro ? { ok: false, texto: r.erro } : { ok: true, texto: 'Vídeo apagado.' })
    await aoMudar()
  }

  return (
    <Card>
      <CardLabel>Vídeo (opcional)</CardLabel>
      <p className="mb-3 text-xs text-slate-500">
        Um vídeo curto do aparelho funcionando. Sem vídeo, o site mostra só as fotos, sem espaço vazio. Com vídeo, ele entra depois das fotos.
      </p>
      {temVideo ? (
        <div className="mb-3 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
          <video
            src={urlFoto(a.video_caminho!)}
            poster={urlFoto(a.video_capa!)}
            controls
            playsInline
            preload="none"
            className="aspect-[4/5] w-full bg-black object-contain"
          />
          <p className="border-t border-slate-200 px-3 py-2 text-xs text-slate-500">
            {a.video_duracao ? segundos(Number(a.video_duracao)) : ''}
            {a.video_largura && a.video_altura ? ` · ${Math.min(a.video_largura, a.video_altura)}p` : ''}
          </p>
        </div>
      ) : (
        <p className="mb-3 rounded-2xl bg-slate-50 px-3 py-2.5 text-[13px] leading-snug text-slate-700">
          Até 60 segundos, gravado na vertical. Mostre o aparelho ligando, a saúde da bateria e o Face ID. Não mostre o IMEI nem o número de série
          na tela. Para o vídeo subir sem perder nada de qualidade, deixe o iPhone em Ajustes &gt; Câmera &gt; Formatos &gt; Mais Compatível e
          grave em 1080p.
        </p>
      )}

      {etapa && (
        <div className="mb-3 space-y-2 rounded-2xl bg-slate-50 px-3 py-3" aria-live="polite">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span>{etapa.texto}…</span>
            {etapa.fracao !== null && <span className="tabular-nums text-slate-500">{Math.round(etapa.fracao * 100)}%</span>}
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-slate-200">
            <div
              className={`h-full rounded-full bg-grafite transition-[width] duration-300 ${etapa.fracao === null ? 'w-1/3 animate-pulse' : ''}`}
              style={etapa.fracao !== null ? { width: `${Math.max(3, etapa.fracao * 100)}%` } : undefined}
            />
          </div>
          <p className="text-xs text-slate-500">Deixe esta tela aberta até terminar.</p>
        </div>
      )}

      {msg && (
        <div role="status" className={`mb-3 rounded-2xl px-3 py-2 text-sm ${msg.ok ? 'bg-ok/10 text-ok' : 'bg-loss/5 text-loss'}`}>
          {msg.texto}
        </div>
      )}

      <input
        ref={entrada}
        type="file"
        accept="video/*"
        className="hidden"
        aria-label="Escolher vídeo"
        onChange={(e) => void escolher(e.target.files?.[0])}
        disabled={ocupado}
      />
      {etapa ? (
        <Button fullWidth onClick={() => cancelamento.current?.abort()}>
          Cancelar
        </Button>
      ) : (
        <div className={`grid gap-2 ${temVideo ? 'sm:grid-cols-2' : ''}`}>
          <Button fullWidth disabled={ocupado} onClick={() => entrada.current?.click()}>
            {temVideo ? 'Trocar vídeo' : 'Escolher vídeo da galeria'}
          </Button>
          {temVideo && (
            <Button fullWidth disabled={ocupado} onClick={apagar} className="!text-loss">
              Apagar vídeo
            </Button>
          )}
        </div>
      )}
    </Card>
  )
}

function Escolha({ ativo, onClick, children }: { ativo: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={ativo}
      onClick={onClick}
      className={`min-h-11 rounded-2xl border px-3.5 py-2 text-left text-sm transition-colors ${
        ativo ? 'border-brand bg-brand/5 font-semibold text-slate-900' : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400'
      }`}
    >
      {children}
    </button>
  )
}

function Marcar({ marcado, onChange, children }: { marcado: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-full border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 has-[:checked]:border-brand has-[:checked]:bg-brand/5">
      <input type="checkbox" checked={marcado} onChange={(e) => onChange(e.target.checked)} className="size-4 accent-grafite" />
      {children}
    </label>
  )
}

function Formulario({
  a,
  f,
  setF,
  qtdFotos,
  custo,
  consignado,
  precoSugerido,
  lucroMinimo,
  nomeModelo,
  modelos,
  aoSalvar,
}: {
  a: VitrineAparelho
  f: Formulario
  setF: (f: Formulario) => void
  qtdFotos: number
  custo: number | null
  /** Aparelho de terceiro (consignação): o lucro é a comissão e o preço não pode ficar abaixo do mínimo do dono. */
  consignado: RegraDoConsignado | null
  precoSugerido: number | null
  lucroMinimo: number | null
  nomeModelo: string
  modelos: { slug: string; nome: string }[]
  aoSalvar: () => Promise<void>
}) {
  const navigate = useNavigate()
  const mercado = usePrecosMercado()
  const [ocupado, setOcupado] = useState(false)
  const [escolhendoPrazo, setEscolhendoPrazo] = useState(false)
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'erro'; texto: string; falta?: string[] } | null>(null)
  const mudar = (p: Partial<Formulario>) => setF({ ...f, ...p })
  const seminovo = f.condicao === 'seminovo'
  const hoje = hojeNoBrasil()

  const precoC = f.preco.trim() ? lerReais(f.preco) : null
  const lucro = consignado
    ? precoC !== null
      ? Math.round(comissaoConsignado(precoC / 100, consignado) * 100)
      : null
    : precoC !== null && custo !== null
      ? precoC - Math.round(custo * 100)
      : null
  const abaixoDoDono = consignado !== null && precoC !== null && precoC < Math.round(consignado.preco_minimo * 100)
  const convertido = paraBanco(f)
  const faltando = convertido.erro ? [] : faltaParaPublicar({ ...a, ...convertido.dados } as VitrineAparelho, qtdFotos)

  async function salvar(novoStatus?: StatusVitrine, prazo?: string) {
    setMsg(null)
    if (convertido.erro) return setMsg({ tipo: 'erro', texto: convertido.erro })
    if (novoStatus === 'disponivel' && a.status === 'rascunho' && faltando.length) {
      return setMsg({ tipo: 'erro', texto: 'Falta preencher antes de publicar.', falta: faltando })
    }
    setOcupado(true)
    const r = await salvarAparelhoVitrine(a.id, novoStatus ? { ...convertido.dados, status: novoStatus, ...(prazo ? { reserva_ate: prazo } : {}) } : convertido.dados)
    if (!r.erro) setEscolhendoPrazo(false)
    setOcupado(false)
    if (r.erro) return setMsg({ tipo: 'erro', texto: r.erro, falta: r.falta })
    const textos: Partial<Record<StatusVitrine, string>> = {
      disponivel: a.status === 'rascunho' ? 'Publicado.' : 'Voltou a aparecer como disponível.',
      reservado: 'Marcado como reservado.',
      rascunho: 'Saiu do site e voltou para rascunho.',
    }
    setMsg({ tipo: 'ok', texto: (novoStatus && textos[novoStatus]) || 'Salvo.' })
    await aoSalvar()
  }

  const mudarPeca = (i: number, p: Partial<Peca>) => mudar({ pecas: f.pecas.map((x, j) => (j === i ? { ...x, ...p } : x)) })

  // Capacidades e cores oficiais do modelo escolhido. O valor que já estava salvo continua na lista, para não sumir.
  const refModelo = modeloApple(f.modelo_slug)
  const capacidadesDoModelo = refModelo
    ? [...new Set([...refModelo.capacidades, f.capacidade_gb])].sort((x, y) => x - y)
    : CAPACIDADES
  const coresDoModelo = refModelo ? [...refModelo.cores, ...(f.cor && !refModelo.cores.includes(f.cor) ? [f.cor] : [])] : []

  return (
    <>
      <Card>
        <CardLabel>Aparelho</CardLabel>
        <div className="space-y-3">
          <Field label="Modelo">
            <select
              className={inputClass}
              value={f.modelo_slug}
              onChange={(e) => {
                // Pedido do Pedro (24/12): ao trocar o modelo, capacidade e cor seguem o que existe para ele.
                const ref = modeloApple(e.target.value)
                const mudanca: Partial<Formulario> = { modelo_slug: e.target.value }
                if (ref && !ref.capacidades.includes(f.capacidade_gb)) mudanca.capacidade_gb = ref.capacidades[0]
                if (ref && f.cor && !ref.cores.includes(f.cor)) mudanca.cor = ''
                mudar(mudanca)
              }}
            >
              {modelos.map((m) => (
                <option key={m.slug} value={m.slug}>
                  {m.nome}
                </option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Capacidade">
              <select className={inputClass} value={f.capacidade_gb} onChange={(e) => mudar({ capacidade_gb: Number(e.target.value) })}>
                {capacidadesDoModelo.map((c) => (
                  <option key={c} value={c}>
                    {rotuloCapacidade(c)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Cor">
              {coresDoModelo.length > 0 ? (
                <select className={inputClass} value={f.cor} onChange={(e) => mudar({ cor: e.target.value })}>
                  <option value="">Escolha a cor</option>
                  {coresDoModelo.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              ) : (
                <input className={inputClass} value={f.cor} maxLength={40} placeholder="Ex.: Meia-noite" onChange={(e) => mudar({ cor: e.target.value })} />
              )}
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Escolha ativo={seminovo} onClick={() => mudar({ condicao: 'seminovo' })}>
              Seminovo
            </Escolha>
            <Escolha ativo={!seminovo} onClick={() => mudar({ condicao: 'lacrado' })}>
              Lacrado
            </Escolha>
          </div>
          <p className="text-sm font-medium text-slate-700">Versão</p>
          <div className="grid grid-cols-2 gap-2">
            <Escolha ativo={f.versao === 'brasil'} onClick={() => mudar({ versao: 'brasil' })}>
              Brasil
            </Escolha>
            <Escolha ativo={f.versao === 'importado'} onClick={() => mudar({ versao: 'importado' })}>
              Importado
            </Escolha>
          </div>
          <p className="text-sm font-medium text-slate-700">Chip</p>
          <div className="grid grid-cols-2 gap-2">
            <Escolha ativo={f.chip === 'fisico_esim'} onClick={() => mudar({ chip: 'fisico_esim' })}>
              Chip físico e eSIM
            </Escolha>
            <Escolha ativo={f.chip === 'so_esim'} onClick={() => mudar({ chip: 'so_esim' })}>
              Só eSIM
            </Escolha>
          </div>
          <p className="text-xs text-slate-500">Modelos dos Estados Unidos a partir do iPhone 14 são só eSIM.</p>
        </div>
      </Card>

      {seminovo ? (
        <Card>
          <CardLabel>Estado e bateria</CardLabel>
          <div className="space-y-3">
            <div className="grid gap-2">
              {ESTADOS_ESCOLHA.map((e) => (
                <Escolha key={e} ativo={f.estado === e} onClick={() => mudar({ estado: e })}>
                  {ROTULO_ESTADO[e]}
                </Escolha>
              ))}
            </div>
            <Field label="Detalhe do estado (o que só quem está com ele na mão sabe)">
              <textarea
                className={inputClass}
                rows={2}
                maxLength={240}
                placeholder="Ex.: risquinho leve perto da câmera"
                value={f.detalhe_estado}
                onChange={(e) => mudar({ detalhe_estado: e.target.value })}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Saúde da bateria (%)">
                <input className={inputClass} inputMode="numeric" value={f.bateria_saude} onChange={(e) => mudar({ bateria_saude: e.target.value.replace(/\D/g, '') })} />
              </Field>
              <Field label="Ciclos (opcional)">
                <input className={inputClass} inputMode="numeric" value={f.bateria_ciclos} onChange={(e) => mudar({ bateria_ciclos: e.target.value.replace(/\D/g, '') })} />
              </Field>
            </div>
            <p className="text-sm font-medium text-slate-700">Face ID</p>
            <div className="grid grid-cols-2 gap-2">
              <Escolha ativo={f.face_id_ok === true} onClick={() => mudar({ face_id_ok: true })}>
                Funcionando
              </Escolha>
              <Escolha ativo={f.face_id_ok === false} onClick={() => mudar({ face_id_ok: false })}>
                Não funciona
              </Escolha>
            </div>
            {f.face_id_ok === false && (
              <Field label="Detalhe do Face ID">
                <input className={inputClass} maxLength={240} value={f.face_id_detalhe} onChange={(e) => mudar({ face_id_detalhe: e.target.value })} />
              </Field>
            )}
            <p className="text-sm font-medium text-slate-700">Peças trocadas</p>
            <p className="text-xs text-slate-500">Copie do iPhone: Ajustes › Geral › Sobre › Peças e Serviços. Se não aparece, não há peça trocada.</p>
            {f.pecas.length === 0 && <p className="text-sm text-slate-600">Nenhuma peça trocada.</p>}
            {f.pecas.map((p, i) => (
              <div key={i} className="grid grid-cols-[1fr_1fr_auto] gap-2">
                <select aria-label="Peça" className={inputClass} value={p.peca} onChange={(e) => mudarPeca(i, { peca: e.target.value as PecaNome })}>
                  {(Object.keys(ROTULO_PECA) as PecaNome[]).map((k) => (
                    <option key={k} value={k}>
                      {ROTULO_PECA[k]}
                    </option>
                  ))}
                </select>
                <select aria-label="Como aparece" className={inputClass} value={p.status} onChange={(e) => mudarPeca(i, { status: e.target.value as PecaStatus })}>
                  {(['original', 'nao_original', ...(p.status === 'usada' || p.status === 'desconhecida' ? [p.status] : [])] as PecaStatus[]).map((k) => (
                    <option key={k} value={k}>
                      {ROTULO_PECA_STATUS[k].replace(/^peça /, '').replace(/^./, (l) => l.toUpperCase())}
                    </option>
                  ))}
                </select>
                <Button size="sm" onClick={() => mudar({ pecas: f.pecas.filter((_, j) => j !== i) })}>
                  Tirar
                </Button>
              </div>
            ))}
            <Button size="sm" onClick={() => mudar({ pecas: [...f.pecas, { peca: 'tela', status: 'nao_original' }] })}>
              Adicionar peça trocada
            </Button>
          </div>
        </Card>
      ) : (
        <Card>
          <CardLabel>Lacrado</CardLabel>
          <Marcar marcado={f.foto_caixa_ok} onChange={(x) => mudar({ foto_caixa_ok: x })}>
            Coloquei uma foto da caixa lacrada (com o IMEI coberto)
          </Marcar>
        </Card>
      )}

      <Card>
        <CardLabel>Procedência</CardLabel>
        <div className="space-y-3">
          <Marcar
            marcado={f.imei_consultado}
            onChange={(x) => mudar({ imei_consultado: x, imei_consultado_em: x && !f.imei_consultado_em ? hoje : f.imei_consultado_em })}
          >
            IMEI consultado na Anatel e regular
          </Marcar>
          {f.imei_consultado && (
            <Field label="Data da consulta">
              <input type="date" className={inputClass} max={hoje} value={f.imei_consultado_em} onChange={(e) => mudar({ imei_consultado_em: e.target.value })} />
            </Field>
          )}
          <p className="text-sm font-medium text-slate-700">Acompanha</p>
          <div className="grid grid-cols-2 gap-2">
            {(Object.keys(ROTULO_ACOMPANHA) as Acompanha[]).map((k) => (
              <Marcar
                key={k}
                marcado={f.acompanha.includes(k)}
                onChange={(x) => mudar({ acompanha: x ? [...f.acompanha, k] : f.acompanha.filter((y) => y !== k) })}
              >
                {ROTULO_ACOMPANHA[k]}
              </Marcar>
            ))}
          </div>
        </div>
      </Card>

      <Card>
        <CardLabel>Preço</CardLabel>
        <div className="space-y-2">
          <Field label="Preço à vista no site (R$)">
            <input className={inputClass} inputMode="decimal" placeholder="2.390" value={f.preco} onChange={(e) => mudar({ preco: e.target.value })} />
          </Field>
          {consignado && (
            <div className="space-y-1 rounded-2xl border border-linha bg-vitrine/50 p-3.5 text-[13.5px]" data-ficha-consignado>
              <p className="text-[12.5px] font-semibold uppercase tracking-[0.08em] text-suave">Consignado · {codigoConsignacao(consignado.numero)} · só você vê</p>
              <p className="text-grafite">
                Mínimo combinado com o dono: <strong>{formatarCentavos(Math.round(consignado.preco_minimo * 100))}</strong>
              </p>
              {precoC !== null && !abaixoDoDono && (
                <p className="text-suave">
                  Com este preço, o dono recebe {formatarCentavos(Math.round(repasseConsignado(precoC / 100, consignado) * 100))} e você fica com a comissão.
                </p>
              )}
              {abaixoDoDono && <p className="font-medium text-loss">Abaixo do mínimo do dono: a venda vai ser bloqueada. Combine com ele antes de baixar.</p>}
              <Link to="/estoque/consignados" className="inline-block font-medium text-terracota underline underline-offset-2">
                Abrir consignados
              </Link>
            </div>
          )}
          {/* Preço inteligente: mercado de Imperatriz + custo → lucro saudável (pedido do Pedro, 24/12/2026). */}
          {!consignado && mercado.carregando && <p className="rounded-2xl border border-linha bg-vitrine/50 p-3.5 text-[13px] text-suave" data-preco-carregando>Buscando o preço de mercado…</p>}
          {!consignado && !mercado.carregando && (
          <PrecoInteligenteCard
            modeloSlug={f.modelo_slug}
            nomeModelo={nomeModelo}
            capacidadeGb={Number(f.capacidade_gb) || null}
            condicao={f.condicao}
            custoCentavos={custo !== null ? Math.round(custo * 100) : null}
            precos={mercado.precos}
            lucroMinimoCentavos={lucroMinimo ?? mercado.lucroMinimo}
            precoAtualCentavos={precoC}
            aoUsar={(c) => mudar({ preco: centavosParaCampo(c) })}
          />
          )}
          {!consignado && precoSugerido !== null && precoC === null && mercado.precos.length === 0 && (
            <button type="button" onClick={() => mudar({ preco: centavosParaCampo(Math.round(precoSugerido * 100)) })} className="text-xs font-semibold text-brand">
              Usar o preço sugerido do estoque ({formatarCentavos(Math.round(precoSugerido * 100))})
            </button>
          )}
          {f.preco.trim() && precoC === null && <p className="text-xs text-loss">Formato inválido. Escreva assim: 2.390 ou 2.390,50.</p>}
          {custo !== null && (
            <p className="text-xs text-slate-500">Custo total no estoque: {formatarCentavos(Math.round(custo * 100))} (só você vê).</p>
          )}
          {lucro !== null && (
            <p
              className={`rounded-2xl px-3.5 py-2.5 text-sm ${
                abaixoDoDono || lucro < 0 || (!consignado && lucroMinimo !== null && lucro < lucroMinimo) ? 'bg-loss/5 text-loss' : 'bg-ok/10 text-ok'
              }`}
            >
              {consignado ? (
                <>
                  Sua comissão: <strong>{formatarCentavos(lucro)}</strong>
                </>
              ) : lucro < 0 ? (
                <>Preço {formatarCentavos(-lucro)} abaixo do que você pagou.</>
              ) : (
                <>
                  Lucro bruto no Pix: <strong>{formatarCentavos(lucro)}</strong>
                  {lucroMinimo !== null && lucro < lucroMinimo && ` (abaixo do mínimo de ${formatarCentavos(lucroMinimo)})`}
                </>
              )}
            </p>
          )}
          {/* Assistente de desconto (pedido do Pedro, 24/12/2026): só no painel. */}
          {precoC !== null && a.status !== 'vendido' && (
            <AssistenteDescontoCard
              precoCentavos={precoC}
              custoCentavos={custo !== null ? Math.round(custo * 100) : null}
              lucroMinimoCentavos={lucroMinimo ?? mercado.lucroMinimo}
              consignado={
                consignado
                  ? { precoMinimoCentavos: Math.round(consignado.preco_minimo * 100), lucroCentavos: (p) => Math.round(comissaoConsignado(p / 100, consignado) * 100) }
                  : null
              }
              fatos={{
                bateria: seminovo ? Number(f.bateria_saude) || null : null,
                todoOriginal: seminovo && f.pecas.length === 0,
                anatel: f.imei_consultado,
              }}
            />
          )}
        </div>
      </Card>

      {a.status === 'rascunho' && faltando.length > 0 && (
        <p className="rounded-2xl border border-stale/30 bg-stale/10 px-3 py-2 text-xs text-stale">Para publicar ainda falta: {faltando.join(', ')}.</p>
      )}

      <div className="fixed inset-x-0 bottom-[calc(4.35rem+env(safe-area-inset-bottom))] z-30 border-t border-linha bg-papel/95 px-4 py-3 backdrop-blur-sm" data-barra-inferior>
        <div className="mx-auto max-w-md space-y-2">
          {msg && (
            <div
              role="status"
              className={`rounded-2xl px-3 py-2 text-sm ${msg.tipo === 'ok' ? 'bg-ok/10 text-ok' : 'bg-loss/5 text-loss'}`}
            >
              {msg.texto}
              {msg.falta && msg.falta.length > 0 && <span className="block text-xs">Falta: {msg.falta.join(', ')}.</span>}
            </div>
          )}
          {a.status === 'rascunho' && (
            <div className="grid grid-cols-[auto_1fr] gap-2">
              <Button disabled={ocupado} onClick={() => salvar()}>
                Salvar
              </Button>
              <Button variant="primary" disabled={ocupado} onClick={() => salvar('disponivel')}>
                {ocupado ? 'Salvando…' : 'Salvar e publicar'}
              </Button>
            </div>
          )}
          {a.status === 'disponivel' && (
            <div className="grid grid-cols-3 gap-2">
              <Button size="sm" disabled={ocupado} onClick={() => confirm('Tirar este aparelho do site?') && salvar('rascunho')}>
                Tirar do site
              </Button>
              <Button size="sm" disabled={ocupado} onClick={() => setEscolhendoPrazo(true)} data-reservar>
                Reservar
              </Button>
              <Button size="sm" variant="primary" disabled={ocupado} onClick={() => salvar()}>
                Salvar
              </Button>
            </div>
          )}
          {a.status === 'disponivel' && escolhendoPrazo && <EscolherPrazoReserva ocupado={ocupado} aoEscolher={(iso) => void salvar('reservado', iso)} aoCancelar={() => setEscolhendoPrazo(false)} />}
          {a.status === 'reservado' && textoPrazoReserva(a.reserva_ate) && (
            <p className="rounded-2xl bg-stale/10 px-3 py-2 text-[13px] text-grafite" data-reserva-ate>
              {textoPrazoReserva(a.reserva_ate)}
            </p>
          )}
          {a.status === 'reservado' && (
            <div className="grid grid-cols-2 gap-2">
              <Button size="sm" disabled={ocupado} onClick={() => salvar('disponivel')}>
                Tirar a reserva
              </Button>
              <Button size="sm" variant="primary" disabled={ocupado} onClick={() => salvar()}>
                Salvar
              </Button>
            </div>
          )}
          {a.status === 'vendido' && (
            <Button variant="primary" fullWidth disabled={ocupado} onClick={() => salvar()}>
              Salvar
            </Button>
          )}
          <button
            type="button"
            disabled={ocupado}
            onClick={async () => {
              const vendido = a.status === 'vendido'
              if (!confirm(vendido ? 'Tirar este aparelho da lista de vendidos da loja? A venda e o estoque não mudam, e dá para restaurar pela lixeira.' : 'Tirar este aparelho da loja e mandar para a lixeira? Ele continua no estoque e dá para restaurar por 30 dias.')) return
              setOcupado(true)
              const r = await mandarParaLixeira(a.id, vendido)
              setOcupado(false)
              if (r.erro) setMsg({ tipo: 'erro', texto: r.erro })
              else navigate('/estoque/vitrine')
            }}
            className="mt-1 w-full py-2 text-center text-[13.5px] font-medium text-alerta underline underline-offset-4 disabled:opacity-50"
          >
            {a.status === 'vendido' ? 'Tirar dos vendidos da loja' : 'Mandar para a lixeira'}
          </button>
        </div>
      </div>
    </>
  )
}
