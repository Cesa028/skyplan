import { describe, expect, it } from 'vitest'
import { flightsToCsv, csvToFlights } from './csv'
import { parseSyncDoc } from './sync'
import { cleanFlight, cleanPlace, cleanSharedSettings } from './validate'

describe('dati da fuori (backup, Drive)', () => {
  it('scarta luoghi con coordinate assurde o senza id', () => {
    expect(cleanPlace({ id: 'a', name: 'X', lat: 999, lon: 0 })).toBeNull()
    expect(cleanPlace({ name: 'X', lat: 1, lon: 1 })).toBeNull()
    expect(cleanPlace({ id: 'a', name: 'X', lat: 44, lon: 12, favorite: 'sì' })?.favorite).toBe(false)
  })

  it('scarta voli non validi e taglia i testi troppo lunghi', () => {
    expect(cleanFlight({ id: 'f', date: 'ieri', durationMin: 5 })).toBeNull()
    const f = cleanFlight({ id: 'f', date: '2026-12-19', durationMin: 5, notes: 'x'.repeat(10_000) })
    expect(f?.notes.length).toBe(2000)
  })

  it('le impostazioni importate non toccano il blocco dell\'app', () => {
    const s = cleanSharedSettings({ unit: 'ms', theme: 'light', appLock: false, thresholds: { maxWind: 'tanto' } })
    expect(s).not.toHaveProperty('appLock')
    expect(s?.unit).toBe('ms')
    expect(typeof s?.thresholds.maxWind).toBe('number')
  })

  it('il file di Drive viene ripulito', () => {
    const d = parseSyncDoc({ app: 'skyplan', places: [{ id: 'p', lat: 'x' }], flights: 'no', tombstones: [{ store: 'cache', id: 'z', deletedAt: 1 }] })
    expect(d.places).toEqual([])
    expect(d.flights).toEqual([])
    expect(d.tombstones).toEqual([])
  })
})

describe('CSV e formule di Excel', () => {
  it('neutralizza le celle che Excel eseguirebbe come formule e le ripristina all\'importazione', () => {
    const flight = {
      id: 'a', date: '2026-12-19', startTime: '', place: '=HYPERLINK("http://x","clic")', durationMin: 5,
      batteryPct: null, batteryId: '+1', maxHeightM: null, notes: '@SUM(A1)', problem: false, problemNote: '-2',
    }
    const csv = flightsToCsv([flight])
    expect(csv).not.toMatch(/;=|;\+|;@|;-2/)
    const back = csvToFlights(csv, () => 'x').flights[0]
    expect(back.place).toBe(flight.place)
    expect(back.batteryId).toBe('+1')
    expect(back.notes).toBe('@SUM(A1)')
    expect(back.problemNote).toBe('-2')
  })
})
