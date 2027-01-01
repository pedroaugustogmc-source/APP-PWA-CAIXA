// Segurança da conta: esqueci a senha, código em 2 etapas (app autenticador),
// entrar com Google e regras de senha. Tudo pelo próprio Supabase Auth.
import { supabase } from './supabase'
import { mensagemErroAuth } from './erros'
import { senhaVazada } from './senhaVazada'
import { faltaNaSenha } from './regrasSenha'

/** Página que o link do e-mail de "esqueci a senha" abre. */
export const ROTA_NOVA_SENHA = '/nova-senha'

export { faltaNaSenha } from './regrasSenha'

export async function enviarLinkNovaSenha(email: string): Promise<{ error: string | null }> {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: `${window.location.origin}${ROTA_NOVA_SENHA}`,
  })
  // Por segurança, a resposta é a mesma exista ou não a conta: ninguém descobre quais e-mails têm cadastro.
  if (error && error.code !== 'user_not_found') return { error: mensagemErroAuth(error) }
  return { error: null }
}

export async function salvarNovaSenha(senha: string): Promise<{ error: string | null }> {
  const falta = faltaNaSenha(senha)
  if (falta.length) return { error: `A senha precisa ter ${falta.join(', ')}.` }
  if (await senhaVazada(senha)) return { error: 'Essa senha já apareceu em vazamentos conhecidos. Escolha outra senha.' }
  const { error } = await supabase.auth.updateUser({ password: senha })
  return { error: mensagemErroAuth(error) }
}

/** O Google só aparece na tela de login quando já está ligado no Supabase. */
export async function googleLigado(): Promise<boolean> {
  try {
    const url = import.meta.env.VITE_SUPABASE_URL
    const chave = import.meta.env.VITE_SUPABASE_ANON_KEY
    const r = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: chave } })
    if (!r.ok) return false
    const j = (await r.json()) as { external?: Record<string, boolean> }
    return j.external?.google === true
  } catch {
    return false
  }
}

export async function entrarComGoogle(): Promise<{ error: string | null }> {
  const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } })
  return { error: mensagemErroAuth(error) }
}

/* ---------- Código em 2 etapas (app autenticador: Google Authenticator, Authy, Senhas do iPhone) ---------- */

export interface CodigoCadastro {
  factorId: string
  qrSvg: string
  segredo: string
}

export async function codigoAtivo(): Promise<{ ativo: boolean; factorId: string | null }> {
  try {
    const { data, error } = await supabase.auth.mfa.listFactors()
    if (error || !data) return { ativo: false, factorId: null }
    const f = data.totp.find((x) => x.status === 'verified')
    return { ativo: !!f, factorId: f?.id ?? null }
  } catch {
    return { ativo: false, factorId: null }
  }
}

/** Precisa digitar o código agora? (conta com 2 etapas, entrou só com a senha) */
export async function precisaDoCodigo(): Promise<boolean> {
  try {
    const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
    if (error || !data) return false
    return data.nextLevel === 'aal2' && data.currentLevel !== 'aal2'
  } catch {
    // Sessão que o Supabase não consegue ler: não trava a tela (o banco continua protegido pelas regras de acesso).
    return false
  }
}

export async function comecarCodigo(): Promise<{ dados: CodigoCadastro | null; error: string | null }> {
  // Tira cadastros pela metade de tentativas anteriores, para não acumular.
  const { data: lista } = await supabase.auth.mfa.listFactors()
  for (const f of lista?.all ?? []) {
    if (f.factor_type === 'totp' && f.status !== 'verified') await supabase.auth.mfa.unenroll({ factorId: f.id })
  }
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: `PhoneItz ${new Date().toISOString().slice(0, 10)}` })
  if (error || !data?.totp) return { dados: null, error: mensagemErroAuth(error) ?? 'Não deu para começar agora. Tente de novo.' }
  return { dados: { factorId: data.id, qrSvg: data.totp.qr_code, segredo: data.totp.secret }, error: null }
}

export async function confirmarCodigo(factorId: string, codigo: string): Promise<{ error: string | null }> {
  const limpo = codigo.replace(/\D/g, '')
  if (limpo.length !== 6) return { error: 'O código tem 6 números.' }
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: limpo })
  if (error) return { error: 'Código errado ou vencido. Confira no app autenticador e digite o que está aparecendo agora.' }
  return { error: null }
}

export async function desligarCodigo(factorId: string): Promise<{ error: string | null }> {
  const { error } = await supabase.auth.mfa.unenroll({ factorId })
  return { error: error ? 'Para desligar, confirme o código primeiro (saia e entre de novo com o código).' : null }
}
