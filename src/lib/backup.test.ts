import { describe, expect, it } from 'vitest'
import { criptografar, deBase64, descriptografar, ErroBackup, lerDadosDaLoja, lerEnvelope, nomeDoArquivo, paraBase64, resumoDoBackup, TABELAS_BACKUP, type DadosBackup } from './backup'

const dados = (extra: Partial<DadosBackup> = {}): DadosBackup => ({
  formato: 'phoneitz-backup-dados',
  versao: 1,
  criado_em: '2026-12-26T01:10:00.000Z',
  loja: { id: 'l1', nome: 'PHONEITZ' },
  tabelas: {
    aparelhos: [{ id: 'a1', nome: 'IPHONE 13', imei: '356789012345678', custo_compra: 2000 }],
    vendas: [{ id: 'v1', cliente_nome: 'Ana Paula' }],
    clientes: [{ id: 'c1', nome: 'Ana Paula', telefone: '99981234567' }],
  },
  puladas: ['plataformas'],
  ...extra,
})
const RAPIDO = 100_000 // o teste usa menos voltas para não demorar; o app usa 600 mil

describe('backup criptografado', () => {
  it('ida e volta com a senha certa devolve tudo igual', async () => {
    const arquivo = await criptografar(dados(), 'senha-muito-boa-123', RAPIDO)
    const volta = await descriptografar(arquivo, 'senha-muito-boa-123')
    expect(volta).toEqual(dados())
  })

  it('o arquivo não mostra nada da loja: nem IMEI, nem nome de cliente, nem custo', async () => {
    const arquivo = await criptografar(dados(), 'senha-muito-boa-123', RAPIDO)
    for (const segredo of ['356789012345678', 'Ana Paula', 'IPHONE', '99981234567', 'custo_compra', 'PHONEITZ']) expect(arquivo).not.toContain(segredo)
    const e = lerEnvelope(arquivo)
    expect(e.kdf).toMatchObject({ nome: 'PBKDF2', hash: 'SHA-256', iteracoes: RAPIDO })
    expect(deBase64(e.kdf.sal)).toHaveLength(16)
    expect(deBase64(e.cifra.iv)).toHaveLength(12)
  })

  it('padrão de 600 mil voltas e sal e iv diferentes a cada backup', async () => {
    const a = lerEnvelope(await criptografar(dados(), 'senha-muito-boa-123'))
    const b = lerEnvelope(await criptografar(dados(), 'senha-muito-boa-123'))
    expect(a.kdf.iteracoes).toBe(600_000)
    expect(a.kdf.sal).not.toBe(b.kdf.sal)
    expect(a.cifra.iv).not.toBe(b.cifra.iv)
    expect(a.dados).not.toBe(b.dados)
  }, 30_000)

  it('senha errada não abre', async () => {
    const arquivo = await criptografar(dados(), 'senha-muito-boa-123', RAPIDO)
    await expect(descriptografar(arquivo, 'senha-muito-boa-124')).rejects.toMatchObject({ motivo: 'senha' })
  })

  it('arquivo alterado não abre (nem nos dados, nem no cabeçalho)', async () => {
    const arquivo = await criptografar(dados(), 'senha-muito-boa-123', RAPIDO)
    const e = JSON.parse(arquivo)
    const bytes = deBase64(e.dados)
    bytes[5] = bytes[5]! ^ 1
    await expect(descriptografar(JSON.stringify({ ...e, dados: paraBase64(bytes) }), 'senha-muito-boa-123')).rejects.toMatchObject({ motivo: 'senha' })
    await expect(descriptografar(JSON.stringify({ ...e, criado_em: '2020-01-01T00:00:00.000Z' }), 'senha-muito-boa-123')).rejects.toMatchObject({ motivo: 'senha' })
    await expect(descriptografar(JSON.stringify({ ...e, compressao: 'nenhuma' }), 'senha-muito-boa-123')).rejects.toBeInstanceOf(ErroBackup)
  })

  it('senha vazia é recusada, senha curta é escolha de quem usa; recusa arquivo que não é backup', async () => {
    await expect(criptografar(dados(), '', RAPIDO)).rejects.toMatchObject({ motivo: 'senha' })
    await expect(criptografar(dados(), '12', RAPIDO)).resolves.toBeTypeOf('string')
    expect(() => lerEnvelope('isso não é json')).toThrow(ErroBackup)
    expect(() => lerEnvelope(JSON.stringify({ formato: 'outra-coisa' }))).toThrow(ErroBackup)
    expect(() => lerEnvelope(JSON.stringify({ formato: 'phoneitz-backup', versao: 1, kdf: { nome: 'PBKDF2', hash: 'SHA-256', iteracoes: 10, sal: 'x' } }))).toThrow(ErroBackup)
  })

  it('arquivo grande (5 mil aparelhos) vai e volta', async () => {
    const muitos = Array.from({ length: 5000 }, (_, i) => ({ id: `a${i}`, nome: `IPHONE ${i % 17}`, imei: String(350000000000000 + i), obs: 'x'.repeat(40) }))
    const d = dados({ tabelas: { aparelhos: muitos } })
    const volta = await descriptografar(await criptografar(d, 'senha-muito-boa-123', RAPIDO), 'senha-muito-boa-123')
    expect(volta.tabelas.aparelhos).toHaveLength(5000)
    expect((volta.tabelas.aparelhos as { imei: string }[])[4999]!.imei).toBe('350000000004999')
  }, 30_000)

  it('resumo põe o que importa primeiro e conta tudo', () => {
    const r = resumoDoBackup(dados())
    expect(r.linhas.map((l) => l.nome)).toEqual(['Aparelhos', 'Vendas', 'Clientes'])
    expect(r.total).toBe(3)
    expect(r.puladas).toEqual(['plataformas'])
    expect(nomeDoArquivo('2026-12-26T01:10:00.000Z')).toBe('Backup PhoneItz 2026-12-25.phoneitz') // 22h10 em Imperatriz ainda é dia 25
  })

  it('lê todas as tabelas, de mil em mil, e anota as que não deu para ler', async () => {
    const pedidos: string[] = []
    const banco = {
      from: (t: string) => {
        const resposta = (de: number) => {
          pedidos.push(`${t}:${de}`)
          if (t === 'plataformas') return Promise.resolve({ data: null, error: { message: 'permission denied' } })
          if (t === 'aparelhos') return Promise.resolve({ data: Array.from({ length: de === 0 ? 1000 : de === 1000 ? 1000 : 3 }, (_, i) => ({ id: de + i })), error: null })
          if (t === 'lojas') return Promise.resolve({ data: [{ id: 'l1', nome: 'PHONEITZ' }], error: null })
          return Promise.resolve({ data: [], error: null })
        }
        return { select: () => ({ order: () => ({ range: (de: number) => resposta(de) }), range: (de: number) => resposta(de) }) }
      },
    }
    const passos: number[] = []
    const d = await lerDadosDaLoja(banco, (feitas) => passos.push(feitas), new Date('2026-12-26T01:10:00Z'))
    expect(d.tabelas.aparelhos).toHaveLength(2003)
    expect(d.puladas).toEqual(['plataformas'])
    expect(Object.keys(d.tabelas)).toHaveLength(TABELAS_BACKUP.length - 1)
    expect(d.loja).toEqual({ id: 'l1', nome: 'PHONEITZ' })
    expect(passos.at(-1)).toBe(TABELAS_BACKUP.length)
    expect(pedidos.filter((p) => p.startsWith('aparelhos'))).toEqual(['aparelhos:0', 'aparelhos:1000', 'aparelhos:2000'])
    expect(TABELAS_BACKUP).not.toContain('precos_mercado' as never)
    expect(TABELAS_BACKUP).not.toContain('push_subscriptions' as never)
  })
})
