/**
 * Unione dei dati tra dispositivi. Modulo puro, senza rete né database.
 * Regola: per ogni elemento vince la modifica più recente; una cancellazione vince
 * se è avvenuta dopo l'ultima modifica dell'elemento.
 */
import type { Drone, Flight, Place, Reminder, Settings, SyncedStore, Thresholds, Tombstone } from './types'
import { cleanDrone, cleanFlight, cleanList, cleanPlace, cleanReminder, cleanSharedSettings, cleanTombstone } from './validate'

export const SYNC_FILE_NAME = 'skyplan-sync.json'

/** Solo queste impostazioni viaggiano tra i dispositivi (luogo attivo, benvenuto e blocco restano locali). */
export interface SyncedSettings {
  thresholds: Thresholds
  unit: Settings['unit']
  theme: Settings['theme']
  updatedAt: number
}

export interface SyncDoc {
  app: 'skyplan'
  version: 2
  savedAt: number
  settings: SyncedSettings | null
  places: Place[]
  flights: Flight[]
  reminders: Reminder[]
  drones: Drone[]
  tombstones: Tombstone[]
}

export const emptyDoc = (): SyncDoc => ({
  app: 'skyplan',
  version: 2,
  savedAt: 0,
  settings: null,
  places: [],
  flights: [],
  reminders: [],
  drones: [],
  tombstones: [],
})

export const tombstoneKey = (store: SyncedStore, id: string) => `${store}:${id}`

const stamp = (x: { updatedAt?: number }) => x.updatedAt ?? 0

function mergeById<T extends { updatedAt?: number }>(a: T[], b: T[], idOf: (x: T) => string): Map<string, T> {
  const out = new Map<string, T>()
  for (const x of [...a, ...b]) {
    const id = idOf(x)
    const prev = out.get(id)
    if (!prev || stamp(x) > stamp(prev)) out.set(id, x)
  }
  return out
}

function mergeTombstones(a: Tombstone[], b: Tombstone[]): Map<string, Tombstone> {
  const out = new Map<string, Tombstone>()
  for (const t of [...a, ...b]) {
    const prev = out.get(t.key)
    if (!prev || t.deletedAt > prev.deletedAt) out.set(t.key, t)
  }
  return out
}

function alive<T extends { updatedAt?: number }>(items: Map<string, T>, store: SyncedStore, tombs: Map<string, Tombstone>): T[] {
  return [...items.entries()].filter(([id, x]) => {
    const t = tombs.get(tombstoneKey(store, id))
    return !t || stamp(x) > t.deletedAt
  }).map(([, x]) => x)
}

/** Unisce due copie dei dati (es. quella del dispositivo e quella su Drive). Ordine dei parametri indifferente. */
export function mergeDocs(local: SyncDoc, remote: SyncDoc, now = Date.now()): SyncDoc {
  const tombs = mergeTombstones(local.tombstones, remote.tombstones)
  const settings =
    !local.settings ? remote.settings : !remote.settings ? local.settings : remote.settings.updatedAt > local.settings.updatedAt ? remote.settings : local.settings
  const places = mergeById(local.places, remote.places, (p) => p.id)
  const flights = mergeById(local.flights, remote.flights, (f) => f.id)
  const reminders = mergeById(local.reminders, remote.reminders, (r) => r.kind)
  const drones = mergeById(local.drones, remote.drones, (d) => d.id)
  return {
    app: 'skyplan',
    version: 2,
    savedAt: now,
    settings,
    places: alive(places, 'places', tombs),
    flights: alive(flights, 'flights', tombs),
    reminders: alive(reminders, 'reminders', tombs),
    drones: alive(drones, 'drones', tombs),
    tombstones: [...tombs.values()],
  }
}

/** Controlla che un JSON scaricato sia davvero un file di Skyplan e lo normalizza: tiene solo dati validi. */
export function parseSyncDoc(json: unknown): SyncDoc {
  const d = json as Partial<SyncDoc> | null
  if (!d || typeof d !== 'object' || d.app !== 'skyplan') throw new Error('Il file di sincronizzazione non è di Skyplan.')
  const shared = cleanSharedSettings(d.settings)
  const settingsStamp = typeof d.settings?.updatedAt === 'number' && Number.isFinite(d.settings.updatedAt) ? d.settings.updatedAt : 0
  return {
    app: 'skyplan',
    version: 2,
    savedAt: typeof d.savedAt === 'number' && Number.isFinite(d.savedAt) ? d.savedAt : 0,
    settings: shared ? { ...shared, updatedAt: settingsStamp } : null,
    places: cleanList(d.places, cleanPlace),
    flights: cleanList(d.flights, cleanFlight),
    reminders: cleanList(d.reminders, cleanReminder),
    drones: cleanList(d.drones, cleanDrone),
    tombstones: cleanList(d.tombstones, cleanTombstone),
  }
}

/** Vero se le due copie contengono gli stessi dati (ignorando l'ora di salvataggio). */
export function sameContent(a: SyncDoc, b: SyncDoc): boolean {
  const norm = (d: SyncDoc) =>
    JSON.stringify({
      s: d.settings,
      p: [...d.places].sort((x, y) => x.id.localeCompare(y.id)),
      f: [...d.flights].sort((x, y) => x.id.localeCompare(y.id)),
      r: [...d.reminders].sort((x, y) => x.kind.localeCompare(y.kind)),
      d: [...d.drones].sort((x, y) => x.id.localeCompare(y.id)),
      t: [...d.tombstones].sort((x, y) => x.key.localeCompare(y.key)),
    })
  return norm(a) === norm(b)
}
