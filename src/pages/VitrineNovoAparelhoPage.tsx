import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { LoadingSpinner } from '../components/LoadingSpinner'
import { ErrorMessage } from '../components/ErrorMessage'
import { inputClass } from '../components/Field'
import { useVitrine } from '../hooks/useVitrine'
import { supabase } from '../lib/supabase'
import { mensagemErroAmigavel } from '../lib/erros'
import { hojeNoBrasil, rotuloCapacidade } from '../lib/vitrine'
import { linhasApple, modeloApple } from '../loja/lib/catalogo-apple'
import { proximoCodigo } from '../loja/lib/aparelho'
import { Etapa, Opcao } from '../loja/components/comum/Opcao'
import { lerReais } from '../loja/lib/dinheiro'
import { BotaoLerImei } from '../components/BotaoLerImei'
import { BotaoLerPrint } from '../components/BotaoLerPrint'
import type { LeituraPrint } from '../lib/conferenciaCompra'
import { imeiValido, soDigitos } from '../lib/integracoes'
import { imeiRepetido, sugerirModeloPeloImei, type AparelhoConhecido } from '../lib/imeiCamera'

type Geracao = ReturnType<typeof linhasApple>[number]

const semIphone = (nome: string) => nome.replace(/^iPhone\s+/, '')

/**
 * Cadastrar aparelho pela Loja, igual ao da Prévia PhoneItz (pedido do Pedro, 24/12/2026):
 * iPhone → versão → capacidade → cor → seminovo ou lacrado, em toques, com o código sugerido.
 * "Continuar" cria o aparelho no estoque (é a mesma base de tudo) e abre o rascunho dele aqui na Loja,
 * onde entram as fotos, o vídeo, a bateria e o preço.
 */
