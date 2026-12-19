/**
 * Windows: accesso nel browser di sistema (OAuth con PKCE e ritorno su 127.0.0.1).
 * Lo scambio del codice e il refresh token sono gestiti dal lato Rust (src-tauri/src/google.rs);
 * il refresh token è custodito in Gestione credenziali di Windows, mai nel codice web.
 */
import { invoke } from '@tauri-apps/api/core'
import { AuthRequiredError, type AuthProvider, type GoogleAccount } from './types'

interface TokenResult {
  access_token: string
  expires_at: number
}

let cached: TokenResult | null = null

const asError = (e: unknown) => new Error(typeof e === 'string' ? e : String((e as Error)?.message ?? e))

export const windowsAuth: AuthProvider = {
  async signIn(): Promise<GoogleAccount> {
    try {
      const r = await invoke<{ email: string; name: string; access_token: string; expires_at: number }>('google_sign_in')
      cached = { access_token: r.access_token, expires_at: r.expires_at }
      return { email: r.email, name: r.name }
    } catch (e) {
      throw asError(e)
    }
  },

  async accessToken(): Promise<string> {
    if (cached && cached.expires_at - 60_000 > Date.now()) return cached.access_token
    try {
      cached = await invoke<TokenResult>('google_access_token')
      return cached.access_token
    } catch (e) {
      const msg = String(e)
      if (msg.includes('AUTH_REQUIRED')) throw new AuthRequiredError()
      throw asError(e)
    }
  },

  cancelSignIn(): void {
    void invoke('google_cancel_sign_in')
  },

  async signOut(): Promise<void> {
    cached = null
    await invoke('google_sign_out').catch(() => undefined)
  },
}
