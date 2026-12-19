/** Stato globale dell'app: impostazioni, luoghi, promemoria, sincronizzazione e notifiche (toast). */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import * as driveApi from '../lib/api/drive'
import { getAuth } from '../lib/auth'
import * as db from '../lib/db'
import { SyncService, type SyncState } from '../lib/syncService'
import { syncReminderNotifications } from '../lib/reminderNotify'
import type { Drone, Place, Reminder, Settings, ThemeChoice } from '../lib/types'

export interface Toast {
  id: number
  text: string
  tone: 'success' | 'error' | 'info'
  action?: { label: string; run: () => void }
}

interface AppState {
  ready: boolean
  settings: Settings
  updateSettings: (patch: Partial<Settings>) => Promise<void>
  places: Place[]
  currentPlace: Place
  selectPlace: (p: Place) => Promise<void>
  upsertPlace: (p: Place) => Promise<void>
  removePlace: (id: string) => Promise<void>
  reminders: Reminder[]
  updateReminder: (r: Reminder) => Promise<void>
  drones: Drone[]
  upsertDrone: (d: Drone) => Promise<void>
  removeDrone: (id: string) => Promise<void>
  toasts: Toast[]
  toast: (text: string, opts?: Partial<Omit<Toast, 'id' | 'text'>>) => void
  dismissToast: (id: number) => void
  reloadAll: () => Promise<void>
  /** cresce ogni volta che la sincronizzazione cambia i dati: le schermate ricaricano */
  dataVersion: number
  sync: SyncState
  signIn: () => Promise<void>
  /** null se la piattaforma non permette di annullare l'accesso */
  cancelSignIn: (() => void) | null
  signOut: (deleteRemote: boolean) => Promise<void>
  syncNow: () => Promise<void>
}

const INITIAL_SYNC: SyncState = { status: 'unavailable', account: null, lastSyncAt: null, error: null }

const Ctx = createContext<AppState | null>(null)

