// Backup criptografado da loja (fila aprovada pelo Pedro, 25/12/2026).
// Um arquivo com todos os registros da loja, trancado com uma senha que só o Pedro sabe:
// PBKDF2-SHA256 (600 mil voltas) para tirar a chave da senha + AES-GCM 256 (cifra com selo de integridade).
// A senha nunca sai do aparelho nem fica guardada. "Conferir backup" abre o arquivo e mostra o que tem, sem gravar nada no banco.

export const TABELAS_BACKUP = [
  'lojas',
  'loja_membros',
  'configuracoes',
  'identidade_visual',
  'aparelhos',
  'aparelho_eventos',
  'acessorios',
  'categorias',
  'fornecedores',
  'lotes_compra',
  'depreciacao_modelos',
  'vendas',
  'venda_itens',
  'venda_pagamentos',
  'venda_trade_ins',
  'clientes',
  'cashback_lancamentos',
  'contas_pagar',
  'orcamentos_gastos',
  'contas_receber',
  'retiradas',
  'despesas_gerais',
  'consignacoes',
  'conferencias_compra',
  'conferencia_fotos',
  'comprovantes_venda',
  'pix_conferidos',
  'avisos_programados',
  'fontes_renda',
  'fontes_renda_valores',
  'checklists_mesada',
  'checklist_mesada_itens',
  'carteiras_investimento',
  'plataformas',
  'vitrine_lojas',
  'vitrine_lojas_privado',
  'vitrine_aparelhos',
  'vitrine_fotos',
  'vitrine_avisos',
  'vitrine_eventos',
  'precos_mercado_historico',
] as const

/** Nomes que aparecem para o Pedro no resumo (as tabelas que importam primeiro). */
export const NOMES_TABELAS: Partial<Record<(typeof TABELAS_BACKUP)[number], string>> = {
  aparelhos: 'Aparelhos',
  vendas: 'Vendas',
  venda_itens: 'Itens vendidos',
  venda_pagamentos: 'Pagamentos das vendas',
  clientes: 'Clientes',
  contas_pagar: 'Contas a pagar',
  contas_receber: 'Contas a receber',
  consignacoes: 'Consignados',
  comprovantes_venda: 'Notas emitidas',
  acessorios: 'Acessórios',
  vitrine_aparelhos: 'Anúncios da Loja',
  retiradas: 'Retiradas',
  fornecedores: 'Fornecedores',
  conferencias_compra: 'Conferências de compra',
}

export const ITERACOES_PADRAO = 600_000
const FORMATO = 'phoneitz-backup'
export const EXTENSAO = '.phoneitz'
/** A senha do arquivo protegido é escolha de quem usa (pedido do Pedro, 30/12/2026): só não pode ficar vazia. */
export const SENHA_MINIMA = 1

export interface DadosBackup {
  formato: 'phoneitz-backup-dados'
  versao: 1
  criado_em: string
  loja: { id: string | null; nome: string | null }
  tabelas: Record<string, unknown[]>
  /** Tabelas que não deu para ler (sem permissão ou que não existem nesta loja). */
  puladas: string[]
}

export interface Envelope {
  formato: typeof FORMATO
  versao: 1
  criado_em: string
  kdf: { nome: 'PBKDF2'; hash: 'SHA-256'; iteracoes: number; sal: string }
  cifra: { nome: 'AES-GCM'; iv: string }
  compressao: 'gzip' | 'nenhuma'
  dados: string
}

export class ErroBackup extends Error {
  motivo: 'senha' | 'formato' | 'navegador'
  constructor(motivo: 'senha' | 'formato' | 'navegador', mensagem: string) {
    super(mensagem)
    this.motivo = motivo
  }
}

/* ---------- base64 sem estourar a pilha em arquivo grande ---------- */
export function paraBase64(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}
export function deBase64(b64: string): Uint8Array {
  const s = atob(b64)
  const out = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i)
  return out
}

function subtle(): SubtleCrypto {
  const s = globalThis.crypto?.subtle
  if (!s) throw new ErroBackup('navegador', 'Este navegador não tem criptografia. Abra o painel pelo Chrome ou Safari atualizado.')
  return s
}

async function transformar(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const saida = new Blob([bytes as BlobPart]).stream().pipeThrough(stream as unknown as ReadableWritablePair<Uint8Array, Uint8Array>)
  return new Uint8Array(await new Response(saida).arrayBuffer())
}

