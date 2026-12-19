/**
 * Previsioni del Servizio Meteo dell'Aeronautica Militare (solo app Windows, per confronto).
 * Dati: temperatura, vento a 10 m, umidità. Fonte da citare: Servizio Meteo A.M.
 */
import { platform } from '../platform'

export interface AmHour {
  /** Inizio dell'ora, millisecondi UTC */
  time: number
  temperature: number | null
  windKmh: number | null
  windDir: number | null
  humidity: number | null
}

export const AM_AVAILABLE = platform === 'windows'

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

export function parseMeteoAm(json: unknown): AmHour[] {
  const j = json as { timeseries?: string[]; paramlist?: string[]; datasets?: Record<string, Record<string, Record<string, unknown>>> }
  if (!Array.isArray(j.timeseries) || !Array.isArray(j.paramlist) || !j.datasets?.['0']) throw new Error('Risposta Meteo AM non riconosciuta')
  const series = j.datasets['0']
  const col = (name: string) => {
    const i = j.paramlist!.indexOf(name)
    return i < 0 ? {} : (series[String(i)] ?? {})
  }
  const t = col('2t')
  const w = col('wkmh')
  const d = col('wdir')
  const r = col('r')
  return j.timeseries.map((iso, i) => ({
    time: Date.parse(iso),
    temperature: num(t[i]),
    windKmh: num(w[i]),
    windDir: num(d[i]),
    humidity: num(r[i]),
  }))
}

export async function getMeteoAm(lat: number, lon: number): Promise<AmHour[]> {
  if (!AM_AVAILABLE) throw new Error('Disponibile solo nell\'app Windows')
  const { invoke } = await import('@tauri-apps/api/core')
  const text = await invoke<string>('meteoam_forecast', { lat, lon })
  return parseMeteoAm(JSON.parse(text))
}
