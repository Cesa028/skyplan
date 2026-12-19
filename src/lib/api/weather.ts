/** Open-Meteo Forecast API (CC BY 4.0, uso gratuito solo non commerciale). Invia solo le coordinate del luogo. */
import type { HourWeather } from '../types'
import { fetchJson, withCache, type Fetched } from './net'

const HOURLY = [
  'temperature_2m',
  'precipitation',
  'precipitation_probability',
  'cloud_cover',
  'visibility',
  'wind_gusts_10m',
  'wind_speed_10m',
  'wind_direction_10m',
  'wind_speed_80m',
  'wind_direction_80m',
  'wind_speed_120m',
  'wind_direction_120m',
] as const

export interface Forecast {
  timezone: string
  utcOffsetSeconds: number
  hours: HourWeather[]
}

export const FORECAST_DAYS = 7

type Hourly = Record<(typeof HOURLY)[number], (number | null)[]> & { time: number[] }

export function parseForecast(json: unknown): Forecast {
  const j = json as { timezone?: string; utc_offset_seconds?: number; hourly?: Hourly }
  const h = j.hourly
  if (!h || !Array.isArray(h.time)) throw new Error('Risposta meteo senza dati orari')
  const at = (k: (typeof HOURLY)[number], i: number) => h[k]?.[i] ?? null
  return {
    timezone: j.timezone ?? 'UTC',
    utcOffsetSeconds: j.utc_offset_seconds ?? 0,
    hours: h.time.map((t, i) => ({
      time: t * 1000,
      temperature: at('temperature_2m', i),
      precipitation: at('precipitation', i),
      precipitationProbability: at('precipitation_probability', i),
      cloudCover: at('cloud_cover', i),
      visibility: at('visibility', i),
      gusts10: at('wind_gusts_10m', i),
      wind10: at('wind_speed_10m', i),
      windDir10: at('wind_direction_10m', i),
      wind80: at('wind_speed_80m', i),
      windDir80: at('wind_direction_80m', i),
      wind120: at('wind_speed_120m', i),
      windDir120: at('wind_direction_120m', i),
    })),
  }
}

export function forecastUrl(lat: number, lon: number, ymd: string): string {
  const p = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
    hourly: HOURLY.join(','),
    timezone: 'auto',
    timeformat: 'unixtime',
    wind_speed_unit: 'kmh',
    start_date: ymd,
    end_date: ymd,
  })
  return `https://api.open-meteo.com/v1/forecast?${p}`
}

export function getForecast(lat: number, lon: number, ymd: string, signal?: AbortSignal): Promise<Fetched<Forecast>> {
  return withCache(`wx:${lat.toFixed(4)},${lon.toFixed(4)}:${ymd}`, async () =>
    parseForecast(await fetchJson(forecastUrl(lat, lon, ymd), signal)),
  )
}
