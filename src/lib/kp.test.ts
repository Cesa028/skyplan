import { describe, expect, it } from 'vitest'
import { kpAt, kpStatus, maxKpBetween, mergeKp, parseKp, parseNoaaTime } from './kp'

describe('parseKp', () => {
  it('legge il formato attuale (oggetti)', () => {
    const json = [
      { time_tag: '2026-12-12T00:00:00', Kp: 2.33, a_running: 9, station_count: 8 },
      { time_tag: '2026-12-12T03:00:00', Kp: 3.67, a_running: 22, station_count: 8 },
    ]
    expect(parseKp(json)).toEqual([
      { time: Date.UTC(2026, 11, 12, 0), kp: 2.33, kind: 'observed' },
      { time: Date.UTC(2026, 11, 12, 3), kp: 3.67, kind: 'observed' },
    ])
  })

  it('legge la previsione con il tipo di dato', () => {
    const json = [{ time_tag: '2026-12-20T06:00:00', kp: 4.67, observed: 'predicted', noaa_scale: 'G1' }]
    expect(parseKp(json)[0]).toEqual({ time: Date.UTC(2026, 11, 20, 6), kp: 4.67, kind: 'predicted' })
  })

  it('legge anche il formato storico a righe', () => {
    const json = [
      ['time_tag', 'kp', 'observed', 'noaa_scale'],
      ['2026-12-20 06:00:00', '5.00', 'predicted', 'G1'],
    ]
    expect(parseKp(json)).toEqual([{ time: Date.UTC(2026, 11, 20, 6), kp: 5, kind: 'predicted' }])
  })

  it('ignora righe rovinate e input non validi', () => {
    expect(parseKp(null)).toEqual([])
    expect(parseKp({})).toEqual([])
    expect(parseKp([{ time_tag: 'boh', Kp: 2 }, { time_tag: '2026-12-12T00:00:00', Kp: null }])).toEqual([])
  })

  it('interpreta l\'ora come UTC', () => {
    expect(parseNoaaTime('2026-12-12T03:00:00')).toBe(Date.UTC(2026, 11, 12, 3))
  })
})

describe('kpAt / maxKpBetween / mergeKp', () => {
  const H = 3_600_000
  const pts = [
    { time: 0, kp: 2, kind: 'observed' as const },
    { time: 3 * H, kp: 5, kind: 'predicted' as const },
  ]
  it('trova il blocco di 3 ore giusto', () => {
    expect(kpAt(pts, 0)).toBe(2)
    expect(kpAt(pts, 2 * H + 59 * 60_000)).toBe(2)
    expect(kpAt(pts, 3 * H)).toBe(5)
    expect(kpAt(pts, 6 * H)).toBeNull()
  })
  it('massimo in un intervallo', () => {
    expect(maxKpBetween(pts, 0, 24 * H)).toBe(5)
    expect(maxKpBetween(pts, 10 * H, 24 * H)).toBeNull()
  })
  it('l\'osservazione prevale sulla previsione per lo stesso blocco', () => {
    const merged = mergeKp([{ time: 3 * H, kp: 3, kind: 'observed' }], pts)
    expect(merged).toEqual([pts[0], { time: 3 * H, kp: 3, kind: 'observed' }])
  })
})

describe('kpStatus', () => {
  it('sotto 4 ok, 4–6 attenzione, 7 o più rosso', () => {
    expect(kpStatus(3.33)).toBe('green')
    expect(kpStatus(3.67)).toBe('yellow') // "4-"
    expect(kpStatus(6.33)).toBe('yellow')
    expect(kpStatus(6.67)).toBe('red') // "7-"
    expect(kpStatus(9)).toBe('red')
  })
})
