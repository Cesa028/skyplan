import { describe, expect, it } from 'vitest'
import { getSunInfo, lightForHour } from './sun'
import { formatTime } from './time'

const RIMINI = { lat: 44.0576, lon: 12.5653 }
const TZ = 'Europe/Rome'
const minutesOfDay = (ms: number) => {
  const [h, m] = formatTime(ms, TZ).split(':').map(Number)
  return h * 60 + m
}
const near = (ms: number | null, hhmm: string, tolerance = 10) => {
  expect(ms).not.toBeNull()
  const [h, m] = hhmm.split(':').map(Number)
  expect(Math.abs(minutesOfDay(ms!) - (h * 60 + m))).toBeLessThanOrEqual(tolerance)
}

describe('getSunInfo – Rimini', () => {
  // Valori di riferimento approssimati (effemeridi pubbliche), tolleranza ±10 minuti
  it('solstizio d\'estate (ora legale, UTC+2)', () => {
    const s = getSunInfo('2026-06-21', RIMINI.lat, RIMINI.lon, 120)
    near(s.sunrise, '05:29')
    near(s.sunset, '20:59')
  })

  it('solstizio d\'inverno (ora solare, UTC+1)', () => {
    const s = getSunInfo('2026-12-21', RIMINI.lat, RIMINI.lon, 60)
    near(s.sunrise, '07:35')
    near(s.sunset, '16:32')
  })

  it('l\'ora d\'oro è dentro la giornata e nell\'ordine giusto', () => {
    const s = getSunInfo('2026-12-19', RIMINI.lat, RIMINI.lon, 60)
    expect(s.goldenMorning!.start).toBe(s.sunrise)
    expect(s.goldenMorning!.end).toBeGreaterThan(s.sunrise!)
    expect(s.goldenEvening!.end).toBe(s.sunset)
    expect(s.goldenEvening!.start).toBeLessThan(s.sunset!)
    expect(s.goldenMorning!.end).toBeLessThan(s.goldenEvening!.start)
  })

  it('restituisce la data di calendario richiesta, non quella del giorno prima o dopo', () => {
    const s = getSunInfo('2026-03-29', RIMINI.lat, RIMINI.lon, 120) // giorno del cambio d'ora
    expect(new Date(s.sunrise!).toISOString().slice(0, 10)).toBe('2026-03-29')
    expect(new Date(s.sunset!).toISOString().slice(0, 10)).toBe('2026-03-29')
  })
})

describe('getSunInfo – casi polari', () => {
  it('notte polare a Tromsø a dicembre', () => {
    const s = getSunInfo('2026-12-19', 69.65, 18.96, 60)
    expect(s.alwaysDown).toBe(true)
    expect(s.sunrise).toBeNull()
    expect(lightForHour(Date.UTC(2026, 11, 19, 11), s, 'Europe/Oslo').state).toBe('night')
  })
})

describe('lightForHour', () => {
  const s = getSunInfo('2026-12-19', RIMINI.lat, RIMINI.lon, 60)
  const localHour = (h: number) => Date.UTC(2026, 11, 19, h - 1) // UTC+1

  it('distingue notte, alba, giorno e tramonto', () => {
    expect(lightForHour(localHour(5), s, TZ).state).toBe('night')
    expect(lightForHour(localHour(7), s, TZ)).toMatchObject({ state: 'partial' })
    expect(lightForHour(localHour(7), s, TZ).note).toMatch(/^Alba alle 07:\d\d/)
    expect(lightForHour(localHour(12), s, TZ).state).toBe('day')
    expect(lightForHour(localHour(16), s, TZ).note).toMatch(/^Tramonto alle 16:\d\d/)
    expect(lightForHour(localHour(18), s, TZ).note).toMatch(/^Dopo il tramonto/)
  })
})
