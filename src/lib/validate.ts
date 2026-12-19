/**
 * Controllo dei dati che arrivano da fuori (file di backup scelto dall'utente, file su Google Drive).
 * Tiene solo i campi conosciuti, con il tipo giusto e una lunghezza ragionevole: un file rovinato
 * o manomesso non deve poter bloccare l'app né cambiare impostazioni locali come il blocco.
 */
import type { Drone, DroneClass, Flight, Place, Reminder, ReminderKind, Settings, SpeedUnit, ThemeChoice, Thresholds, Tombstone } from './types'
import { DEFAULT_THRESHOLDS } from './evaluate'
import { isValidYmd } from './time'

const MAX_TEXT = 2000
const MAX_ITEMS = 20_000

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown, max = MAX_TEXT): string => (typeof v === 'string' ? v.slice(0, max) : '')
const num = (v: unknown, min: number, max: number): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null
const stamp = (v: unknown): number | undefined => num(v, 0, 8.64e15) ?? undefined
const id = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 && v.length <= 100 ? v : null)
const idList = (v: unknown): string[] | undefined => {
  if (!Array.isArray(v)) return undefined
  const out = [...new Set(v.slice(0, 200).map(id).filter((x): x is string => x !== null))]
  return out.length ? out : undefined
}

export function cleanPlace(v: unknown): Place | null {
  if (!isObj(v)) return null
  const pid = id(v.id)
  const lat = num(v.lat, -90, 90)
  const lon = num(v.lon, -180, 180)
  if (!pid || lat === null || lon === null) return null
  return {
    id: pid,
    name: str(v.name, 200) || 'Luogo',
    region: str(v.region, 200) || undefined,
    lat,
    lon,
    favorite: v.favorite === true,
    list: v.list === 'wish' || v.list === 'visited' ? v.list : undefined,
    visitedOn: v.list === 'visited' && typeof v.visitedOn === 'string' && isValidYmd(v.visitedOn) ? v.visitedOn : undefined,
    note: str(v.note),
    diary: str(v.diary) || undefined,
    droneIds: idList(v.droneIds),
    updatedAt: stamp(v.updatedAt),
  }
}

const YMD = /^\d{4}-\d{2}-\d{2}$/

export function cleanFlight(v: unknown): Flight | null {
  if (!isObj(v)) return null
  const fid = id(v.id)
  const date = typeof v.date === 'string' && YMD.test(v.date) ? v.date : null
  const duration = num(v.durationMin, 0, 100_000)
  if (!fid || !date || duration === null) return null
  return {
    id: fid,
    date,
    startTime: typeof v.startTime === 'string' && /^\d{2}:\d{2}$/.test(v.startTime) ? v.startTime : '',
    place: str(v.place, 200),
    placeId: id(v.placeId) ?? undefined,
    droneId: id(v.droneId) ?? undefined,
    durationMin: duration,
    batteryPct: num(v.batteryPct, 0, 100),
    batteryId: str(v.batteryId, 50),
    maxHeightM: num(v.maxHeightM, -1000, 100_000),
    notes: str(v.notes),
    problem: v.problem === true,
    problemNote: str(v.problemNote),
    updatedAt: stamp(v.updatedAt),
  }
}

const CLASSES: DroneClass[] = ['', 'C0', 'C1', 'C2', 'C3', 'C4', 'legacy']

export function cleanDrone(v: unknown): Drone | null {
  if (!isObj(v)) return null
  const did = id(v.id)
  if (!did) return null
  return {
    id: did,
    name: str(v.name, 200) || 'Drone',
    model: str(v.model, 200),
    serial: str(v.serial, 100),
    classMark: CLASSES.includes(v.classMark as DroneClass) ? (v.classMark as DroneClass) : '',
    massG: num(v.massG, 0, 1_000_000),
    insuranceExpiry: typeof v.insuranceExpiry === 'string' && YMD.test(v.insuranceExpiry) ? v.insuranceExpiry : '',
    insuranceNote: str(v.insuranceNote),
    notes: str(v.notes),
    updatedAt: stamp(v.updatedAt),
  }
}

const KINDS: ReminderKind[] = ['insurance', 'dflight', 'license']

export function cleanReminder(v: unknown): Reminder | null {
  if (!isObj(v) || !KINDS.includes(v.kind as ReminderKind)) return null
  return {
    kind: v.kind as ReminderKind,
    expiry: typeof v.expiry === 'string' && YMD.test(v.expiry) ? v.expiry : '',
    note: str(v.note),
    updatedAt: stamp(v.updatedAt),
  }
}

export function cleanTombstone(v: unknown): Tombstone | null {
  if (!isObj(v)) return null
  const store = v.store
  const tid = id(v.id)
  const deletedAt = num(v.deletedAt, 0, 8.64e15)
  if ((store !== 'places' && store !== 'flights' && store !== 'reminders' && store !== 'drones') || !tid || deletedAt === null) return null
  return { key: `${store}:${tid}`, store, id: tid, deletedAt }
}

export function cleanThresholds(v: unknown): Thresholds {
  const t = isObj(v) ? v : {}
  const d = DEFAULT_THRESHOLDS
  return {
    maxWind: num(t.maxWind, 0, 300) ?? d.maxWind,
    maxGust: num(t.maxGust, 0, 300) ?? d.maxGust,
    maxPrecipProbability: num(t.maxPrecipProbability, 0, 100) ?? d.maxPrecipProbability,
    minVisibility: num(t.minVisibility, 0, 100_000) ?? d.minVisibility,
    minTemp: num(t.minTemp, -80, 80) ?? d.minTemp,
    maxTemp: num(t.maxTemp, -80, 80) ?? d.maxTemp,
    maxKp: num(t.maxKp, 0, 9) ?? d.maxKp,
    daylightOnly: typeof t.daylightOnly === 'boolean' ? t.daylightOnly : d.daylightOnly,
  }
}

const UNITS: SpeedUnit[] = ['kmh', 'ms']
const THEMES: ThemeChoice[] = ['dark', 'light', 'system']

/** Solo le impostazioni che si possono condividere tra dispositivi: soglie, unità e tema. */
export function cleanSharedSettings(v: unknown): Pick<Settings, 'thresholds' | 'unit' | 'theme'> | null {
  if (!isObj(v)) return null
  return {
    thresholds: cleanThresholds(v.thresholds),
    unit: UNITS.includes(v.unit as SpeedUnit) ? (v.unit as SpeedUnit) : 'kmh',
    theme: THEMES.includes(v.theme as ThemeChoice) ? (v.theme as ThemeChoice) : 'dark',
  }
}

/** Applica una funzione di pulizia a un elenco, scartando gli elementi non validi. */
export function cleanList<T>(v: unknown, clean: (x: unknown) => T | null): T[] {
  if (!Array.isArray(v)) return []
  const out: T[] = []
  for (const x of v.slice(0, MAX_ITEMS)) {
    const c = clean(x)
    if (c) out.push(c)
  }
  return out
}
