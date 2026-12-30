// Modo sem internet (fila aprovada pelo Pedro, 25/12/2026).
// Toda leitura que deu certo fica guardada NESTE aparelho, criptografada (AES-GCM 256 com uma chave que o próprio
// navegador guarda e não deixa exportar). Sem internet, o painel mostra o que foi carregado por último e avisa no topo.
// Gravar (vender, cadastrar, pagar conta) fica bloqueado até a internet voltar, com uma mensagem clara: nada se perde
// pela metade. Sair da conta apaga tudo o que foi guardado. Em aparelho com "Manter conectado" desligado, nada é guardado.

const BANCO = 'phoneitz-sem-internet'
const RESPOSTAS = 'respostas'
const CHAVES = 'chave'
const LIMITE_ENTRADAS = 400
const LIMITE_BYTES = 3_000_000

/** RPCs que só leem (o resto das RPCs grava e fica bloqueado sem internet). */
const RPC_LEITURA = new Set(['phoneitz_current_loja_id', 'phoneitz_consignados_na_loja', 'vitrine_vendedor'])
const CABECALHOS = ['content-type', 'content-range', 'content-profile', 'preference-applied']

export const CODIGO_SEM_INTERNET = 'PHONEITZ_SEM_INTERNET'
export const EVENTO_SEM_INTERNET = 'phoneitz-sem-internet'

export interface Classificacao {
  tipo: 'fora' | 'leitura' | 'gravacao'
  rpc?: string
}

/** O que é esta requisição: fora do banco (login, arquivos), leitura ou gravação. */
export function classificar(url: string, metodo: string): Classificacao {
  if (!/\/rest\/v1\//.test(url)) return { tipo: 'fora' }
  const m = metodo.toUpperCase()
  const rpc = url.match(/\/rest\/v1\/rpc\/([a-z0-9_]+)/i)?.[1]
  if (rpc) return { tipo: (m === 'GET' || m === 'HEAD' || RPC_LEITURA.has(rpc)) ? 'leitura' : 'gravacao', rpc }
  return { tipo: m === 'GET' || m === 'HEAD' ? 'leitura' : 'gravacao' }
}

/** Quem está logado (o "sub" do token), só para separar o guardado de cada pessoa no mesmo aparelho. */
export function usuarioDoToken(autorizacao: string | null | undefined): string {
  const t = autorizacao?.replace(/^Bearer\s+/i, '').split('.')[1]
  if (!t) return 'anon'
  try {
    const json = JSON.parse(atob(t.replace(/-/g, '+').replace(/_/g, '/')))
    return typeof json.sub === 'string' ? json.sub : 'anon'
  } catch {
    return 'anon'
  }
}

export function respostaSemInternet(): Response {
  return new Response(
    JSON.stringify({ code: CODIGO_SEM_INTERNET, message: 'Sem internet. Nada foi salvo: tente de novo quando a internet voltar.', details: null, hint: null }),
    { status: 504, headers: { "content-type": "application/json" } },
  )
}

function guardarPermitido(): boolean {
  try {
    return localStorage.getItem('phoneitz-manter-conectado') !== 'false'
  } catch {
    return false
  }
}

/* ---------- IndexedDB + chave que não sai do navegador ---------- */
let bancoAberto: Promise<IDBDatabase> | null = null
function abrir(): Promise<IDBDatabase> {
  bancoAberto ??= new Promise((ok, falha) => {
    if (typeof indexedDB === 'undefined') return falha(new Error('sem IndexedDB'))
    const r = indexedDB.open(BANCO, 1)
    r.onupgradeneeded = () => {
      const db = r.result
      if (!db.objectStoreNames.contains(RESPOSTAS)) db.createObjectStore(RESPOSTAS, { keyPath: 'id' }).createIndex('salvo_em', 'salvo_em')
      if (!db.objectStoreNames.contains(CHAVES)) db.createObjectStore(CHAVES)
    }
    r.onsuccess = () => ok(r.result)
    r.onerror = () => falha(r.error)
  })
  bancoAberto.catch(() => (bancoAberto = null))
  return bancoAberto
}

function pedido<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((ok, falha) => {
    r.onsuccess = () => ok(r.result)
    r.onerror = () => falha(r.error)
  })
}

let chaveCache: Promise<CryptoKey> | null = null
function chave(): Promise<CryptoKey> {
  chaveCache ??= (async () => {
    const db = await abrir()
    const atual = (await pedido(db.transaction(CHAVES).objectStore(CHAVES).get('aes'))) as CryptoKey | undefined
    if (atual) return atual
    const nova = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
    await pedido(db.transaction(CHAVES, 'readwrite').objectStore(CHAVES).put(nova, 'aes'))
    return nova
  })()
  chaveCache.catch(() => (chaveCache = null))
  return chaveCache
}

