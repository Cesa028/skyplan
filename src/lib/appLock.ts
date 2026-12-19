/**
 * Blocco dell'app: impronta, volto o PIN del telefono su Android, passkey (Windows Hello) su Windows.
 * Protegge l'apertura dell'app: i dati sul dispositivo non sono cifrati da Skyplan.
 */
import { BiometricAuth, BiometryError, BiometryErrorType } from '@aparajita/capacitor-biometric-auth'
import { createPasskey, forgetPasskey, hasPasskey, passkeySupported, unlockWithPasskey } from './passkey'
import { platform } from './platform'

/** Su quali app esiste il blocco. */
export const lockSupportedHere = platform === 'android' || platform === 'windows'

export interface LockAvailability {
  available: boolean
  /** perché non è disponibile, in italiano */
  reason: string
}

export async function lockAvailability(): Promise<LockAvailability> {
  if (platform === 'windows') {
    return (await passkeySupported())
      ? { available: true, reason: '' }
      : { available: false, reason: 'Windows Hello non è configurato: aggiungi PIN, impronta o volto nelle impostazioni di Windows (Account → Opzioni di accesso).' }
  }
  if (platform !== 'android') return { available: false, reason: 'Il blocco dell\'app è disponibile nelle app Android e Windows.' }
  try {
    const r = await BiometricAuth.checkBiometry()
    if (r.isAvailable || r.deviceIsSecure) return { available: true, reason: '' }
    return { available: false, reason: 'Sul telefono non ci sono impronte, volto o PIN impostati: aggiungili nelle impostazioni di Android.' }
  } catch {
    return { available: false, reason: 'Impossibile verificare impronta o volto su questo telefono.' }
  }
}

/** Attiva il blocco: su Windows crea la passkey (serve una volta sola). */
export async function enableLock(): Promise<void> {
  // Su Windows creare la passkey richiede già Windows Hello: chiedere anche lo sblocco la farebbe comparire due volte
  if (platform === 'windows' && !hasPasskey()) return createPasskey()
  await unlock()
}

export function disableLock(): void {
  if (platform === 'windows') forgetPasskey()
}

/** Chiede impronta, volto, PIN o passkey. Risolve se l'utente è riconosciuto, altrimenti lancia un errore leggibile. */
export async function unlock(): Promise<void> {
  if (platform === 'windows') return unlockWithPasskey()
  try {
    await BiometricAuth.authenticate({
      reason: 'Sblocca Skyplan',
      androidTitle: 'Sblocca Skyplan',
      androidSubtitle: 'Usa impronta, volto o il PIN del telefono',
      allowDeviceCredential: true,
      cancelTitle: 'Annulla',
    })
  } catch (e) {
    if (e instanceof BiometryError) {
      if (e.code === BiometryErrorType.userCancel || e.code === BiometryErrorType.appCancel || e.code === BiometryErrorType.systemCancel)
        throw new Error('Sblocco annullato.')
      if (e.code === BiometryErrorType.biometryLockout) throw new Error('Troppi tentativi: riprova tra poco o usa il PIN del telefono.')
    }
    throw new Error('Non riconosciuto. Riprova.')
  }
}
