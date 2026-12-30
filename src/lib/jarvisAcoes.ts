import { supabase } from './supabase'
import type { LinhaPlanejada } from './gastosPlano'
import { mensagemErroAmigavel } from './erros'
import { mudarPreco } from './vitrineApi'
import { esquecerDadosJarvis } from './jarvisDados'
import { hojeNaLoja } from './avisosPlataforma'

// O que o JARVIS grava (pedido do Pedro, 25/12/2026: "QUERO QUE O JARVIS TENHA CONTROLE SOBRE TUDO").
// Nada é gravado sem o Pedro tocar em "Confirmar" no cartão que mostra exatamente o que vai mudar.
// Usa as mesmas tabelas e regras das telas (a loja e o usuário vêm da sessão; o banco confere a permissão).

export type AcaoGravar =
  | { tipo: 'conta_pagar'; descricao: string; valor: number; vencimento: string }
  | { tipo: 'conta_receber'; quem: string; descricao: string; valor: number; vencimento: string }
  | { tipo: 'marcar_paga'; id: string; descricao: string }
  | { tipo: 'marcar_recebida'; id: string; descricao: string }
  | { tipo: 'retirada'; valor: number; descricao: string | null }
  | { tipo: 'preco'; id: string; codigo: string; centavos: number }
  | { tipo: 'gasto'; valor: number; categoria: string; descricao: string; forma: string | null; data: string }
  | { tipo: 'gasto_planejado'; linhas: LinhaPlanejada[]; resumo: string }

const reais = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const dataBr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

export async function executarAcao(a: AcaoGravar): Promise<{ ok: boolean; texto: string }> {
  const hoje = hojeNaLoja()
  let erro: { message: string } | null = null
  let texto = ''
  switch (a.tipo) {
    case 'conta_pagar': {
      const r = await supabase.from('contas_pagar').insert({ descricao: a.descricao, valor: a.valor, data_vencimento: a.vencimento, recorrente: false, categoria: null, fornecedor_id: null, observacoes: null })
      erro = r.error
      texto = `Lancei em A pagar: ${a.descricao}, ${reais(a.valor)}, vence ${dataBr(a.vencimento)}.`
      break
    }
    case 'conta_receber': {
      const r = await supabase.from('contas_receber').insert({ cliente_nome: a.quem, descricao: a.descricao, valor: a.valor, data_vencimento: a.vencimento, recorrente: false, venda_id: null, cliente_contato: null, observacoes: null })
      erro = r.error
      texto = `Lancei em A receber: ${a.quem}, ${reais(a.valor)}, para ${dataBr(a.vencimento)}.`
      break
    }
    case 'marcar_paga': {
      const r = await supabase.from('contas_pagar').update({ status: 'quitada', data_pagamento: hoje }).eq('id', a.id)
      erro = r.error
      texto = `Marquei como paga: ${a.descricao}.`
      break
    }
    case 'marcar_recebida': {
      const r = await supabase.from('contas_receber').update({ status: 'quitada', data_recebimento: hoje }).eq('id', a.id)
      erro = r.error
      texto = `Marquei como recebida: ${a.descricao}.`
      break
    }
    case 'retirada': {
      const r = await supabase.from('retiradas').insert({ valor: a.valor, data: hoje, descricao: a.descricao })
      erro = r.error
      texto = `Registrei a retirada de ${reais(a.valor)}.`
      break
    }
    case 'gasto': {
      // Gasto = conta já paga (a mesma tabela de A pagar), igual ao lançamento da tela de Gastos.
      const r = await supabase.from('contas_pagar').insert({ descricao: a.descricao, categoria: a.categoria, valor: Math.round(a.valor * 100) / 100, data_vencimento: a.data, data_pagamento: a.data, status: 'quitada', recorrente: false, forma_pagamento: a.forma, fornecedor_id: null, observacoes: null })
      erro = r.error
      texto = `Lancei o gasto: ${a.descricao}, ${reais(a.valor)} em ${a.categoria}${a.data === hoje ? '' : `, no dia ${dataBr(a.data)}`}.`
      break
    }
    case 'gasto_planejado': {
      // Parcelado ou fixo: as mesmas contas que a tela de Gastos cria (as parcelas entram juntas ou nenhuma).
      const { lancarGastoPlanejado } = await import('./gastosApi')
      const r = await lancarGastoPlanejado(a.linhas, null)
      erro = r.error ? { message: r.error } : null
      texto = a.resumo
      break
    }
    case 'preco': {
      const r = await mudarPreco(a.id, a.centavos)
      erro = r.erro ? { message: r.erro } : null
      texto = `Preço do ${a.codigo} mudado para ${reais(a.centavos / 100)}.`
      break
    }
  }
  if (erro) return { ok: false, texto: mensagemErroAmigavel(erro) ?? 'Não consegui gravar agora. Tente de novo.' }
  esquecerDadosJarvis()
  return { ok: true, texto }
}
