import type { SpeedUnit } from './types'

const KMH_PER_MS = 3.6

export const kmhToUnit = (kmh: number, unit: SpeedUnit): number =>
  unit === 'kmh' ? kmh : kmh / KMH_PER_MS

export const unitToKmh = (value: number, unit: SpeedUnit): number =>
  unit === 'kmh' ? value : value * KMH_PER_MS

export const unitLabel = (unit: SpeedUnit): string => (unit === 'kmh' ? 'km/h' : 'm/s')

/** Velocità senza unità, arrotondata come si legge comodamente. */
export const speedNumber = (kmh: number, unit: SpeedUnit): string => {
  const v = kmhToUnit(kmh, unit)
  return unit === 'kmh' ? String(Math.round(v)) : formatDecimal(v, 1)
}

export const formatSpeed = (kmh: number, unit: SpeedUnit): string =>
  `${speedNumber(kmh, unit)} ${unitLabel(unit)}`

export const formatDecimal = (value: number, digits: number): string =>
  value.toLocaleString('it-IT', { minimumFractionDigits: 0, maximumFractionDigits: digits })

export const formatVisibility = (m: number): string =>
  m >= 1000 ? `${formatDecimal(m / 1000, 1)} km` : `${Math.round(m)} m`

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO']

/** Direzione da cui soffia il vento, in punti cardinali italiani. */
export const compass = (deg: number): string => COMPASS[Math.round((((deg % 360) + 360) % 360) / 45) % 8]
