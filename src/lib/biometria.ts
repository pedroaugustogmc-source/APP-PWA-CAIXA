// Face ID / digital neste aparelho: trava o app instalado e só abre com o rosto
// ou a digital do dono do celular (WebAuthn, autenticador do próprio aparelho).
// Nada de biometria sai do celular: o aparelho só responde "é a pessoa certa".

const CHAVE = 'phoneitz-biometria'
const DESBLOQUEADO = 'phoneitz-biometria-ok'

interface Registro {
  userId: string
  credencialId: string
}

function paraBase64(buf: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(buf)))
}
function deBase64(texto: string): Uint8Array<ArrayBuffer> {
  const bruto = atob(texto)
  const saida = new Uint8Array(new ArrayBuffer(bruto.length))
  for (let i = 0; i < bruto.length; i++) saida[i] = bruto.charCodeAt(i)
  return saida
}
function lerRegistro(): Registro | null {
  try {
    const r = JSON.parse(localStorage.getItem(CHAVE) ?? 'null') as Registro | null
    return r && typeof r.credencialId === 'string' && typeof r.userId === 'string' ? r : null
  } catch {
    return null
  }
}

export async function aparelhoTemBiometria(): Promise<boolean> {
  try {
    return typeof PublicKeyCredential !== 'undefined' && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())
  } catch {
    return false
  }
}

export function biometriaLigada(userId: string): boolean {
  return lerRegistro()?.userId === userId
}

export function biometriaJaDesbloqueou(): boolean {
  try {
    return sessionStorage.getItem(DESBLOQUEADO) === '1'
  } catch {
    return false
  }
}

/** Quem acabou de entrar com a senha não precisa do Face ID na mesma abertura. */
export function marcarDesbloqueado() {
  try {
    sessionStorage.setItem(DESBLOQUEADO, '1')
  } catch {
    /* sem sessionStorage: pede de novo na próxima abertura */
  }
}

export async function ligarBiometria(userId: string, email: string): Promise<{ error: string | null }> {
  try {
    const cred = (await navigator.credentials.create({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        rp: { name: 'PhoneItz', id: window.location.hostname },
        user: { id: new TextEncoder().encode(userId).slice(0, 64), name: email, displayName: email },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
        timeout: 60000,
        attestation: 'none',
      },
    })) as PublicKeyCredential | null
    if (!cred) return { error: 'Não deu para ligar agora. Tente de novo.' }
    localStorage.setItem(CHAVE, JSON.stringify({ userId, credencialId: paraBase64(cred.rawId) } satisfies Registro))
    marcarDesbloqueado()
    return { error: null }
  } catch (e) {
    const nome = e instanceof DOMException ? e.name : ''
    if (nome === 'NotAllowedError') return { error: 'Cancelado. Quando quiser, toque em Ligar de novo.' }
    return { error: 'Este aparelho não deixou usar o Face ID ou a digital aqui.' }
  }
}

export function desligarBiometria() {
  localStorage.removeItem(CHAVE)
}

export async function desbloquearComBiometria(): Promise<boolean> {
  const r = lerRegistro()
  if (!r) return true
  try {
    const ok = await navigator.credentials.get({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        rpId: window.location.hostname,
        allowCredentials: [{ type: 'public-key', id: deBase64(r.credencialId) }],
        userVerification: 'required',
        timeout: 60000,
      },
    })
    if (ok) marcarDesbloqueado()
    return !!ok
  } catch {
    return false
  }
}
