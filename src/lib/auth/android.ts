/** Android: accesso con l'account Google del telefono (Credential Manager), tramite @capgo/capacitor-social-login. */
import { registerPlugin } from '@capacitor/core'
import { SocialLogin } from '@capgo/capacitor-social-login'
import { AuthRequiredError, type AuthProvider, type GoogleAccount } from './types'

interface DriveAuth {
  authorize(o: { interactive: boolean }): Promise<{ accessToken: string }>
}
const driveAuth = registerPlugin<DriveAuth>('DriveAuth')

let ready: Promise<void> | null = null

function init(): Promise<void> {
  const webClientId = import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID
  if (!webClientId) return Promise.reject(new Error('Accesso Google non configurato in questa build (manca VITE_GOOGLE_WEB_CLIENT_ID).'))
  ready ??= SocialLogin.initialize({ google: { webClientId, mode: 'online' } })
  return ready
}

const friendly = (e: unknown): Error => {
  const msg = String((e as Error)?.message ?? e)
  if (/cancel/i.test(msg)) return new Error('Accesso annullato.')
  if (/network|connect/i.test(msg)) return new Error('Nessuna connessione: riprova quando sei online.')
  if (/no credentials|no account/i.test(msg)) return new Error('Nessun account Google sul telefono: aggiungilo nelle impostazioni di Android.')
  if (/developer console|10:|28444/i.test(msg)) return new Error('Configurazione Google non valida per questa app (controlla la guida nel README).')
  return new Error(`Accesso con Google non riuscito: ${msg}`)
}

export const androidAuth: AuthProvider = {
  async signIn(): Promise<GoogleAccount> {
    await init()
    try {
      // 1) account del telefono (nome ed email)  2) permesso per Drive, con la schermata di Google se serve
      const res = await SocialLogin.login({ provider: 'google', options: { scopes: ['email', 'profile'] } })
      const profile = (res.result as { profile?: { email: string | null; name: string | null } }).profile
      await driveAuth.authorize({ interactive: true })
      return { email: profile?.email ?? '', name: profile?.name ?? '' }
    } catch (e) {
      throw friendly(e)
    }
  },

  async accessToken(): Promise<string> {
    try {
      return (await driveAuth.authorize({ interactive: false })).accessToken
    } catch (e) {
      const msg = String((e as Error)?.message ?? e)
      throw new AuthRequiredError(`Accesso a Google scaduto: accedi di nuovo. (${msg})`)
    }
  },

  async signOut(): Promise<void> {
    await init()
    await SocialLogin.logout({ provider: 'google' }).catch(() => undefined)
  },
}
