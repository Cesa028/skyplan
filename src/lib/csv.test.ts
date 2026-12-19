import { describe, expect, it } from 'vitest'
import { csvToFlights, flightsToCsv, parseCsv } from './csv'
import type { Flight } from './types'

const flight: Flight = {
  id: 'a1',
  date: '2026-12-19',
  startTime: '10:30',
  place: 'Rimini; spiaggia "libera"',
  durationMin: 22,
  batteryPct: 65,
  batteryId: 'B2',
  maxHeightM: 80,
  notes: 'riga 1\nriga 2',
  problem: true,
  problemNote: 'perdita segnale',
}

describe('CSV logbook', () => {
  it('esporta e reimporta senza perdere nulla', () => {
    const csv = flightsToCsv([flight])
    expect(csv.startsWith('\uFEFFid;data;')).toBe(true)
    const back = csvToFlights(csv, () => 'nuovo')
    expect(back.errors).toEqual([])
    expect(back.flights).toEqual([flight])
  })

  it('accetta anche il separatore virgola e assegna un id se manca', () => {
    const r = csvToFlights('data,durata_min,luogo\n2026-12-01,15,Riccione\n', () => 'x1')
    expect(r.flights[0]).toMatchObject({ id: 'x1', date: '2026-12-01', durationMin: 15, place: 'Riccione', batteryPct: null })
  })

  it('segnala le righe non valide con il numero di riga', () => {
    const r = csvToFlights('data;durata_min\n19/12/2026;10\n2026-12-19;abc\n2026-12-19;5\n', () => 'id')
    expect(r.flights).toHaveLength(1)
    expect(r.errors.map((e) => e.line)).toEqual([2, 3])
  })

  it('rifiuta un file senza le colonne necessarie', () => {
    const r = csvToFlights('nome;cognome\nMario;Rossi\n', () => 'id')
    expect(r.flights).toEqual([])
    expect(r.errors[0].message).toMatch(/Intestazione/)
  })

  it('parseCsv gestisce virgolette doppie e a capo nelle celle', () => {
    expect(parseCsv('a;"b ""c""";"d\ne"\r\n1;2;3', ';')).toEqual([
      ['a', 'b "c"', 'd\ne'],
      ['1', '2', '3'],
    ])
  })
})