/** O cabeçalho entra como "dado associado": mexer em qualquer campo dele faz o arquivo não abrir. */
function cabecalho(e: Omit<Envelope, 'dados'>): Uint8Array {
  return new TextEncoder().encode(JSON.stringify([e.formato, e.versao, e.criado_em, e.kdf.nome, e.kdf.hash, e.kdf.iteracoes, e.kdf.sal, e.cifra.nome, e.cifra.iv, e.compressao]))
}

async function chaveDaSenha(senha: string, sal: Uint8Array, iteracoes: number, uso: KeyUsage[]): Promise<CryptoKey> {
  const base = await subtle().importKey('raw', new TextEncoder().encode(senha.normalize('NFC')), 'PBKDF2', false, ['deriveKey'])
  return subtle().deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sal as BufferSource, iterations: iteracoes }, base, { name: 'AES-GCM', length: 256 }, false, uso)
}

export async function criptografar(dados: DadosBackup, senha: string, iteracoes = ITERACOES_PADRAO): Promise<string> {
  if (senha.length < SENHA_MINIMA) throw new ErroBackup('senha', 'Escolha uma senha para o arquivo.')
  const sal = globalThis.crypto.getRandomValues(new Uint8Array(16))
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12))
  let bytes: Uint8Array = new TextEncoder().encode(JSON.stringify(dados))
  const gzip = typeof CompressionStream !== 'undefined'
  if (gzip) bytes = await transformar(bytes, new CompressionStream('gzip'))
  const base: Omit<Envelope, 'dados'> = {
    formato: FORMATO,
    versao: 1,
    criado_em: dados.criado_em,
    kdf: { nome: 'PBKDF2', hash: 'SHA-256', iteracoes, sal: paraBase64(sal) },
    cifra: { nome: 'AES-GCM', iv: paraBase64(iv) },
    compressao: gzip ? 'gzip' : 'nenhuma',
  }
  const chave = await chaveDaSenha(senha, sal, iteracoes, ['encrypt'])
  const cifrado = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv: iv as BufferSource, additionalData: cabecalho(base) as BufferSource }, chave, bytes as BufferSource))
  const envelope: Envelope = { ...base, dados: paraBase64(cifrado) }
  return JSON.stringify(envelope)
}

export function lerEnvelope(texto: string): Envelope {
  let e: Envelope
  try {
    e = JSON.parse(texto) as Envelope
  } catch {
    throw new ErroBackup('formato', 'Este arquivo não é um backup da PhoneItz.')
  }
  const ok =
    e &&
    e.formato === FORMATO &&
    e.versao === 1 &&
    e.kdf?.nome === 'PBKDF2' &&
    e.kdf.hash === 'SHA-256' &&
    Number.isInteger(e.kdf.iteracoes) &&
    e.kdf.iteracoes >= 100_000 &&
    e.kdf.iteracoes <= 10_000_000 &&
    typeof e.kdf.sal === 'string' &&
    e.cifra?.nome === 'AES-GCM' &&
    typeof e.cifra.iv === 'string' &&
    (e.compressao === 'gzip' || e.compressao === 'nenhuma') &&
    typeof e.dados === 'string' &&
    typeof e.criado_em === 'string'
  if (!ok) throw new ErroBackup('formato', 'Este arquivo não é um backup da PhoneItz (ou é de uma versão que este painel não conhece).')
  return e
}

export async function descriptografar(texto: string, senha: string): Promise<DadosBackup> {
  const e = lerEnvelope(texto)
  let bytes: Uint8Array
  try {
    const chave = await chaveDaSenha(senha, deBase64(e.kdf.sal), e.kdf.iteracoes, ['decrypt'])
    const { dados: _d, ...base } = e
    bytes = new Uint8Array(await subtle().decrypt({ name: 'AES-GCM', iv: deBase64(e.cifra.iv) as BufferSource, additionalData: cabecalho(base) as BufferSource }, chave, deBase64(e.dados) as BufferSource))
  } catch (erro) {
    if (erro instanceof ErroBackup) throw erro
    throw new ErroBackup('senha', 'Senha errada, ou o arquivo foi alterado depois de criado.')
  }
  if (e.compressao === 'gzip') bytes = await transformar(bytes, new DecompressionStream('gzip'))
  const dados = JSON.parse(new TextDecoder().decode(bytes)) as DadosBackup
  if (dados?.formato !== 'phoneitz-backup-dados' || typeof dados.tabelas !== 'object') throw new ErroBackup('formato', 'O arquivo abriu, mas o conteúdo não é de um backup da PhoneItz.')
  return dados
}

