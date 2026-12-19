/**
 * Accesso D-Flight salvato sul dispositivo (Windows: Gestione credenziali; Android: Keystore) e apertura della mappa
 * con login automatico. La password non torna mai nel codice web: si può solo salvarla, cambiarla o cancellarla.
 */
import { registerPlugin } from '@capacitor/core'
import { platform } from './platform'

interface DflightPlugin {
  savedUser(): Promise<{ user: string | null }>
  saveCredentials(o: { user: string; password: string }): Promise<void>
  clearCredentials(): Promise<void>
  open(): Promise<void>
}
const androidPlugin = registerPlugin<DflightPlugin>('Dflight')

export const dflightAutologinSupported = platform === 'windows' || platform === 'android'

const tauri = async <T,>(cmd: string, args?: Record<string, unknown>): Promise<T> => (await import('@tauri-apps/api/core')).invoke<T>(cmd, args)
const msg = (e: unknown) => (typeof e === 'string' ? e : String((e as Error)?.message ?? e))

export async function savedDflightUser(): Promise<string | null> {
  if (platform === 'android') return (await androidPlugin.savedUser()).user
  if (platform === 'windows') return (await tauri<string | null>('dflight_saved_user')) ?? null
  return null
}

export async function saveDflightCredentials(user: string, password: string): Promise<void> {
  try {
    if (platform === 'android') await androidPlugin.saveCredentials({ user, password })
    else if (platform === 'windows') await tauri('dflight_save_credentials', { user, password })
  } catch (e) {
    throw new Error(msg(e))
  }
}

export async function clearDflightCredentials(): Promise<void> {
  try {
    if (platform === 'android') await androidPlugin.clearCredentials()
    else if (platform === 'windows') await tauri('dflight_clear_credentials')
  } catch (e) {
    throw new Error(msg(e))
  }
}

/** Apre la mappa nella finestra di Skyplan. Restituisce false dove non c'è (browser): lì si usa il link normale. */
export async function openDflightWindow(): Promise<boolean> {
  if (platform === 'android') {
    await androidPlugin.open()
    return true
  }
  if (platform === 'windows') {
    await tauri('open_dflight')
    return true
  }
  return false
}
