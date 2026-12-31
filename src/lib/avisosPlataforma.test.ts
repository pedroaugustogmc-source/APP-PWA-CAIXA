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
  it('consignação: repasse ao dono (atrasado é urgente) e prazo vencendo; longe do prazo não aparece', () => {
    const base = { dono: 'José da Silva', aparelho: 'IPHONE 13 128 GB AZUL', repasse: null, repasse_ate: null }
    const r = montarAvisos(
      entrada({
        consignacoes: [
          { ...base, id: 'v1', codigo: 'CS-0001', status: 'vendido', vence_em: '2027-01-10', repasse: 1650, repasse_ate: '2026-12-23' },
          { ...base, id: 'v2', codigo: 'CS-0002', status: 'vendido', vence_em: '2027-01-10', repasse: 2025, repasse_ate: '2026-12-28' },
          { ...base, id: 'n1', codigo: 'CS-0003', status: 'na_loja', vence_em: '2026-12-26' },
          { ...base, id: 'n2', codigo: 'CS-0004', status: 'na_loja', vence_em: '2026-12-20' },
          { ...base, id: 'n3', codigo: 'CS-0005', status: 'na_loja', vence_em: '2027-01-10' },
        ],
      }),
    )
    const porChave = new Map(r.map((a) => [a.chave, a]))
    expect(porChave.get('repasse:v1')).toMatchObject({ nivel: 'urgente', titulo: 'Repasse ao dono atrasado', area: 'financeiro', link: '/estoque/consignados' })
    expect(porChave.get('repasse:v1')!.texto.replace(/\u00a0/g, ' ')).toBe('CS-0001 · José da Silva · IPHONE 13 128 GB AZUL · R$ 1.650,00 · era até 23/12')
    expect(porChave.get('repasse:v2')).toMatchObject({ nivel: 'atencao', titulo: 'Repasse ao dono' })
    expect(porChave.get('consignacao:n1')).toMatchObject({ nivel: 'atencao', titulo: 'Prazo da consignação vence em 2 dias', area: 'loja' })
    expect(porChave.get('consignacao:n2')).toMatchObject({ nivel: 'urgente', titulo: 'Prazo da consignação venceu' })
    expect(porChave.has('consignacao:n3')).toBe(false)
  })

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

  it('entregas agendadas aparecem nos Avisos: hoje e atrasada são urgentes; feita não aparece', () => {
    const r = montarAvisos(
      entrada({
        entregas: [
          { id: 'e1', cliente_nome: 'Ana', descricao: 'iPhone 13', quando: '2026-12-24T16:30:00-03:00', local: 'Shopping', status: 'agendada' },
          { id: 'e2', cliente_nome: 'Bia', descricao: 'iPhone 14', quando: '2026-12-25T10:00:00-03:00', local: '', status: 'agendada' },
          { id: 'e3', cliente_nome: 'Caio', descricao: 'iPhone 12', quando: '2026-12-24T08:00:00-03:00', local: 'Loja', status: 'agendada' },
          { id: 'e4', cliente_nome: 'Davi', descricao: 'iPhone 11', quando: '2026-12-28T10:00:00-03:00', local: '', status: 'agendada' },
          { id: 'e5', cliente_nome: 'Eva', descricao: 'iPhone 15', quando: '2026-12-24T18:00:00-03:00', local: '', status: 'feita' },
        ],
      }),
    )
    const t = (id: string) => r.find((a) => a.chave.startsWith(`entrega:${id}:`))
    expect(t('e1')).toMatchObject({ titulo: 'Entrega hoje às 16:30', nivel: 'urgente', link: '/vendas' })
    expect(t('e1')!.texto).toBe('Ana · iPhone 13 · Shopping')
    expect(t('e2')).toMatchObject({ titulo: 'Entrega amanhã às 10:00', nivel: 'atencao' })
    expect(t('e3')).toMatchObject({ titulo: 'Entrega atrasada', nivel: 'urgente' })
    expect(t('e4')).toMatchObject({ titulo: 'Entrega em 28/12 às 10:00', nivel: 'info' })
    expect(t('e5')).toBeUndefined()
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

describe('previsão de caixa nos avisos', () => {
  it('caixa negativo nos próximos 7 dias é urgente, com o link da previsão', () => {
    const [a] = montarAvisos(entrada({ caixaNegativo: { dia: '2026-12-28', saldo: -700 } }))
    expect(a).toMatchObject({
      chave: 'caixa-negativo:2026-12-28',
      area: 'financeiro',
      nivel: 'urgente',
      titulo: 'Caixa fica negativo em 28/12',
      link: '/financeiro/resumo#previsao',
      rotuloLink: 'Ver previsão',
    })
    expect(a!.texto.replace(/\u00a0/g, ' ')).toBe('Sem vender nada, o caixa chega a -R$ 700,00 com as contas marcadas. Venda antes dessa data ou adie uma conta.')
  })

  it('mais longe é atenção; hoje tem título próprio; sem previsão, nada', () => {
    expect(montarAvisos(entrada({ caixaNegativo: { dia: '2027-01-10', saldo: -50 } }))[0]).toMatchObject({ nivel: 'atencao', titulo: 'Caixa fica negativo em 10/01' })
    expect(montarAvisos(entrada({ caixaNegativo: { dia: '2026-12-24', saldo: -50 } }))[0]!.titulo).toBe('Caixa fica negativo hoje')
    expect(montarAvisos(entrada({ caixaNegativo: null }))).toEqual([])
    expect(montarAvisos(entrada({ caixaNegativo: { dia: '2027-03-01', saldo: -50 } }))).toEqual([])
  })
})

describe('backup da semana', () => {
  const backup = (ultimo: string | null) => montarAvisos(entrada({ backup: { ultimo } })).find((a) => a.chave === 'backup-da-semana')
  it('sem backup neste aparelho: lembra, sem contar no sino', () => {
    expect(backup(null)).toMatchObject({ nivel: 'info', area: 'tarefas', link: '/config#backup', rotuloLink: 'Fazer backup' })
  })
  it('feito há menos de 7 dias: não aparece; 7 a 13: lembra; 14 ou mais: pede atenção', () => {
    expect(backup('2026-12-20T12:00:00-03:00')).toBeUndefined()
    expect(backup('2026-12-17T11:00:00-03:00')).toMatchObject({ nivel: 'info', texto: 'O último backup neste aparelho foi há 7 dias. Baixe um novo: leva um minuto.' })
    expect(backup('2026-12-10T11:00:00-03:00')).toMatchObject({ nivel: 'atencao' })
  })
  it('quem não é dono não recebe o lembrete', () => {
    expect(montarAvisos(entrada()).some((a) => a.chave === 'backup-da-semana')).toBe(false)
  })
})

describe('limite do MEI', () => {
  const mei = (nivel: 'ok' | 'atencao' | 'perto' | 'passou' | 'passou_muito') =>
    montarAvisos(entrada({ mei: { faturado: 1, limite: 81000, nivel, texto: 'texto', ano: 2026 } })).find((a) => a.chave.startsWith('mei:'))
  it('abaixo de 70% não avisa', () => expect(mei('ok')).toBeUndefined())
  it('70% avisa em atenção; perto ou passou é urgente, com o link do limite', () => {
    expect(mei('atencao')).toMatchObject({ nivel: 'atencao', area: 'financeiro', link: '/financeiro/resumo#mei', titulo: 'Limite do MEI em 2026' })
    expect(mei('perto')?.nivel).toBe('urgente')
    expect(mei('passou_muito')?.nivel).toBe('urgente')
  })
})

describe('orçamento dos gastos (26/12/2026)', () => {
  const avisos = (o: NonNullable<EntradaAvisos['orcamentos']>) => montarAvisos(entrada({ orcamentos: o })).filter((a) => a.chave.startsWith('orcamento:'))
  it('sem orçamento em alerta, nada', () => expect(avisos([])).toEqual([]))
  it('passou: atenção, com o valor e o link dos gastos', () => {
    const [a] = avisos([{ categoria: 'Anúncios', total: 520, orcamento: 500, nivel: 'passou', chaveMes: '2026-12', mes: 'dezembro' }])
    expect(a).toMatchObject({ nivel: 'atencao', area: 'financeiro', titulo: 'Anúncios passou do orçamento', link: '/financeiro/gastos', chave: 'orcamento:2026-12:Anúncios:passou' })
    expect(a!.texto.replace(/\u00a0/g, ' ')).toBe('R$ 520,00 de R$ 500,00 em dezembro (104%).')
  })
  it('perto (80%): só informa', () => {
    const [a] = avisos([{ categoria: 'Garantia', total: 170, orcamento: 200, nivel: 'perto', chaveMes: '2026-12', mes: 'dezembro' }])
    expect(a).toMatchObject({ nivel: 'info', titulo: 'Garantia perto do orçamento' })
  })
})