export function applyTheme(theme: ThemeChoice) {
  const resolved = theme === 'system' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : theme
  document.documentElement.dataset.theme = resolved
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolved === 'light' ? '#f2f5f9' : '#121214')
  try {
    localStorage.setItem('skyplan-theme', JSON.stringify(theme))
  } catch {
    /* modalità privata: il tema resta comunque applicato */
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [settings, setSettings] = useState<Settings>(db.DEFAULT_SETTINGS)
  const [places, setPlaces] = useState<Place[]>([])
  const [reminders, setReminders] = useState<Reminder[]>([])
  const [drones, setDrones] = useState<Drone[]>([])
  // Notifiche di sistema il giorno prima di ogni scadenza, comprese le assicurazioni dei droni (anche quelle arrivate da Google Drive)
  useEffect(() => {
    if (reminders.length) void syncReminderNotifications(reminders, false, drones).catch(() => undefined)
  }, [reminders, drones])
  const [toasts, setToasts] = useState<Toast[]>([])
  const toastSeq = useRef(0)
  const [dataVersion, setDataVersion] = useState(0)
  const [sync, setSync] = useState<SyncState>(INITIAL_SYNC)
  const syncRef = useRef<SyncService | null>(null)

  const dismissToast = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), [])
  const toast = useCallback<AppState['toast']>(
    (text, opts) => {
      const id = ++toastSeq.current
      setToasts((t) => [...t.filter((x) => x.text !== text).slice(-2), { id, text, tone: opts?.tone ?? 'success', action: opts?.action }])
      setTimeout(() => dismissToast(id), opts?.action ? 6000 : 3500)
    },
    [dismissToast],
  )

  const reloadAll = useCallback(async () => {
    const [s, p, r, d] = await Promise.all([db.loadSettings(), db.listPlaces(), db.listReminders(), db.listDrones()])
    setSettings(s)
    setPlaces(p)
    setReminders(r)
    setDrones(d)
    applyTheme(s.theme)
  }, [])

  useEffect(() => {
    reloadAll()
      .catch(() => toast('Impossibile leggere i dati salvati sul dispositivo. Le modifiche potrebbero non essere salvate.', { tone: 'error' }))
      .finally(() => setReady(true))
    void db.pruneCache().catch(() => undefined)
  }, [reloadAll, toast])

  // Sincronizzazione con Google Drive (solo nelle app Windows e Android)
  useEffect(() => {
    let unsub = () => {}
    let cancelled = false
    void getAuth().then((auth) => {
      if (cancelled) return
      const service = new SyncService({
        auth,
        drive: driveApi,
        onLocalDataChanged: () => {
          void reloadAll()
          setDataVersion((v) => v + 1)
        },
      })
      syncRef.current = service
      unsub = service.subscribe(setSync)
      void service.start()
    })
    // Quando si torna all'app, sincronizza
    const onVisible = () => document.visibilityState === 'visible' && void syncRef.current?.syncNow()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      unsub()
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [reloadAll])

  const signIn = useCallback(async () => {
    if (!syncRef.current) throw new Error('Sincronizzazione non ancora pronta, riprova tra un attimo.')
    await syncRef.current.signIn()
  }, [])
  const [canCancel, setCanCancel] = useState(false)
  useEffect(() => setCanCancel(Boolean(syncRef.current?.canCancelSignIn)), [sync.status])
  const cancelSignIn = useMemo(() => (canCancel ? () => syncRef.current?.cancelSignIn() : null), [canCancel])
  const signOut = useCallback(async (deleteRemote: boolean) => {
    await syncRef.current?.signOut(deleteRemote)
  }, [])
  const syncNow = useCallback(async () => {
    await syncRef.current?.syncNow()
  }, [])

  // Tema "sistema": segue i cambi del sistema operativo
  useEffect(() => {
    if (settings.theme !== 'system') return
    const mq = matchMedia('(prefers-color-scheme: light)')
    const on = () => applyTheme('system')
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [settings.theme])

  const settingsRef = useRef(settings)
  settingsRef.current = settings
  const updateSettings = useCallback(async (patch: Partial<Settings>) => {
    const next = { ...settingsRef.current, ...patch }
    settingsRef.current = next
    setSettings(next)
    if (patch.theme) applyTheme(patch.theme)
    await db.saveSettings(next)
  }, [])

  const upsertPlace = useCallback(async (p: Place) => {
    await db.savePlace(p)
    setPlaces((list) => [...list.filter((x) => x.id !== p.id), p])
  }, [])

  const selectPlace = useCallback(
    async (p: Place) => {
      // Si salva solo un luogo nuovo: scegliere un luogo già noto non è una modifica da sincronizzare
      const existing = await db.getPlace(p.id)
      if (!existing) await upsertPlace(p)
      else setPlaces((list) => (list.some((x) => x.id === p.id) ? list : [...list, existing]))
      await updateSettings({ lastPlaceId: p.id })
    },
    [upsertPlace, updateSettings],
  )

  const removePlace = useCallback(async (id: string) => {
    await db.deletePlace(id)
    setPlaces((list) => list.filter((x) => x.id !== id))
  }, [])

  const updateReminder = useCallback(async (r: Reminder) => {
    await db.saveReminder(r)
    setReminders((list) => list.map((x) => (x.kind === r.kind ? r : x)))
  }, [])

  const upsertDrone = useCallback(async (d: Drone) => {
    const saved = await db.saveDrone(d)
    setDrones((list) => [...list.filter((x) => x.id !== d.id), saved].sort((a, b) => a.name.localeCompare(b.name, 'it')))
  }, [])

  const removeDrone = useCallback(async (id: string) => {
    await db.deleteDrone(id)
    setDrones((list) => list.filter((x) => x.id !== id))
  }, [])

  const currentPlace = places.find((p) => p.id === settings.lastPlaceId) ?? places.find((p) => p.favorite) ?? places[0] ?? db.DEFAULT_PLACE

  const value = useMemo<AppState>(
    () => ({ ready, settings, updateSettings, places, currentPlace, selectPlace, upsertPlace, removePlace, reminders, updateReminder, drones, upsertDrone, removeDrone, toasts, toast, dismissToast, reloadAll, dataVersion, sync, signIn, cancelSignIn, signOut, syncNow }),
    [ready, settings, updateSettings, places, currentPlace, selectPlace, upsertPlace, removePlace, reminders, updateReminder, drones, upsertDrone, removeDrone, toasts, toast, dismissToast, reloadAll, dataVersion, sync, signIn, cancelSignIn, signOut, syncNow],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useApp(): AppState {
  const v = useContext(Ctx)
  if (!v) throw new Error('useApp fuori da AppProvider')
  return v
}
