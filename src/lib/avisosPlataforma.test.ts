import { describe, expect, it } from 'vitest'
import { contarImportantes, diasEntre, montarAvisos, proximaOcorrencia, tempoRelativo, type EntradaAvisos } from './avisosPlataforma'

const AGORA = Date.parse('2026-12-24T12:00:00-03:00')

function entrada(extra: Partial<EntradaAvisos> = {}): EntradaAvisos {
  return {
    hoje: '2026-12-24',
    agora: AGORA,
    contasPagar: [],
    contasReceber: [],
    aparelhosEmEstoque: [],
    diasParado: 30,
    loja: null,
    programados: [],
    ...extra,
  }
}

describe('montarAvisos', () => {
  it('financeiro: atrasada e hoje são urgentes, até 3 dias é atenção, depois disso não aparece, paga não aparece', () => {
    const r = montarAvisos(
      entrada({
        contasPagar: [
          { id: 'a', descricao: 'Aluguel', valor: 800, data_vencimento: '2026-12-20', status: 'pendente' },
          { id: 'b', descricao: 'Internet', valor: 100, data_vencimento: '2026-12-24', status: 'pendente' },
          { id: 'c', descricao: 'Luz', valor: 200, data_vencimento: '2026-12-27', status: 'pendente' },
          { id: 'd', descricao: 'Água', valor: 90, data_vencimento: '2026-12-28', status: 'pendente' },
          { id: 'e', descricao: 'Paga', valor: 50, data_vencimento: '2026-12-20', status: 'pago' },
        ],
      }),
    )
    expect(r.map((a) => a.chave)).toEqual(['pagar:a', 'pagar:b', 'pagar:c'])
    expect(r[0]).toMatchObject({ nivel: 'urgente', titulo: 'Conta atrasada', area: 'financeiro' })
    expect(r[0]!.texto).toContain('há 4 dias')
    expect(r[1]!.titulo).toBe('Conta vence hoje')
    expect(r[2]).toMatchObject({ nivel: 'atencao', titulo: 'Conta vence em 3 dias' })
  })

  it('receber: dia de receber e atrasado pedem atenção; nome do cliente aparece', () => {
    const r = montarAvisos(
      entrada({
        contasReceber: [
          { id: 'r1', descricao: 'Parcela 2', cliente_nome: 'Maria Silva', valor: 500, data_vencimento: '2026-12-24', status: 'pendente' },
          { id: 'r2', descricao: 'Parcela 1', cliente_nome: null, valor: 300, data_vencimento: '2026-12-26', status: 'pendente' },
        ],
      }),
    )
    expect(r[0]).toMatchObject({ titulo: 'Dia de receber', nivel: 'atencao' })
    expect(r[0]!.texto.startsWith('Maria Silva: Parcela 2')).toBe(true)
    expect(r[1]).toMatchObject({ titulo: 'Recebe em 2 dias', nivel: 'info' })
  })

  it('parados viram um aviso só, com os mais antigos primeiro', () => {
    const r = montarAvisos(
      entrada({
        aparelhosEmEstoque: [
          { id: '1', nome: 'IPHONE 13', modelo: null, data_compra: '2026-11-01' },
          { id: '2', nome: 'IPHONE 14', modelo: null, data_compra: '2026-10-01' },
          { id: '3', nome: 'IPHONE 15', modelo: null, data_compra: '2026-12-20' },
        ],
      }),
    )
    expect(r).toHaveLength(1)
    expect(r[0]!.titulo).toBe('2 aparelhos parados há mais de 30 dias')
    expect(r[0]!.texto.startsWith('IPHONE 14 (84 dias)')).toBe(true)
  })

  it('cliente esperando: com aparelho em mãos é urgente e traz o WhatsApp pronto', () => {
    const pedido = { id: 'p1', nome: 'João Pedro', criado_em: '2026-12-20T10:00:00Z', observacao: null, whatsapp: '5599999999999', modelo_slug: 'iphone-13', linha: null, capacidade_gb: 128, avisado_em: null }
    const r = montarAvisos(
      entrada({
        loja: {
          rascunhos: 2,
          pendencias: [],
          reservasEsquecidas: [],
          clientes: [
            { aviso: { pedido, chegou: { id: 'v', codigo: 'A01', slug: 's', status: 'disponivel', modelo_slug: 'iphone-13', capacidade_gb: 128, cor: 'Azul' }, mensagem: 'm', link: 'https://wa.me/5599999999999?text=m' }, oque: 'iPhone 13 de 128 GB' },
            { aviso: { pedido: { ...pedido, id: 'p2', nome: 'Ana' }, chegou: null, mensagem: 'm', link: 'x' }, oque: 'iPhone 14' },
          ],
          desfechos: [],
          whatsappFaltando: true,
        },
      }),
    )
    const chegou = r.find((a) => a.chave === 'cliente:p1')!
    expect(chegou).toMatchObject({ nivel: 'urgente', area: 'clientes', titulo: 'João está esperando e você tem o aparelho' })
    expect(chegou.externo?.href).toContain('wa.me')
    expect(r.find((a) => a.chave === 'cliente:p2')!.titulo).toBe('Ana espera iPhone 14')
    expect(r.some((a) => a.chave === 'rascunhos' && a.titulo === '2 aparelhos esperando fotos e preço')).toBe(true)
    expect(r.some((a) => a.chave === 'whatsapp-loja')).toBe(true)
    expect(r.every((a) => !JSON.stringify(a).includes('IMEI'))).toBe(true)
  })

  it('programado só aparece quando chega a hora e some quando concluído', () => {
    const base = { titulo: 'Ligar pro fornecedor', detalhe: null, area: 'tarefas' as const, repetir: 'nunca' as const, concluido_em: null }
    const r = montarAvisos(
      entrada({
        programados: [
          { ...base, id: 'x', quando: '2026-12-24T09:00:00-03:00' },
          { ...base, id: 'y', quando: '2026-12-25T09:00:00-03:00' },
          { ...base, id: 'z', quando: '2026-12-23T09:00:00-03:00', concluido_em: '2026-12-23T10:00:00-03:00' },
        ],
      }),
    )
    expect(r.map((a) => a.chave)).toEqual(['programado:x'])
    expect(r[0]).toMatchObject({ programadoId: 'x', nivel: 'urgente', area: 'tarefas' })
    expect(contarImportantes(r)).toBe(1)
  })
})

