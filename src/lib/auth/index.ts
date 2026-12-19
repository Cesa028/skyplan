import { platform } from '../platform'
import type { AuthProvider } from './types'

export * from './types'

/** Implementazione per la piattaforma attuale, oppure null nel browser (lì la sincronizzazione non c'è). */
export async function getAuth(): Promise<AuthProvider | null> {
  if (platform === 'android') return (await import('./android')).androidAuth
  if (platform === 'windows') return (await import('./windows')).windowsAuth
  return null
}
