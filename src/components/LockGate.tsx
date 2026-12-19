import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Fingerprint, Lock } from 'lucide-react'
import { useApp } from '../hooks/useApp'
import { lockSupportedHere, unlock } from '../lib/appLock'
import { platform } from '../lib/platform'
import { Button } from './ui'

/** Dopo quanto tempo in background l'app si blocca di nuovo. */
const RELOCK_AFTER_MS = 30_000

/** Se il blocco è attivo (Android e Windows), nasconde l'app finché l'utente non si identifica. */
export function LockGate({ children }: { children: ReactNode }) {
  const { ready, settings } = useApp()
  const enabled = lockSupportedHere && settings.appLock
  const [locked, setLocked] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const hiddenAt = useRef<number | null>(null)

  const tryUnlock = useCallback(async () => {
    setBusy(true)
    setError(null)
    try {
      await unlock()
      setLocked(false)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }, [])

  // All'avvio chiede subito lo sblocco. Se il blocco viene attivato dopo (l'utente si è appena identificato
  // per attivarlo) non va richiesto una seconda volta.
  const started = useRef(false)
  useEffect(() => {
    if (!ready) return
    if (!started.current) {
      started.current = true
      if (enabled) void tryUnlock()
    } else if (enabled) setLocked(false)
  }, [ready, enabled])

  // Windows: con l'app sbloccata prepara la finestra D-Flight (prima no: non deve rubare il focus a Windows Hello)
  useEffect(() => {
    if (platform !== 'windows' || !ready || (enabled && locked)) return
    const t = setTimeout(() => void import('@tauri-apps/api/core').then(({ invoke }) => invoke('dflight_prewarm')).catch(() => undefined), 2000)
    return () => clearTimeout(t)
  }, [ready, enabled, locked])

  // Si riblocca se l'app è rimasta in background più di 30 secondi
  useEffect(() => {
    if (!enabled) return
    const on = () => {
      if (document.visibilityState === 'hidden') hiddenAt.current = Date.now()
      else if (hiddenAt.current && Date.now() - hiddenAt.current > RELOCK_AFTER_MS) {
        hiddenAt.current = null
        setLocked(true)
        void tryUnlock()
      }
    }
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [enabled, tryUnlock])

  if (!ready) return null
  if (!enabled || !locked) return <>{children}</>

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-5 px-8 text-center">
      <img src={`${import.meta.env.BASE_URL}icon-192.png`} alt="" className="size-16 rounded-[16px] shadow-card" />
      <div>
        <h1 className="flex items-center justify-center gap-2 text-xl font-semibold">
          <Lock className="size-5 text-primary" aria-hidden /> Skyplan è bloccata
        </h1>
        <p className="mt-1 text-sm text-muted">
          {platform === 'windows' ? 'Usa la tua passkey (Windows Hello) per entrare.' : 'Usa impronta, volto o il PIN del telefono per entrare.'}
        </p>
      </div>
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
      <Button variant="primary" icon={Fingerprint} onClick={tryUnlock} loading={busy}>
        Sblocca
      </Button>
    </main>
  )
}