describe('apoio', () => {
  it('diasEntre', () => {
    expect(diasEntre('2026-12-24', '2026-12-27')).toBe(3)
    expect(diasEntre('2026-12-24', '2026-12-20')).toBe(-4)
  })

  it('proximaOcorrencia pula para depois de agora', () => {
    const q = new Date(2026, 11, 20, 9, 0)
    const agora = new Date(2026, 11, 24, 12, 0)
    expect(proximaOcorrencia(q, 'nunca', agora)).toBeNull()
    expect(proximaOcorrencia(q, 'diario', agora)!.getDate()).toBe(25)
    expect(proximaOcorrencia(q, 'semanal', agora)!.getDate()).toBe(27)
    const fim = proximaOcorrencia(new Date(2026, 0, 31, 9, 0), 'mensal', new Date(2026, 1, 1))!
    expect([fim.getMonth(), fim.getDate()]).toEqual([1, 28])
  })

  it('tempoRelativo', () => {
    expect(tempoRelativo('2026-12-24T11:30:00-03:00', AGORA)).toBe('há 30 min')
    expect(tempoRelativo('2026-12-22T12:00:00-03:00', AGORA)).toBe('há 2 dias')
    expect(tempoRelativo('2026-12-26T12:00:00-03:00', AGORA)).toBe('em 2 dias')
  })
})