/** O endereço vira um resumo (SHA-256): nem os filtros da busca ficam legíveis no aparelho. */
async function idDe(usuario: string, metodo: string, url: string, corpo: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${usuario}\n${metodo}\n${url}\n${corpo}`))
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

interface Guardado {
  status: number
  cabecalhos: Record<string, string>
  corpo: string
}

let gravacoes = 0
// Ao sair da conta: o que estava a caminho não é guardado depois da limpeza.
let geracao = 0
let pausadoAte = 0
async function guardar(id: string, resposta: Response): Promise<void> {
  const minhaGeracao = geracao
  if (Date.now() < pausadoAte) return
  const corpo = await resposta.text()
  if (corpo.length > LIMITE_BYTES) return
  const cabecalhos: Record<string, string> = {}
  for (const c of CABECALHOS) {
    const v = resposta.headers.get(c)
    if (v) cabecalhos[c] = v
  }
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const dados = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await chave(), new TextEncoder().encode(JSON.stringify({ status: resposta.status, cabecalhos, corpo } satisfies Guardado)))
  const db = await abrir()
  if (minhaGeracao !== geracao || Date.now() < pausadoAte) return
  await pedido(db.transaction(RESPOSTAS, 'readwrite').objectStore(RESPOSTAS).put({ id, iv, dados, salvo_em: Date.now() }))
  if (++gravacoes % 25 === 0) await podar(db)
}

async function podar(db: IDBDatabase): Promise<void> {
  const loja = db.transaction(RESPOSTAS, 'readwrite').objectStore(RESPOSTAS)
  const total = await pedido(loja.count())
  if (total <= LIMITE_ENTRADAS) return
  let sobra = total - LIMITE_ENTRADAS
  await new Promise<void>((ok) => {
    const cursor = loja.index('salvo_em').openCursor()
    cursor.onsuccess = () => {
      const c = cursor.result
      if (!c || sobra <= 0) return ok()
      c.delete()
      sobra--
      c.continue()
    }
    cursor.onerror = () => ok()
  })
}

async function ler(id: string): Promise<(Guardado & { salvo_em: number }) | null> {
  const db = await abrir()
  const linha = (await pedido(db.transaction(RESPOSTAS).objectStore(RESPOSTAS).get(id))) as { iv: Uint8Array; dados: ArrayBuffer; salvo_em: number } | undefined
  if (!linha) return null
  const claro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: linha.iv as BufferSource }, await chave(), linha.dados)
  return { ...(JSON.parse(new TextDecoder().decode(claro)) as Guardado), salvo_em: linha.salvo_em }
}

/** Sair da conta: apaga tudo o que foi guardado neste aparelho (e a chave). */
export async function limparCacheSemInternet(): Promise<void> {
  geracao++
  pausadoAte = Date.now() + 8000
  try {
    const db = await abrir()
    await pedido(db.transaction(RESPOSTAS, 'readwrite').objectStore(RESPOSTAS).clear())
    await pedido(db.transaction(CHAVES, 'readwrite').objectStore(CHAVES).clear())
  } catch {
    /* nada guardado */
  }
  chaveCache = null
}

/* ---------- Estado (para o aviso no topo) ---------- */
let servidoDoAparelhoEm: number | null = null
export function dadosDoAparelhoEm(): number | null {
  return servidoDoAparelhoEm
}
function avisar(salvoEm: number | null, motivo: 'leitura' | 'gravacao') {
  if (salvoEm !== null) servidoDoAparelhoEm = salvoEm
  try {
    window.dispatchEvent(new CustomEvent(EVENTO_SEM_INTERNET, { detail: { salvoEm, motivo } }))
  } catch {
    /* fora do navegador */
  }
}
function voltouInternet() {
  if (servidoDoAparelhoEm === null) return
  servidoDoAparelhoEm = null
  try {
    window.dispatchEvent(new CustomEvent(EVENTO_SEM_INTERNET, { detail: { salvoEm: null, motivo: 'voltou' } }))
  } catch {
    /* fora do navegador */
  }
}

function semRede(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false
}
function ehFalhaDeRede(e: unknown): boolean {
  return e instanceof TypeError
}

/** fetch do Supabase com o modo sem internet. */
export function criarFetchComCache(fetchOriginal: typeof fetch = (...a) => fetch(...a)): typeof fetch {
  return async (entrada: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url
    const metodo = (init?.method ?? (entrada instanceof Request ? entrada.method : 'GET')).toUpperCase()
    const tipo = classificar(url, metodo)
    if (tipo.tipo === 'fora') return fetchOriginal(entrada, init)

    if (tipo.tipo === 'gravacao') {
      if (semRede()) {
        avisar(null, 'gravacao')
        return respostaSemInternet()
      }
      try {
        return await fetchOriginal(entrada, init)
      } catch (e) {
        if (!ehFalhaDeRede(e)) throw e
        avisar(null, 'gravacao')
        return respostaSemInternet()
      }
    }

    // Leitura
    const cabecalhos = new Headers(init?.headers ?? (entrada instanceof Request ? entrada.headers : undefined))
    const usuario = usuarioDoToken(cabecalhos.get('authorization'))
    const corpo = typeof init?.body === 'string' ? init.body : ''
    let id: string | null = null
    try {
      id = await idDe(usuario, metodo, url, corpo)
    } catch {
      id = null
    }
    if (!semRede()) {
      try {
        const r = await fetchOriginal(entrada, init)
        if (r.ok && id && usuario !== 'anon' && guardarPermitido()) void guardar(id, r.clone()).catch(() => undefined)
        voltouInternet()
        return r
      } catch (e) {
        if (!ehFalhaDeRede(e)) throw e
      }
    }
    if (id) {
      try {
        const g = await ler(id)
        if (g) {
          avisar(g.salvo_em, 'leitura')
          return new Response(metodo === 'HEAD' ? null : g.corpo, { status: g.status, headers: { ...g.cabecalhos, 'x-phoneitz-sem-internet': String(g.salvo_em) } })
        }
      } catch {
        /* guardado ilegível: segue como sem internet */
      }
    }
    avisar(null, 'leitura')
    return respostaSemInternet()
  }
}
