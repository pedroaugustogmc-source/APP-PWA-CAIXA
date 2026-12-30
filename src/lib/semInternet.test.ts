import { describe, expect, it } from 'vitest'
import { classificar, criarFetchComCache, CODIGO_SEM_INTERNET, usuarioDoToken } from './semInternet'

const SB = 'https://x.supabase.co'
const token = (sub: string) => `Bearer h.${btoa(JSON.stringify({ sub })).replace(/=+$/, '')}.s`

describe('modo sem internet', () => {
  it('separa leitura, gravação e o que não é do banco', () => {
    expect(classificar(`${SB}/rest/v1/aparelhos?select=*`, 'GET')).toEqual({ tipo: 'leitura' })
    expect(classificar(`${SB}/rest/v1/aparelhos?select=*`, 'HEAD')).toEqual({ tipo: 'leitura' })
    expect(classificar(`${SB}/rest/v1/aparelhos`, 'POST').tipo).toBe('gravacao')
    expect(classificar(`${SB}/rest/v1/aparelhos?id=eq.1`, 'PATCH').tipo).toBe('gravacao')
    expect(classificar(`${SB}/rest/v1/aparelhos?id=eq.1`, 'DELETE').tipo).toBe('gravacao')
    expect(classificar(`${SB}/rest/v1/rpc/phoneitz_current_loja_id`, 'POST')).toEqual({ tipo: 'leitura', rpc: 'phoneitz_current_loja_id' })
    expect(classificar(`${SB}/rest/v1/rpc/phoneitz_concluir_venda`, 'POST')).toEqual({ tipo: 'gravacao', rpc: 'phoneitz_concluir_venda' })
    expect(classificar(`${SB}/auth/v1/token?grant_type=refresh_token`, 'POST').tipo).toBe('fora')
    expect(classificar(`${SB}/storage/v1/object/vitrine/x.webp`, 'GET').tipo).toBe('fora')
  })

  it('lê quem está logado pelo token, sem quebrar com token ruim', () => {
    expect(usuarioDoToken(token('u-1'))).toBe('u-1')
    expect(usuarioDoToken('Bearer lixo')).toBe('anon')
    expect(usuarioDoToken(null)).toBe('anon')
  })

  it('com internet: tudo passa direto, igual a antes', async () => {
    const chamadas: string[] = []
    const f = criarFetchComCache(async (u, i) => (chamadas.push(`${i?.method ?? 'GET'} ${u}`), new Response('[1]', { status: 200 })))
    expect(await (await f(`${SB}/rest/v1/aparelhos`, { headers: { authorization: token('u') } })).text()).toBe('[1]')
    expect((await f(`${SB}/rest/v1/aparelhos`, { method: 'POST', body: '{}' })).status).toBe(200)
    expect((await f(`${SB}/auth/v1/user`)).status).toBe(200)
    expect(chamadas).toHaveLength(3)
  })

  it('sem internet: gravar volta um erro claro (nada fica pela metade)', async () => {
    const f = criarFetchComCache(async () => {
      throw new TypeError('Failed to fetch')
    })
    const r = await f(`${SB}/rest/v1/rpc/phoneitz_concluir_venda`, { method: 'POST', body: '{}' })
    expect(r.status).toBe(504)
    expect((await r.json()).code).toBe(CODIGO_SEM_INTERNET)
  })

  it('sem internet e nada guardado: leitura volta o mesmo erro claro', async () => {
    const f = criarFetchComCache(async () => {
      throw new TypeError('Failed to fetch')
    })
    const r = await f(`${SB}/rest/v1/vendas?select=*`, { headers: { authorization: token('u') } })
    expect(r.status).toBe(504)
    expect((await r.json()).code).toBe(CODIGO_SEM_INTERNET)
  })

  it('erro que não é de rede (ex.: cancelado) continua sendo erro', async () => {
    const f = criarFetchComCache(async () => {
      throw new DOMException('cancelado', 'AbortError')
    })
    await expect(f(`${SB}/rest/v1/vendas`, {})).rejects.toThrow('cancelado')
  })
})
