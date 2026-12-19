import { describe, expect, it } from 'vitest'
import { parseMeteoAm } from './meteoam'

const sample = {
  timeseries: ['2026-12-19T00:00:00Z', '2026-12-19T01:00:00Z'],
  paramlist: ['2t', 'r', 'pmsl', 'tpp', 'wdir', 'wcar', 'wspd', 'wkmh', '2tf', 'icon'],
  datasets: { '0': { '0': { '0': 12, '1': 11 }, '1': { '0': 78, '1': 79 }, '4': { '0': 165, '1': 136 }, '7': { '0': 10, '1': 6 } } },
}

describe('parseMeteoAm', () => {
  it('legge temperatura, vento e umidità per ora', () => {
    const h = parseMeteoAm(sample)
    expect(h).toHaveLength(2)
    expect(h[0]).toEqual({ time: Date.parse('2026-12-19T00:00:00Z'), temperature: 12, windKmh: 10, windDir: 165, humidity: 78 })
    expect(h[1].windKmh).toBe(6)
  })
  it('valori mancanti diventano null', () => {
    expect(parseMeteoAm({ ...sample, datasets: { '0': { '0': { '0': 5 } } } })[1].temperature).toBeNull()
  })
  it('rifiuta risposte sconosciute', () => {
    expect(() => parseMeteoAm({})).toThrow()
  })
})
