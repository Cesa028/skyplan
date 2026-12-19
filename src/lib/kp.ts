/** Indice Kp (NOAA SWPC): lettura dei JSON pubblici e interpretazione per il GPS. Modulo puro. */
import { KP_RED_CLASS, KP_WARN_CLASS, kpClass } from './evaluate'
import type { Status } from './types'

export type KpKind = 'observed' | 'estimated' | 'predicted'

export interface KpPoint {
  /** Inizio del blocco di 3 ore, millisecondi UTC */
  time: number
  kp: number
  kind: KpKind
}

const BLOCK_MS = 3 * 3_600_000

/** "2026-12-12T00:00:00" oppure "2026-12-12 00:00:00.000" (UTC, senza fuso) → ms */
export function parseNoaaTime(tag: string): number {
  const iso = tag.trim().replace(' ', 'T')
  return Date.parse(/[zZ]|[+-]\d{2}:?\d{2}$/.test(iso) ? iso : `${iso}Z`)
}

const toKind = (v: unknown): KpKind =>
  v === 'predicted' ? 'predicted' : v === 'estimated' ? 'estimated' : 'observed'

/**
 * Legge sia il formato attuale (array di oggetti con time_tag e Kp/kp)
 * sia quello storico (array di array con riga di intestazione).
 */
export function parseKp(json: unknown): KpPoint[] {
  if (!Array.isArray(json)) return []
  const rows: { tag: unknown; kp: unknown; kind: unknown }[] = []
  if (Array.isArray(json[0])) {
    const header = (json[0] as unknown[]).map((h) => String(h).toLowerCase())
    const iTime = header.indexOf('time_tag')
    const iKp = header.findIndex((h) => h === 'kp')
    const iKind = header.indexOf('observed')
    for (const r of json.slice(1) as unknown[][]) rows.push({ tag: r[iTime], kp: r[iKp], kind: iKind >= 0 ? r[iKind] : 'observed' })
  } else {
    for (const r of json as Record<string, unknown>[]) {
      if (!r || typeof r !== 'object') continue
      rows.push({ tag: r.time_tag, kp: r.Kp ?? r.kp, kind: r.observed ?? 'observed' })
    }
  }
  const points: KpPoint[] = []
  for (const r of rows) {
    const time = typeof r.tag === 'string' ? parseNoaaTime(r.tag) : NaN
    const kp = Number(r.kp)
    if (Number.isFinite(time) && Number.isFinite(kp) && r.kp !== null && r.kp !== '') points.push({ time, kp, kind: toKind(r.kind) })
  }
  return points.sort((a, b) => a.time - b.time)
}

/** Unisce osservazioni e previsione: per lo stesso blocco vince l'osservazione. */
export function mergeKp(observed: KpPoint[], forecast: KpPoint[]): KpPoint[] {
  const byTime = new Map<number, KpPoint>()
  for (const p of forecast) byTime.set(p.time, p)
  for (const p of observed) byTime.set(p.time, p)
  return [...byTime.values()].sort((a, b) => a.time - b.time)
}

/** Kp del blocco di 3 ore che contiene l'istante, oppure null se non coperto. */
export function kpAt(points: KpPoint[], time: number): number | null {
  for (let i = points.length - 1; i >= 0; i--) {
    const p = points[i]
    if (p.time <= time && time < p.time + BLOCK_MS) return p.kp
  }
  return null
}

/** Kp più alto previsto nell'intervallo [start, end), oppure null. */
export function maxKpBetween(points: KpPoint[], start: number, end: number): number | null {
  const inRange = points.filter((p) => p.time < end && p.time + BLOCK_MS > start)
  return inRange.length ? Math.max(...inRange.map((p) => p.kp)) : null
}

/** Kp sotto 4 = ok, 4–6 = attenzione, 7 o più = rosso. */
export function kpStatus(kp: number): Status {
  const cls = kpClass(kp)
  if (cls >= KP_RED_CLASS) return 'red'
  if (cls >= KP_WARN_CLASS) return 'yellow'
  return 'green'
}

export function kpDescription(kp: number): string {
  const s = kpStatus(kp)
  if (s === 'red') return 'Tempesta geomagnetica: GPS poco affidabile, meglio non volare.'
  if (s === 'yellow') return 'Attività geomagnetica: il GPS può essere meno preciso. Vola con prudenza.'
  return 'Attività geomagnetica bassa: GPS nella norma.'
}
