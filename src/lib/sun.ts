/** Alba, tramonto e ora d'oro calcolati in locale da latitudine, longitudine e data (nessun servizio esterno). */
import { getTimes } from 'suncalc'
import type { LightState } from './types'
import { formatTime } from './time'

export interface Interval {
  start: number
  end: number
}

export interface SunInfo {
  sunrise: number | null
  sunset: number | null
  /** Ora d'oro del mattino: dall'alba a quando il sole supera 6° */
  goldenMorning: Interval | null
  /** Ora d'oro della sera: da quando il sole scende sotto 6° al tramonto */
  goldenEvening: Interval | null
  alwaysUp: boolean
  alwaysDown: boolean
}

const HOUR_MS = 3_600_000

/**
 * @param ymd data di calendario del luogo, "YYYY-MM-DD"
 * @param utcOffsetMin scarto del fuso del luogo da UTC in minuti (es. 60 per l'Italia d'inverno)
 */
export function getSunInfo(ymd: string, lat: number, lon: number, utcOffsetMin: number): SunInfo {
  const [y, m, d] = ymd.split('-').map(Number)
  const localNoon = new Date(Date.UTC(y, m - 1, d, 12) - utcOffsetMin * 60_000)
  const t = getTimes(localNoon, lat, lon, 0, utcOffsetMin)
  const ms = (v: Date | null) => (v ? v.getTime() : null)
  const sunrise = ms(t.sunrise)
  const sunset = ms(t.sunset)
  const morningEnd = ms(t.goldenHourEnd)
  const eveningStart = ms(t.goldenHour)
  return {
    sunrise,
    sunset,
    goldenMorning: sunrise !== null && morningEnd !== null ? { start: sunrise, end: morningEnd } : null,
    goldenEvening: sunset !== null && eveningStart !== null ? { start: eveningStart, end: sunset } : null,
    alwaysUp: t.alwaysUp === true,
    alwaysDown: t.alwaysDown === true,
  }
}

/** Stato della luce per l'ora che inizia a `start`, con una nota in italiano. */
export function lightForHour(start: number, sun: SunInfo, timeZone: string): { state: LightState; note: string } {
  const end = start + HOUR_MS
  if (sun.alwaysUp) return { state: 'day', note: 'Sole sempre sopra l\'orizzonte' }
  if (sun.alwaysDown || sun.sunrise === null || sun.sunset === null)
    return { state: 'night', note: 'Il sole non sorge in questa giornata' }
  const rise = formatTime(sun.sunrise, timeZone)
  const set = formatTime(sun.sunset, timeZone)
  if (end <= sun.sunrise) return { state: 'night', note: `Prima dell'alba (${rise}): volo solo di giorno` }
  if (start >= sun.sunset) return { state: 'night', note: `Dopo il tramonto (${set}): volo solo di giorno` }
  if (start < sun.sunrise) return { state: 'partial', note: `Alba alle ${rise}: luce solo per parte dell'ora` }
  if (end > sun.sunset) return { state: 'partial', note: `Tramonto alle ${set}: luce solo per parte dell'ora` }
  return { state: 'day', note: '' }
}