export interface ResumoBackup {
  criado_em: string
  loja: string | null
  total: number
  tabelas: number
  linhas: { tabela: string; nome: string; quantidade: number }[]
  puladas: string[]
}

export function resumoDoBackup(d: DadosBackup): ResumoBackup {
  const linhas = Object.entries(d.tabelas).map(([tabela, rows]) => ({ tabela, nome: NOMES_TABELAS[tabela as keyof typeof NOMES_TABELAS] ?? tabela, quantidade: Array.isArray(rows) ? rows.length : 0 }))
  const importantes = Object.keys(NOMES_TABELAS)
  linhas.sort((a, b) => {
    const ia = importantes.indexOf(a.tabela), ib = importantes.indexOf(b.tabela)
    return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib) || a.tabela.localeCompare(b.tabela)
  })
  return { criado_em: d.criado_em, loja: d.loja?.nome ?? null, total: linhas.reduce((t, l) => t + l.quantidade, 0), tabelas: linhas.length, linhas, puladas: d.puladas ?? [] }
}

export function nomeDoArquivo(criadoEm: string): string {
  const d = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Fortaleza', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(criadoEm))
  return `Backup PhoneItz ${d}${EXTENSAO}`
}

/* ---------- Leitura do banco (só o que a pessoa pode ver: a segurança do banco decide) ---------- */
interface ClienteLeitura {
  from: (t: string) => {
    select: (c: string) => {
      order: (col: string) => { range: (a: number, b: number) => PromiseLike<{ data: unknown[] | null; error: unknown }> }
      range: (a: number, b: number) => PromiseLike<{ data: unknown[] | null; error: unknown }>
    }
  }
}

const PAGINA = 1000

async function lerTabela(db: ClienteLeitura, tabela: string): Promise<unknown[] | null> {
  const linhas: unknown[] = []
  let ordenar = true
  for (let de = 0; de < 200_000; de += PAGINA) {
    let r = ordenar ? await db.from(tabela).select('*').order('id').range(de, de + PAGINA - 1) : await db.from(tabela).select('*').range(de, de + PAGINA - 1)
    if (r.error && ordenar && de === 0) {
      ordenar = false
      r = await db.from(tabela).select('*').range(de, de + PAGINA - 1)
    }
    if (r.error) return de === 0 ? null : linhas
    const pagina = r.data ?? []
    linhas.push(...pagina)
    if (pagina.length < PAGINA) break
  }
  return linhas
}

export async function lerDadosDaLoja(db: unknown, aoAvancar?: (feitas: number, total: number, tabela: string) => void, agora = new Date()): Promise<DadosBackup> {
  const cliente = db as ClienteLeitura
  const tabelas: Record<string, unknown[]> = {}
  const puladas: string[] = []
  let feitas = 0
  for (const t of TABELAS_BACKUP) {
    aoAvancar?.(feitas, TABELAS_BACKUP.length, t)
    const linhas = await lerTabela(cliente, t)
    if (linhas === null) puladas.push(t)
    else tabelas[t] = linhas
    feitas++
  }
  aoAvancar?.(feitas, TABELAS_BACKUP.length, '')
  const loja = (tabelas.lojas?.[0] ?? null) as { id?: string; nome?: string } | null
  return { formato: 'phoneitz-backup-dados', versao: 1, criado_em: agora.toISOString(), loja: { id: loja?.id ?? null, nome: loja?.nome ?? null }, tabelas, puladas }
}

/* ---------- Lembrete semanal (guardado neste aparelho) ---------- */
const CHAVE_ULTIMO = 'phoneitz-ultimo-backup'

export function lerUltimoBackup(): string | null {
  try {
    const v = localStorage.getItem(CHAVE_ULTIMO)
    return v && !Number.isNaN(Date.parse(v)) ? v : null
  } catch {
    return null
  }
}

export function marcarBackupFeito(quando = new Date()): void {
  try {
    localStorage.setItem(CHAVE_ULTIMO, quando.toISOString())
    window.dispatchEvent(new Event('phoneitz-backup'))
  } catch {
    /* sem espaço: o lembrete volta a aparecer, o arquivo já foi gerado */
  }
}
