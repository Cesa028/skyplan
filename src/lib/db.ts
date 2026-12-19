/**
 * Dati sul dispositivo, in IndexedDB. Se l'utente accede con Google, una copia viene
 * sincronizzata nel suo Google Drive (vedi sync.ts e syncService.ts).
 */
import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import { DEFAULT_THRESHOLDS } from './evaluate'
import { REMINDER_KINDS } from './reminders'
import { tombstoneKey, type SyncDoc } from './sync'
import type { Drone, Flight, Place, Reminder, ReminderKind, Settings, SyncedStore, Tombstone } from './types'
import { cleanDrone, cleanFlight, cleanList, cleanPlace, cleanReminder, cleanSharedSettings } from './validate'

export interface CacheEntry<T = unknown> {
  key: string
  savedAt: number
  data: T
}

interface SkyplanDB extends DBSchema {
  settings: { key: string; value: Settings }
  places: { key: string; value: Place }
  flights: { key: string; value: Flight; indexes: { byDate: string } }
  reminders: { key: ReminderKind; value: Reminder }
  drones: { key: string; value: Drone }
  cache: { key: string; value: CacheEntry }
  tombstones: { key: string; value: Tombstone }
  meta: { key: string; value: unknown }
}

const DB_NAME = 'skyplan'
const DB_VERSION = 3
const SETTINGS_KEY = 'main'

/** Luogo di ripiego, mostrato solo finché l'utente non ne sceglie uno (centro dell'Italia). Non viene salvato né è tra i preferiti. */
export const DEFAULT_PLACE: Place = {
  id: '42.5000,12.5000',
  name: 'Italia',
  region: 'Italia centrale',
  lat: 42.5,
  lon: 12.5,
  favorite: false,
  note: '',
}

export const DEFAULT_SETTINGS: Settings = {
  thresholds: DEFAULT_THRESHOLDS,
  unit: 'kmh',
  theme: 'dark',
  lastPlaceId: DEFAULT_PLACE.id,
  welcomeDismissed: false,
  appLock: false,
}

let dbPromise: Promise<IDBPDatabase<SkyplanDB>> | null = null

function db(): Promise<IDBPDatabase<SkyplanDB>> {
  dbPromise ??= openDB<SkyplanDB>(DB_NAME, DB_VERSION, {
    upgrade(d, oldVersion) {
      if (oldVersion < 1) {
        d.createObjectStore('settings')
        d.createObjectStore('places', { keyPath: 'id' })
        d.createObjectStore('flights', { keyPath: 'id' }).createIndex('byDate', 'date')
        d.createObjectStore('reminders', { keyPath: 'kind' })
        d.createObjectStore('cache', { keyPath: 'key' })
      }
      if (oldVersion < 2) {
        d.createObjectStore('tombstones', { keyPath: 'key' })
        d.createObjectStore('meta')
      }
      if (oldVersion < 3) d.createObjectStore('drones', { keyPath: 'id' })
    },
  })
  return dbPromise
}

// ---------- Avviso di modifiche locali (per la sincronizzazione automatica) ----------

