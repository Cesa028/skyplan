/**
 * Windows: blocco dell'app con passkey (Windows Hello: impronta, volto o PIN di Windows).
 * La passkey viene creata e custodita da Windows su questo PC; qui salviamo solo il suo identificativo pubblico.
 * Come sul telefono, il blocco protegge l'apertura dell'app: i dati sul dispositivo non sono cifrati da Skyplan.
 */
const KEY = 'skyplan-passkey-id'

const toB64 = (buf: ArrayBuffer): string => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const fromB64 = (s: string): Uint8Array<ArrayBuffer> => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}
const random = (n: number): Uint8Array<ArrayBuffer> => crypto.getRandomValues(new Uint8Array(n))

export async function passkeySupported(): Promise<boolean> {
  try {
    return !!window.PublicKeyCredential && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())
  } catch {
    return false
  }
}

export const hasPasskey = (): boolean => !!localStorage.getItem(KEY)

export function forgetPasskey(): void {
  localStorage.removeItem(KEY)
}

function readableError(e: unknown): Error {
  const name = (e as DOMException)?.name
  if (name === 'NotAllowedError' || name === 'AbortError') return new Error('Sblocco annullato o non riconosciuto. Riprova.')
  if (name === 'InvalidStateError') return new Error('Esiste già una passkey di Skyplan su questo PC.')
  if (name === 'NotSupportedError' || name === 'SecurityError') return new Error('Windows Hello non è disponibile in questa finestra.')
  return new Error('Non sono riuscito a usare la passkey. Riprova.')
}

/** Crea la passkey di Skyplan su questo PC (Windows chiede impronta, volto o PIN). */
/** Porta la finestra di Skyplan in primo piano: Windows Hello compare sopra di lei e non deve perdere il focus. */
async function bringToFront(): Promise<void> {
  try {
    const { invoke } = await import('@tauri-apps/api/core')
    await invoke('focus_main')
  } catch {
    /* fuori da Tauri non serve */
  }
}

export async function createPasskey(): Promise<void> {
  await bringToFront()
  try {
    const cred = (await navigator.credentials.create({
      publicKey: {
        challenge: random(32),
        rp: { name: 'Skyplan', id: location.hostname },
        user: { id: random(16), name: 'skyplan', displayName: 'Skyplan' },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
        timeout: 60_000,
      },
    })) as PublicKeyCredential | null
    if (!cred) throw new Error('nessuna credenziale')
    localStorage.setItem(KEY, toB64(cred.rawId))
  } catch (e) {
    throw readableError(e)
  }
}

/** Chiede la passkey: risolve se Windows riconosce l'utente. */
export async function unlockWithPasskey(): Promise<void> {
  const id = localStorage.getItem(KEY)
  if (!id) throw new Error('Passkey non configurata.')
  await bringToFront()
  try {
    const got = await navigator.credentials.get({
      publicKey: {
        challenge: random(32),
        rpId: location.hostname,
        allowCredentials: [{ type: 'public-key', id: fromB64(id), transports: ['internal'] }],
        userVerification: 'required',
        timeout: 60_000,
      },
    })
    if (!got) throw new Error('nessuna risposta')
  } catch (e) {
    throw readableError(e)
  }
}
