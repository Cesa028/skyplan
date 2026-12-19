/** Open-Meteo Geocoding API: invia solo il nome cercato. */
import { placeId } from '../db'
import type { Place } from '../types'
import { fetchJson } from './net'

interface GeoResult {
  name: string
  latitude: number
  longitude: number
  admin1?: string
  admin2?: string
  country?: string
}

export async function searchPlaces(query: string, signal?: AbortSignal): Promise<Place[]> {
  const p = new URLSearchParams({ name: query.trim(), count: '8', language: 'it', format: 'json' })
  const json = (await fetchJson(`https://geocoding-api.open-meteo.com/v1/search?${p}`, signal)) as { results?: GeoResult[] }
  return (json.results ?? []).map((r) => ({
    id: placeId(r.latitude, r.longitude),
    name: r.name,
    region: [r.admin2 ?? r.admin1, r.country].filter(Boolean).join(', '),
    lat: r.latitude,
    lon: r.longitude,
    favorite: false,
    note: '',
  }))
}

/** Posizione del dispositivo tramite il browser (non lascia il dispositivo, se non nella richiesta meteo). */
export function currentPosition(): Promise<{ lat: number; lon: number }> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) return reject(new Error('Questo browser non permette di leggere la posizione.'))
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
      (err) =>
        reject(
          new Error(
            err.code === err.PERMISSION_DENIED
              ? 'Permesso di posizione negato. Puoi attivarlo nelle impostazioni del browser, oppure cercare il luogo per nome.'
              : 'Posizione non disponibile in questo momento. Riprova o cerca il luogo per nome.',
          ),
        ),
      { enableHighAccuracy: false, timeout: 15_000, maximumAge: 300_000 },
    )
  })
}
