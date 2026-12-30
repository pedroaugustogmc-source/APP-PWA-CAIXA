// Ficha do aparelho do jeito que o CLIENTE pode ver (modo apresentação e laudo).
// Nada de custo, lucro, IMEI (nem parte dele), dono de consignado ou dado do painel.

import { lerPecas, ROTULO_ACOMPANHA, ROTULO_ESTADO, ROTULO_PECA, type Acompanha, type Estado } from './vitrine'

export interface AparelhoDaFicha {
  condicao: string
  estado: string | null
  detalhe_estado: string | null
  bateria_saude: number | null
  bateria_ciclos: number | null
  face_id_ok: boolean | null
  face_id_detalhe: string | null
  pecas: unknown
  versao: string | null
  chip: string | null
  imei_consultado: boolean
  imei_consultado_em: string | null
  acompanha: unknown
  garantia_texto: string | null
}

const VERSAO: Record<string, string> = { brasil: 'Brasil', importado: 'Importado' }
const CHIP: Record<string, string> = { fisico_esim: 'Chip físico e eSIM', so_esim: 'Só eSIM' }

/** Linhas da ficha que o cliente vê (testável sem tela). */
export function fichaDoCliente(a: AparelhoDaFicha, garantiaPadrao: string | null): { rotulo: string; valor: string }[] {
  const linhas: { rotulo: string; valor: string }[] = []
  const lacrado = a.condicao === 'lacrado'
  linhas.push({ rotulo: 'Estado', valor: lacrado ? 'Lacrado' : a.estado ? ROTULO_ESTADO[a.estado as Estado] : 'Seminovo' })
  if (!lacrado && a.detalhe_estado?.trim()) linhas.push({ rotulo: 'Detalhe', valor: a.detalhe_estado.trim() })
  if (!lacrado && a.bateria_saude != null) linhas.push({ rotulo: 'Saúde da bateria', valor: `${a.bateria_saude}%${a.bateria_ciclos ? ` · ${a.bateria_ciclos} ciclos` : ''}` })
  if (!lacrado && a.face_id_ok != null) linhas.push({ rotulo: 'Face ID', valor: a.face_id_ok ? 'Funcionando' : a.face_id_detalhe?.trim() || 'Não funciona' })
  if (!lacrado) {
    const pecas = lerPecas(a.pecas)
    linhas.push({
      rotulo: 'Peças',
      valor: pecas.length ? pecas.map((p) => `${ROTULO_PECA[p.peca]}: ${p.status === 'original' ? 'original' : p.status === 'usada' ? 'original usada' : p.status === 'nao_original' ? 'paralela' : 'não informada'}`).join(' · ') : 'Nenhuma peça trocada',
    })
  }
  if (a.versao) linhas.push({ rotulo: 'Versão', valor: VERSAO[a.versao] ?? a.versao })
  if (a.chip) linhas.push({ rotulo: 'Chip', valor: CHIP[a.chip] ?? a.chip })
  if (a.imei_consultado && a.imei_consultado_em) {
    const [ano, mes, dia] = a.imei_consultado_em.slice(0, 10).split('-')
    linhas.push({ rotulo: 'IMEI', valor: `Regular, consultado na Anatel em ${dia}/${mes}/${ano}` })
  }
  const acompanha = ((Array.isArray(a.acompanha) ? a.acompanha : []) as Acompanha[]).map((x) => ROTULO_ACOMPANHA[x]).filter(Boolean)
  if (acompanha.length) linhas.push({ rotulo: 'Acompanha', valor: acompanha.join(', ') })
  const garantia = a.garantia_texto?.trim() || garantiaPadrao?.trim() || ''
  if (garantia) linhas.push({ rotulo: 'Garantia', valor: garantia })
  return linhas
}