const listeners = new Set<() => void>()
export function onLocalChange(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
const changed = () => listeners.forEach((fn) => fn())

export const placeId = (lat: number, lon: number): string => `${lat.toFixed(4)},${lon.toFixed(4)}`

export const newId = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`

async function writeTombstone(store: SyncedStore, id: string): Promise<void> {
  await (await db()).put('tombstones', { key: tombstoneKey(store, id), store, id, deletedAt: Date.now() })
}

// ---------- Impostazioni ----------

export async function loadSettings(): Promise<Settings> {
  const saved = await (await db()).get('settings', SETTINGS_KEY)
  if (!saved) return DEFAULT_SETTINGS
  return { ...DEFAULT_SETTINGS, ...saved, thresholds: { ...DEFAULT_THRESHOLDS, ...saved.thresholds } }
}

/** Salva; se cambiano soglie, unità o tema aggiorna la data di modifica e avvisa la sincronizzazione. */
export async function saveSettings(s: Settings): Promise<Settings> {
  const prev = await (await db()).get('settings', SETTINGS_KEY)
  // Un'installazione nuova parte dai valori predefiniti: salvarli non conta come modifica, altrimenti
  // sovrascriverebbero le soglie già sincronizzate su Drive.
  const base = prev ?? DEFAULT_SETTINGS
  const syncedChanged = JSON.stringify([base.thresholds, base.unit, base.theme]) !== JSON.stringify([s.thresholds, s.unit, s.theme])
  const next = { ...s, updatedAt: syncedChanged ? Date.now() : prev?.updatedAt }
  await (await db()).put('settings', next, SETTINGS_KEY)
  if (syncedChanged) changed()
  return next
}

// ---------- Luoghi ----------

export const listPlaces = async (): Promise<Place[]> => (await db()).getAll('places')
export const getPlace = async (id: string): Promise<Place | undefined> => (await db()).get('places', id)
export async function savePlace(p: Place): Promise<Place> {
  const next = { ...p, updatedAt: Date.now() }
  await (await db()).put('places', next)
  changed()
  return next
}
export async function deletePlace(id: string): Promise<void> {
  await (await db()).delete('places', id)
  await writeTombstone('places', id)
  changed()
}

// ---------- Voli ----------

export async function listFlights(): Promise<Flight[]> {
  const all = await (await db()).getAll('flights')
  return all.sort((a, b) => (b.date + b.startTime).localeCompare(a.date + a.startTime))
}
export async function saveFlight(f: Flight): Promise<void> {
  await (await db()).put('flights', { ...f, updatedAt: Date.now() })
  changed()
}
export async function deleteFlight(id: string): Promise<void> {
  await (await db()).delete('flights', id)
  await writeTombstone('flights', id)
  changed()
}

export async function saveFlights(list: Flight[]): Promise<{ added: number; updated: number }> {
  const tx = (await db()).transaction('flights', 'readwrite')
  let added = 0
  let updated = 0
  const now = Date.now()
  for (const f of list) {
    if (await tx.store.get(f.id)) updated++
    else added++
    await tx.store.put({ ...f, updatedAt: now })
  }
  await tx.done
  changed()
  return { added, updated }
}

// ---------- Promemoria ----------

export async function listReminders(): Promise<Reminder[]> {
  const saved = await (await db()).getAll('reminders')
  return REMINDER_KINDS.map((kind) => saved.find((r) => r.kind === kind) ?? { kind, expiry: '', note: '' })
}
export async function saveReminder(r: Reminder): Promise<Reminder> {
  const next = { ...r, updatedAt: Date.now() }
  await (await db()).put('reminders', next)
  changed()
  return next
}

// ---------- Droni ----------

export async function listDrones(): Promise<Drone[]> {
  const all = await (await db()).getAll('drones')
  return all.sort((a, b) => a.name.localeCompare(b.name, 'it'))
}
export async function saveDrone(d: Drone): Promise<Drone> {
  const next = { ...d, updatedAt: Date.now() }
  await (await db()).put('drones', next)
  changed()
  return next
}
export async function deleteDrone(id: string): Promise<void> {
  await (await db()).delete('drones', id)
  await writeTombstone('drones', id)
  changed()
}

// ---------- Cache dei dati di rete ----------

export async function readCache<T>(key: string): Promise<CacheEntry<T> | undefined> {
  return (await (await db()).get('cache', key)) as CacheEntry<T> | undefined
}
export async function writeCache<T>(key: string, data: T): Promise<CacheEntry<T>> {
  const entry: CacheEntry<T> = { key, savedAt: Date.now(), data }
  await (await db()).put('cache', entry)
  return entry
}

/** Cancella le previsioni salvate più vecchie di 10 giorni, per non riempire il dispositivo. */
export async function pruneCache(maxAgeMs = 10 * 86_400_000): Promise<void> {
  const tx = (await db()).transaction('cache', 'readwrite')
  for (const e of await tx.store.getAll()) if (Date.now() - e.savedAt > maxAgeMs) await tx.store.delete(e.key)
  await tx.done
}

// ---------- Informazioni varie (stato della sincronizzazione) ----------

export const getMeta = async <T,>(key: string): Promise<T | undefined> => (await (await db()).get('meta', key)) as T | undefined
export const setMeta = async (key: string, value: unknown): Promise<void> => void (await (await db()).put('meta', value, key))
export const deleteMeta = async (key: string): Promise<void> => (await db()).delete('meta', key)

// ---------- Sincronizzazione: lettura e scrittura della copia completa ----------

export async function readSyncDoc(): Promise<SyncDoc> {
  const d = await db()
  const s = await d.get('settings', SETTINGS_KEY)
  return {
    app: 'skyplan',
    version: 2,
    savedAt: Date.now(),
    settings: s ? { thresholds: s.thresholds, unit: s.unit, theme: s.theme, updatedAt: s.updatedAt ?? 0 } : null,
    places: await d.getAll('places'),
    flights: await d.getAll('flights'),
    reminders: await d.getAll('reminders'),
    drones: await d.getAll('drones'),
    tombstones: await d.getAll('tombstones'),
  }
}

/** Scrive sul dispositivo il risultato dell'unione, senza toccare le date di modifica. */
export async function writeSyncDoc(doc: SyncDoc): Promise<void> {
  const d = await db()
  const tx = d.transaction(['settings', 'places', 'flights', 'reminders', 'drones', 'tombstones'], 'readwrite')
  const local = await tx.objectStore('settings').get(SETTINGS_KEY)
  if (doc.settings && (!local || (local.updatedAt ?? 0) < doc.settings.updatedAt)) {
    const base = local ?? DEFAULT_SETTINGS
    await tx.objectStore('settings').put({ ...base, ...doc.settings }, SETTINGS_KEY)
  }
  for (const p of doc.places) await tx.objectStore('places').put(p)
  for (const f of doc.flights) await tx.objectStore('flights').put(f)
  for (const r of doc.reminders) await tx.objectStore('reminders').put(r)
  for (const x of doc.drones) await tx.objectStore('drones').put(x)
  for (const t of doc.tombstones) {
    await tx.objectStore('tombstones').put(t)
    const store = tx.objectStore(t.store)
    const cur = (await store.get(t.id as never)) as { updatedAt?: number } | undefined
    if (cur && (cur.updatedAt ?? 0) <= t.deletedAt) await store.delete(t.id as never)
  }
  await tx.done
}

// ---------- Esportazione e cancellazione ----------

export interface Backup {
  app: 'skyplan'
  version: 1
  exportedAt: string
  settings: Settings
  places: Place[]
  flights: Flight[]
  reminders: Reminder[]
  /** Dalla versione 1.6 (i backup più vecchi non li hanno) */
  drones?: Drone[]
}

export async function exportAll(): Promise<Backup> {
  return {
    app: 'skyplan',
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: await loadSettings(),
    places: await listPlaces(),
    flights: await listFlights(),
    reminders: await listReminders(),
    drones: await listDrones(),
  }
}

export async function importAll(b: Backup): Promise<void> {
  if (b?.app !== 'skyplan' || !Array.isArray(b.flights)) throw new Error('Il file non è un backup di Skyplan.')
  // Solo dati validi; le impostazioni locali (blocco dell'app, luogo attivo...) non vengono toccate da un file
  const shared = cleanSharedSettings(b.settings)
  const places = cleanList(b.places, cleanPlace)
  const flights = cleanList(b.flights, cleanFlight)
  const reminders = cleanList(b.reminders, cleanReminder)
  const drones = cleanList(b.drones, cleanDrone)
  const d = await db()
  const now = Date.now()
  const tx = d.transaction(['settings', 'places', 'flights', 'reminders', 'drones'], 'readwrite')
  if (shared) {
    const local = (await tx.objectStore('settings').get(SETTINGS_KEY)) ?? DEFAULT_SETTINGS
    await tx.objectStore('settings').put({ ...local, ...shared, updatedAt: now }, SETTINGS_KEY)
  }
  for (const p of places) await tx.objectStore('places').put({ ...p, updatedAt: now })
  for (const f of flights) await tx.objectStore('flights').put({ ...f, updatedAt: now })
  for (const r of reminders) await tx.objectStore('reminders').put({ ...r, updatedAt: now })
  for (const x of drones) await tx.objectStore('drones').put({ ...x, updatedAt: now })
  await tx.done
  changed()
}

/** Cancella tutto dal dispositivo (non tocca la copia su Google Drive). */
export async function deleteAll(): Promise<void> {
  const d = await db()
  const stores = ['settings', 'places', 'flights', 'reminders', 'drones', 'cache', 'tombstones', 'meta'] as const
  const tx = d.transaction([...stores], 'readwrite')
  await Promise.all(stores.map((s) => tx.objectStore(s).clear()))
  await tx.done
}
