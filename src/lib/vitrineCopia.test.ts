import { describe, expect, it, vi } from 'vitest'

vi.mock('./supabase', () => ({ supabase: { storage: { from: () => ({ getPublicUrl: (c: string) => ({ data: { publicUrl: `https://fotos/${c}` } }) }) } } }))

const { celula, montarPlanilha } = await import('./vitrineCopia')

const base = {
  id: 'v1', loja_id: 'l', aparelho_id: 'e1', codigo: 'A01', slug: 'iphone-13-azul', modelo_slug: 'iphone-13', capacidade_gb: 128, cor: 'Azul',
  condicao: 'seminovo', estado: 'impecavel', detalhe_estado: 'sem marcas', bateria_saude: 88, bateria_ciclos: null, pecas: [], face_id_ok: true,
  face_id_detalhe: null, versao: 'brasil', chip: 'fisico_esim', imei_consultado: true, imei_consultado_em: '2026-12-20', foto_caixa_ok: false,
  acompanha: ['cabo'], garantia_texto: null, preco_centavos: 239000, preco_mudou_em: null, preco_anterior_centavos: null, video_caminho: null,
  video_capa: null, video_miniatura: null, video_largura: null, video_altura: null, video_duracao: null, status: 'disponivel',
  publicado_em: '2026-12-21T12:00:00Z', reservado_em: null, vendido_em: null, conferido_em: null, excluido_em: null,
  criado_em: '2026-12-20T12:00:00Z', atualizado_em: '2026-12-20T12:00:00Z',
} as never

describe('cópia de segurança da vitrine', () => {
  it('protege a planilha contra fórmula e escapa ponto e vírgula', () => {
    expect(celula('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`)
    expect(celula('a;b')).toBe('"a;b"')
    expect(celula(null)).toBe('')
  })

  it('traz custo, lucro, IMEI e lixeira, em ordem de código', () => {
    const texto = montarPlanilha(
      [
        { aparelho: { ...(base as object), id: 'v2', codigo: 'A10', excluido_em: '2026-12-22T12:00:00Z', status: 'rascunho' } as never, nomeModelo: 'iPhone 14', fotos: [], custoCentavos: 300000, vendidoCentavos: null, imei: null, compradoEm: null, observacao: null },
        { aparelho: base, nomeModelo: 'iPhone 13', fotos: [], custoCentavos: 203000, vendidoCentavos: null, imei: '356789012345678', compradoEm: '2026-12-10', observacao: 'risco leve' },
      ],
      'https://phoneitz.app',
    )
    const linhas = texto.replace('\uFEFF', '').trim().split('\r\n')
    expect(linhas[0]!.startsWith('Código;Aparelho;Situação')).toBe(true)
    expect(linhas[1]!.startsWith('A01;iPhone 13 128 GB Azul;Disponível;Seminovo;Impecável')).toBe(true)
    expect(linhas[1]).toContain(';2390,00;2030,00;;360,00;356789012345678;10/12/2026;risco leve;')
    expect(linhas[1]).toContain('https://phoneitz.app/loja/aparelho/iphone-13-azul')
    expect(linhas[2]).toContain('Na lixeira (era rascunho)')
  })
})
