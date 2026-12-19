import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { NetError, fetchJson, withCache } from './net'
import { parseForecast } from './weather'

afterEach(() => vi.unstubAllGlobals())

describe('withCache', () => {
  it('salva il dato quando la rete risponde', async () => {
    const r = await withCache('t1', async () => ({ v: 1 }))
    expect(r).toMatchObject({ data: { v: 1 }, stale: false })
  })

  it('se la rete non risponde mostra l\'ultimo dato salvato con la sua ora e il motivo', async () => {
    const first = await withCache('t2', async () => ({ v: 'vecchio' }))
    const r = await withCache('t2', async () => {
      throw new NetError('Sei offline: nessuna connessione a Internet.')
    })
    expect(r).toEqual({ data: { v: 'vecchio' }, savedAt: first.savedAt, stale: true, error: 'Sei offline: nessuna connessione a Internet.' })
  })

  it('senza dati salvati restituisce un errore comprensibile', async () => {
    await expect(
      withCache('t3', async () => {
        throw new Error('JSON rotto')
      }),
    ).rejects.toThrow('Risposta del servizio non valida.')
  })
})

describe('fetchJson', () => {
  it('traduce un errore HTTP in un messaggio chiaro', async () => {
    vi.stubGlobal('fetch', async () => new Response('x', { status: 503 }))
    await expect(fetchJson('https://example.test')).rejects.toThrow('codice 503')
  })
  it('traduce un errore di connessione', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('Failed to fetch')
    })
    await expect(fetchJson('https://example.test')).rejects.toThrow('Impossibile raggiungere il servizio')
  })
})

describe('parseForecast', () => {
  it('converte la risposta Open-Meteo (unixtime) nelle ore dell\'app', () => {
    const f = parseForecast({
      timezone: 'Europe/Rome',
      utc_offset_seconds: 3600,
      hourly: {
        time: [1797631200],
        temperature_2m: [12.1],
        precipitation: [0],
        precipitation_probability: [8],
        cloud_cover: [91],
        visibility: [19460],
        wind_gusts_10m: [20.5],
        wind_speed_10m: [9],
        wind_direction_10m: [250],
        wind_speed_80m: [14],
        wind_direction_80m: [255],
        wind_speed_120m: [16],
        wind_direction_120m: [260],
      },
    })
    expect(f.timezone).toBe('Europe/Rome')
    expect(f.hours[0]).toMatchObject({ time: 1797631200000, gusts10: 20.5, wind120: 16, visibility: 19460 })
  })
  it('dati mancanti diventano null, non zero', () => {
    const f = parseForecast({ hourly: { time: [1], visibility: [null] } })
    expect(f.hours[0].visibility).toBeNull()
    expect(f.hours[0].wind10).toBeNull()
  })
  it('rifiuta una risposta senza dati orari', () => {
    expect(() => parseForecast({})).toThrow()
  })
})
