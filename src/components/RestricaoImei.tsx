import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { LINK_CONSULTA_IMEI } from '../lib/integracoes'
import { hojeNaLoja } from '../lib/avisosPlataforma'

// Restrição do IMEI no Inventário (pedido do Pedro, 30/12/2026).
// A consulta oficial (Celular Legal, da Anatel) não tem acesso automático e pede um "não sou robô",
// então nenhum app consegue consultar sozinho. Aqui o app já diz se aquele IMEI foi consultado
// e, se não foi, abre a consulta oficial com o IMEI copiado e guarda o resultado que o Pedro marcar.

type Resultado = 'sem' | 'com'
const CHAVE = 'phoneitz-inventario-restricao'

function lerMarcados(): Record<string, { r: Resultado; em: string }> {
  try {
    const v = JSON.parse(sessionStorage.getItem(CHAVE) ?? '{}')
    return v && typeof v === 'object' ? v : {}
  } catch {
    return {}
  }
}

function dataBr(iso: string) {
  const [a, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}/${a}`
}

export function RestricaoImei({ imei, aparelhoId }: { imei: string; aparelhoId: string | null }) {
  // O componente é montado de novo a cada IMEI (key), então o estado começa limpo.
  const [vitrine, setVitrine] = useState<{ id: string; consultado: boolean; em: string | null } | null | 'carregando'>(aparelhoId ? 'carregando' : null)
  const [marcados, setMarcados] = useState(lerMarcados)
  const [abriu, setAbriu] = useState(false)
  const [copiado, setCopiado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    if (!aparelhoId) return
    let vivo = true
    void supabase
      .from('vitrine_aparelhos')
      .select('id, imei_consultado, imei_consultado_em')
      .eq('aparelho_id', aparelhoId)
      .is('excluido_em', null)
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        if (!vivo) return
        setVitrine(data ? { id: data.id, consultado: !!data.imei_consultado, em: data.imei_consultado_em } : null)
      })
    return () => {
      vivo = false
    }
  }, [aparelhoId])

  function guardar(r: Resultado) {
    const novo = { ...marcados, [imei]: { r, em: hojeNaLoja() } }
    setMarcados(novo)
    try {
      sessionStorage.setItem(CHAVE, JSON.stringify(novo))
    } catch {
      /* sem espaço: fica só na tela */
    }
  }

  async function marcar(r: Resultado) {
    setErro(null)
    guardar(r)
    if (r === 'sem' && vitrine && vitrine !== 'carregando') {
      const hoje = hojeNaLoja()
      const { error } = await supabase.from('vitrine_aparelhos').update({ imei_consultado: true, imei_consultado_em: hoje }).eq('id', vitrine.id)
      if (error) setErro('Não deu para gravar no anúncio agora. O resultado ficou anotado nesta tela.')
      else setVitrine({ ...vitrine, consultado: true, em: hoje })
    }
  }

  async function consultar() {
    try {
      await navigator.clipboard.writeText(imei)
      setCopiado(true)
    } catch {
      setCopiado(false)
    }
    window.open(LINK_CONSULTA_IMEI, '_blank', 'noopener,noreferrer')
    setAbriu(true)
  }

  if (vitrine === 'carregando') return <p className="mt-2 text-[13px] text-suave">Vendo a restrição…</p>

  const marcado = marcados[imei]
  if (marcado?.r === 'com')
    return (
      <div className="mt-2 rounded-2xl border border-loss/40 bg-loss/[0.06] px-3.5 py-3" data-restricao="com">
        <p className="text-[14px] font-semibold text-loss">Com restrição (bloqueado)</p>
        <p className="mt-0.5 text-[12.5px] leading-snug text-suave">Não venda este aparelho. Fale com quem vendeu para você e guarde o recibo de compra.</p>
        <button type="button" onClick={() => void consultar()} className="mt-2 text-[12.5px] font-medium text-grafite underline underline-offset-2">
          Consultar de novo
        </button>
      </div>
    )

  const consultadoEm = vitrine?.consultado ? vitrine.em : marcado?.r === 'sem' ? marcado.em : null
  if (consultadoEm || vitrine?.consultado)
    return (
      <div className="mt-2 rounded-2xl border border-profit/30 bg-profit/[0.06] px-3.5 py-3" data-restricao="sem">
        <p className="text-[14px] font-semibold text-profit">Sem restrição</p>
        <p className="mt-0.5 text-[12.5px] text-suave">{consultadoEm ? `Consultado na Anatel em ${dataBr(consultadoEm)}.` : 'Consultado na Anatel.'}</p>
        {erro && <p className="mt-1 text-[12.5px] text-loss">{erro}</p>}
      </div>
    )

  return (
    <div className="mt-2 rounded-2xl border border-stale/40 bg-stale/[0.07] px-3.5 py-3" data-restricao="nao-consultado">
      <p className="text-[14px] font-semibold text-grafite">Restrição ainda não consultada</p>
      <p className="mt-0.5 text-[12.5px] leading-snug text-suave">A consulta oficial é no site Celular Legal (Anatel), que pede o &quot;não sou robô&quot;. O app abre o site com o IMEI já copiado: é só colar.</p>
      <button
        type="button"
        onClick={() => void consultar()}
        className="mt-2.5 inline-flex min-h-11 w-full items-center justify-center rounded-full bg-grafite px-4 text-[14px] font-medium text-creme sm:w-auto"
        data-restricao-consultar
      >
        Consultar na Anatel
      </button>
      {abriu && (
        <div className="mt-3" data-restricao-resultado>
          <p className="text-[12.5px] text-suave">{copiado ? 'IMEI copiado. ' : ''}O que apareceu no site?</p>
          <div className="mt-1.5 flex gap-2">
            <button type="button" onClick={() => void marcar('sem')} className="min-h-11 flex-1 rounded-full border border-profit/50 px-3 text-[13.5px] font-medium text-profit" data-restricao-marcar="sem">
              Sem restrição
            </button>
            <button type="button" onClick={() => void marcar('com')} className="min-h-11 flex-1 rounded-full border border-loss/50 px-3 text-[13.5px] font-medium text-loss" data-restricao-marcar="com">
              Tem restrição
            </button>
          </div>
        </div>
      )}
      {!vitrine && aparelhoId && <p className="mt-2 text-[12px] text-suave">Este aparelho ainda não tem anúncio na Loja: o resultado fica anotado nesta tela.</p>}
      {erro && <p className="mt-1 text-[12.5px] text-loss">{erro}</p>}
    </div>
  )
}