export function VitrineNovoAparelhoPage() {
  const v = useVitrine()
  const navigate = useNavigate()

  const [codigosUsados, setCodigosUsados] = useState<string[] | null>(null)
  useEffect(() => {
    if (!v.lojaId) return
    let vivo = true
    void supabase
      .from('vitrine_aparelhos')
      .select('codigo')
      .eq('loja_id', v.lojaId)
      .then(({ data }) => {
        if (vivo) setCodigosUsados((data ?? []).map((x) => x.codigo))
      })
    return () => {
      vivo = false
    }
    // v.painel muda quando a Loja se atualiza sozinha: o código sugerido nunca fica velho.
  }, [v.lojaId, v.painel])
  const codigoSugerido = useMemo(() => proximoCodigo(codigosUsados ?? []), [codigosUsados])

  // Aparelhos já cadastrados: avisam IMEI repetido e sugerem o modelo pelo começo do IMEI.
  const [conhecidos, setConhecidos] = useState<AparelhoConhecido[]>([])
  useEffect(() => {
    let vivo = true
    void supabase
      .from('aparelhos')
      .select('id, nome, modelo, imei, imei2')
      .then(({ data }) => {
        if (vivo) setConhecidos((data ?? []) as AparelhoConhecido[])
      })
    return () => {
      vivo = false
    }
  }, [])

  const ativos = useMemo(() => new Set([...(v.painel?.modelos.values() ?? [])].filter((m) => m.ativo).map((m) => m.slug)), [v.painel])
  // Gerações com pelo menos um modelo ativo, da mais nova para a mais antiga.
  const geracoes: Geracao[] = useMemo(
    () =>
      [...linhasApple()]
        .reverse()
        .map((g) => ({ ...g, modelos: g.modelos.filter((m) => ativos.has(m.slug)) }))
        .filter((g) => g.modelos.length > 0),
    [ativos],
  )

  const [geracao, setGeracao] = useState('')
  const [modelo, setModelo] = useState('')
  const [capacidade, setCapacidade] = useState('')
  const [cor, setCor] = useState('')
  const [outraCor, setOutraCor] = useState(false)
  const [condicao, setCondicao] = useState<'seminovo' | 'lacrado'>('seminovo')
  const [custo, setCusto] = useState('')
  const [codigo, setCodigo] = useState<string | null>(null)
  const [mudarCodigo, setMudarCodigo] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [imei, setImei] = useState('')
  const [notaImei, setNotaImei] = useState<string | null>(null)
  // Leitura por print (pedido do Pedro, 24/12/2026): a bateria lida vai junto no cadastro.
  const [bateriaLida, setBateriaLida] = useState<number | null>(null)
  const imeiDigitos = soDigitos(imei)
  const imeiInvalido = imeiDigitos.length > 0 && !imeiValido(imeiDigitos)
  const repetido = imeiDigitos.length === 15 && !imeiInvalido ? imeiRepetido(imeiDigitos, conhecidos) : null

  function aoLerImei(lido: string) {
    setImei(lido)
    const s = sugerirModeloPeloImei(lido, conhecidos)
    const gen = s ? geracoes.find((x) => x.modelos.some((mm) => mm.slug === s.modelo.slug)) : undefined
    if (s && gen && !modelo) {
      setGeracao(gen.slug)
      escolherModelo(s.modelo.slug)
      setNotaImei(`Escolhi ${s.modelo.nome} pelo começo do IMEI (igual ao ${s.igualA}). Confira.`)
    } else {
      setNotaImei(null)
    }
  }

  function aoLerPrint(l: LeituraPrint) {
    if (l.imei) setImei(l.imei)
    if (l.bateria !== null) setBateriaLida(l.bateria)
    if (l.modelo) {
      const gen = geracoes.find((x) => x.modelos.some((mm) => mm.slug === l.modelo!.slug))
      if (gen) {
        setGeracao(gen.slug)
        escolherModelo(l.modelo.slug)
        if (l.capacidadeGb && l.modelo.capacidades.includes(l.capacidadeGb)) setCapacidade(String(l.capacidadeGb))
        setNotaImei(null)
      } else {
        setNotaImei(`O print mostra ${l.modelo.nome}, que não está entre os modelos da Loja. Escolha o modelo abaixo.`)
      }
    }
  }

  const codigoFinal = (codigo ?? codigoSugerido).trim().toUpperCase()
  const g = geracoes.find((x) => x.slug === geracao)
  const m = modeloApple(modelo)
  const capacidades = m ? [...m.capacidades] : []
  const oficiais = m ? [...m.cores] : []

  function escolherGeracao(x: Geracao) {
    setGeracao(x.slug)
    escolherModelo(x.modelos.length === 1 ? x.modelos[0]!.slug : '')
  }
  function escolherModelo(slug: string) {
    setModelo(slug)
    const novo = modeloApple(slug)
    // Mantém a capacidade e a cor se existirem no modelo novo; senão, limpa.
    setCapacidade((c) => (novo && novo.capacidades.includes(Number(c)) ? c : novo?.capacidades.length === 1 ? String(novo.capacidades[0]) : ''))
    setCor((c) => (novo && (novo.cores as readonly string[]).includes(c) ? c : ''))
    setOutraCor(false)
  }

  const custoCentavos = custo.trim() ? lerReais(custo) : null
  const falta = [
    imeiInvalido && 'o IMEI certo (15 números)',
    !modelo && 'o iPhone',
    !capacidade && 'a capacidade',
    !cor.trim() && 'a cor',
    (custoCentavos === null || custoCentavos < 0) && 'quanto você pagou',
  ].filter(
    Boolean,
  ) as string[]
  const pronto = falta.length === 0
  const resumo = m ? [m.nome, capacidade && rotuloCapacidade(Number(capacidade)), cor.trim(), condicao === 'lacrado' ? 'Lacrado' : 'Seminovo'].filter(Boolean).join(' · ') : ''

  async function continuar(e: FormEvent) {
    e.preventDefault()
    if (!pronto || !m || salvando) return
    setErro(null)
    if (!navigator.onLine) return setErro('Sem internet agora. Para cadastrar pela Loja, conecte e tente de novo.')
    if (!/^[A-Z]{1,3}[0-9]{2,4}$/.test(codigoFinal)) return setErro(`Código inválido. Use letra e número, como ${codigoSugerido}.`)
    if ((codigosUsados ?? []).includes(codigoFinal)) return setErro(`O código ${codigoFinal} já está em uso. Escolha outro.`)
    const cap = Number(capacidade)
    if (!m.capacidades.includes(cap)) return setErro(`O ${m.nome} não existe com ${rotuloCapacidade(cap)}. Escolha a capacidade de novo.`)

    setSalvando(true)
    const id = crypto.randomUUID()
    const corFinal = cor.trim()
    const { error } = await supabase.from('aparelhos').insert({
      id,
      nome: `${m.nome} ${rotuloCapacidade(cap)} ${corFinal}`.toUpperCase(),
      modelo: m.nome,
      cor: corFinal,
      capacidade_gb: cap,
      condicao: condicao === 'lacrado' ? 'novo' : 'seminovo',
      data_compra: hojeNoBrasil(),
      custo_compra: (custoCentavos ?? 0) / 100,
      custos_extras: [],
      imei: imeiDigitos.length === 15 && !imeiInvalido ? imeiDigitos : null,
      ...(bateriaLida !== null && condicao === 'seminovo' ? { bateria_saude: bateriaLida } : {}),
    })
    if (error) {
      setSalvando(false)
      return setErro(mensagemErroAmigavel(error))
    }

    // O banco cria o rascunho da Loja sozinho quando o aparelho entra no estoque.
    const { data: rascunho } = await supabase.from('vitrine_aparelhos').select('id, codigo').eq('aparelho_id', id).maybeSingle()
    if (!rascunho) {
      const { data: pend } = await supabase.from('vitrine_pendencias').select('motivo').eq('aparelho_id', id).maybeSingle()
      setSalvando(false)
      return setErro(
        `O aparelho foi salvo no estoque, mas não entrou na Loja${pend?.motivo ? `: ${pend.motivo}` : ''}. Ele aparece em Avisos para você corrigir.`,
      )
    }
    // Garante exatamente o que foi escolhido nos toques (modelo, capacidade, cor, condição e código).
    const mudanca = { modelo_slug: m.slug, capacidade_gb: cap, cor: corFinal, condicao, ...(rascunho.codigo !== codigoFinal ? { codigo: codigoFinal } : {}) }
    const { error: erroAjuste } = await supabase.from('vitrine_aparelhos').update(mudanca).eq('id', rascunho.id)
    if (erroAjuste && 'codigo' in mudanca) {
      // Código ocupado por outro aparelho ao mesmo tempo: fica com o que o banco escolheu.
      const { codigo: _c, ...semCodigo } = mudanca
      void _c
      await supabase.from('vitrine_aparelhos').update(semCodigo).eq('id', rascunho.id)
    }
    navigate(`/estoque/vitrine/${rascunho.id}`, { state: { cadastrado: `${m.nome} ${rotuloCapacidade(cap)} ${corFinal}` }, replace: true })
  }

  return (
    <div className="mx-auto max-w-xl space-y-6 pb-8">
      <Link to="/estoque/vitrine" className="-ml-1 inline-flex min-h-11 items-center rounded-2xl px-1 text-[17px] font-semibold text-slate-700 hover:text-slate-900">
        ← Loja
      </Link>
      <div>
        <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-grafite">Cadastrar aparelho</h2>
        <p className="mt-1 text-[14.5px] text-suave">Escolha o aparelho em poucos toques. Na próxima tela entram as fotos, o vídeo, a bateria e o preço.</p>
      </div>

      {v.carregando && !v.painel ? (
        <LoadingSpinner />
      ) : (
        <form onSubmit={continuar} className="space-y-6 rounded-3xl border border-linha bg-papel p-5 sm:p-6">
          <Etapa titulo="IMEI" nota="Leia pela câmera e o app já escolhe o modelo quando você tiver um igual. Nunca aparece para o cliente.">
            <div className="flex items-center gap-2">
              <label htmlFor="n-imei" className="sr-only">
                IMEI
              </label>
              <input
                id="n-imei"
                className={`${inputClass} flex-1 ${imeiInvalido ? 'border-loss' : ''}`}
                inputMode="numeric"
                autoComplete="off"
                placeholder="15 números (opcional agora)"
                maxLength={20}
                value={imei}
                onChange={(e) => {
                  setImei(e.target.value)
                  setNotaImei(null)
                }}
              />
              <BotaoLerImei aoLer={aoLerImei} />
            </div>
            <div className="mt-3">
              <BotaoLerPrint aoLer={aoLerPrint} />
            </div>
            {bateriaLida !== null && condicao === 'seminovo' && (
              <p className="mt-2 text-[13px] text-suave" data-bateria-lida>
                Bateria {bateriaLida}% (do print) vai junto no cadastro.
              </p>
            )}
            {imeiInvalido && <p className="mt-2 text-[13px] text-loss">Esse IMEI tem algum número errado. Confira de novo.</p>}
            {repetido && (
              <p className="mt-2 rounded-2xl border border-alerta/30 bg-alerta/5 px-3 py-2 text-[13px] text-alerta" data-imei-repetido>
                Esse IMEI já está cadastrado: {repetido.nome ?? 'outro aparelho'}. Confira antes de continuar.
              </p>
            )}
            {notaImei && (
              <p className="mt-2 rounded-2xl bg-vitrine px-3 py-2 text-[13.5px] text-grafite" data-nota-imei>
                {notaImei}
              </p>
            )}
          </Etapa>

          <Etapa titulo="Qual iPhone?">
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
              {geracoes.map((x) => (
                <Opcao key={x.slug} name="n-geracao" value={x.slug} marcado={geracao === x.slug} aoEscolher={() => escolherGeracao(x)}>
                  {semIphone(x.nome)}
                </Opcao>
              ))}
            </div>
          </Etapa>

          {g && g.modelos.length > 1 && (
            <Etapa titulo="Qual versão?">
              <div className="flex flex-wrap gap-2">
                {g.modelos.map((x) => (
                  <Opcao key={x.slug} name="n-modelo" value={x.slug} marcado={modelo === x.slug} aoEscolher={() => escolherModelo(x.slug)}>
                    {semIphone(x.nome)}
                  </Opcao>
                ))}
              </div>
            </Etapa>
          )}

          {m && (
            <Etapa titulo="Capacidade">
              <div className="flex flex-wrap gap-2">
                {capacidades.map((c) => (
                  <Opcao key={c} name="n-capacidade" value={String(c)} marcado={capacidade === String(c)} aoEscolher={() => setCapacidade(String(c))}>
                    {rotuloCapacidade(c)}
                  </Opcao>
                ))}
              </div>
            </Etapa>
          )}

          {m && (
            <Etapa titulo="Cor" nota="As cores que a Apple lançou para este modelo.">
              <div className="flex flex-wrap gap-2">
                {oficiais.map((c) => (
                  <Opcao
                    key={c}
                    name="n-cor"
                    value={c}
                    marcado={!outraCor && cor === c}
                    aoEscolher={() => {
                      setOutraCor(false)
                      setCor(c)
                    }}
                  >
                    {c}
                  </Opcao>
                ))}
                <Opcao
                  name="n-cor"
                  value="outra"
                  marcado={outraCor}
                  aoEscolher={() => {
                    setOutraCor(true)
                    setCor('')
                  }}
                >
                  Outra
                </Opcao>
              </div>
              {outraCor && (
                <div className="mt-3">
                  <label htmlFor="cor-outra" className="sr-only">
                    Nome da cor
                  </label>
                  <input id="cor-outra" className={inputClass} value={cor} onChange={(e) => setCor(e.target.value)} maxLength={40} autoComplete="off" placeholder="Escreva a cor" autoFocus />
                </div>
              )}
            </Etapa>
          )}

          {m && (
            <Etapa titulo="Condição">
              <div className="grid grid-cols-2 gap-2">
                <Opcao name="n-condicao" value="seminovo" marcado={condicao === 'seminovo'} aoEscolher={() => setCondicao('seminovo')}>
                  Seminovo
                </Opcao>
                <Opcao name="n-condicao" value="lacrado" marcado={condicao === 'lacrado'} aoEscolher={() => setCondicao('lacrado')}>
                  Lacrado
                </Opcao>
              </div>
            </Etapa>
          )}

          {m && (
            <div className="min-w-0">
              <label htmlFor="custo-compra" className="mb-2 block text-[14px] font-medium">
                Quanto você pagou (R$)
              </label>
              <p className="-mt-1 mb-2 text-[13px] text-suave">Só você vê. Entra no estoque e na conta do lucro.</p>
              <input
                id="custo-compra"
                className={inputClass}
                inputMode="decimal"
                autoComplete="off"
                placeholder="Ex.: 2.300"
                value={custo}
                onChange={(e) => setCusto(e.target.value)}
              />
              {custo.trim() !== '' && custoCentavos === null && <p className="mt-1.5 text-[13px] text-loss">Confira o valor (ex.: 2.300 ou 2300,50).</p>}
            </div>
          )}

          <div className="border-t border-linha pt-5">
            {mudarCodigo ? (
              <div>
                <label htmlFor="codigo-novo" className="mb-2 block text-[14px] font-medium">
                  Código
                </label>
                <input
                  id="codigo-novo"
                  className={inputClass}
                  value={codigo ?? codigoSugerido}
                  onChange={(e) => setCodigo(e.target.value.toUpperCase())}
                  maxLength={7}
                  autoCapitalize="characters"
                  autoComplete="off"
                />
                <p className="mt-1.5 text-[13px] text-suave">Letra e número, como {codigoSugerido}. Se o aparelho já tem código na sua planilha, use o mesmo.</p>
              </div>
            ) : (
              <p className="flex items-center justify-between gap-3 text-[14.5px]">
                <span>
                  <span className="text-suave">Código</span> <span className="font-medium">{codigoFinal}</span>
                </span>
                <button type="button" onClick={() => setMudarCodigo(true)} className="text-[14px] text-suave underline underline-offset-4 hover:text-grafite">
                  Mudar
                </button>
              </p>
            )}
          </div>

          {resumo && (
            <p className="rounded-2xl bg-vitrine px-4 py-3 text-[14.5px]" aria-live="polite">
              <span className="text-suave">Vai cadastrar: </span>
              <span className="font-medium">{resumo}</span>
            </p>
          )}

          {erro && <ErrorMessage message={erro} />}
          <div>
            <button
              type="submit"
              disabled={salvando || !pronto}
              className="inline-flex h-12 w-full items-center justify-center rounded-full bg-grafite px-5 text-[15px] font-medium text-creme hover:bg-brand-hover disabled:cursor-not-allowed disabled:bg-[#9a9895]"
            >
              {salvando ? 'Criando…' : 'Continuar'}
            </button>
            {!pronto && (
              <p className="mt-2 text-center text-[13px] text-suave" aria-live="polite">
                Falta {falta.length === 1 && falta[0] === 'quanto você pagou' ? 'dizer' : 'escolher'} {falta.join(', ').replace(/, ([^,]*)$/, ' e $1')}.
              </p>
            )}
          </div>
        </form>
      )}
    </div>
  )
}
