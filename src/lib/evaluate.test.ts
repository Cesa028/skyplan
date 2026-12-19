import { describe, expect, it } from 'vitest'
import { DEFAULT_THRESHOLDS, checkLimit, evaluateHour, findBestHours } from './evaluate'
import type { HourContext, HourEvaluation, HourWeather, Thresholds } from './types'

const T: Thresholds = { ...DEFAULT_THRESHOLDS, maxWind: 25, maxGust: 30, maxPrecipProbability: 20, minVisibility: 3000, minTemp: 0, maxTemp: 35, maxKp: 6, daylightOnly: true }

const calm = (over: Partial<HourWeather> = {}): HourWeather => ({
  time: Date.UTC(2026, 5, 20, 10),
  temperature: 20,
  precipitation: 0,
  precipitationProbability: 0,
  cloudCover: 30,
  visibility: 20000,
  gusts10: 10,
  wind10: 5,
  windDir10: 90,
  wind80: 8,
  windDir80: 90,
  wind120: 10,
  windDir120: 90,
  ...over,
})

const day: HourContext = { kp: 2, light: { state: 'day', note: '' } }

describe('checkLimit', () => {
  it('verde con margine, giallo entro il 20%, rosso oltre', () => {
    expect(checkLimit(30 - 20, 30, 2).status).toBe('green')
    expect(checkLimit(30 - 25, 30, 2).status).toBe('yellow')
    expect(checkLimit(30 - 24, 30, 2).status).toBe('yellow') // esattamente all'80%
    expect(checkLimit(30 - 30, 30, 2).status).toBe('yellow') // sul limite non è ancora oltre
    expect(checkLimit(30 - 31, 30, 2).status).toBe('red')
  })
  it('usa il margine minimo quando il limite è vicino a zero', () => {
    expect(checkLimit(1, 0, 2).status).toBe('yellow')
    expect(checkLimit(3, 0, 2).status).toBe('green')
  })
})

describe('evaluateHour', () => {
  it('ora tranquilla di giorno: verde senza motivi', () => {
    const r = evaluateHour(calm(), day, T)
    expect(r.status).toBe('green')
    expect(r.reasons).toEqual([])
    expect(r.worstRatio).toBeLessThan(0.8)
  })

  it('raffiche oltre il limite: rosso con il testo atteso', () => {
    const r = evaluateHour(calm({ gusts10: 38 }), day, T)
    expect(r.status).toBe('red')
    expect(r.reasons[0]).toEqual({ status: 'red', text: 'Raffiche a 10 m: 38 km/h, oltre il tuo limite di 30' })
  })

  it('vento in quota vicino al limite: giallo e indica la quota peggiore', () => {
    const r = evaluateHour(calm({ wind120: 22 }), day, T)
    expect(r.status).toBe('yellow')
    expect(r.reasons[0].text).toBe('Vento a 120 m: 22 km/h, vicino al tuo limite di 25')
  })

  it('mostra le velocità in m/s quando richiesto', () => {
    const r = evaluateHour(calm({ gusts10: 36 }), day, T, 'ms')
    expect(r.reasons[0].text).toBe('Raffiche a 10 m: 10 m/s, oltre il tuo limite di 8,3')
  })

  it('visibilità sotto il minimo: rosso', () => {
    const r = evaluateHour(calm({ visibility: 1200 }), day, T)
    expect(r.status).toBe('red')
    expect(r.reasons[0].text).toBe('Visibilità: 1,2 km, sotto il tuo minimo di 3 km')
  })

  it('freddo sotto il minimo e caldo vicino al massimo', () => {
    expect(evaluateHour(calm({ temperature: -2 }), day, T).reasons[0].text).toBe(
      'Temperatura: -2 °C, sotto il tuo minimo di 0 °C',
    )
    const hot = evaluateHour(calm({ temperature: 30 }), day, T)
    expect(hot.status).toBe('yellow')
    expect(hot.reasons[0].text).toContain('vicina al tuo massimo di 35 °C')
  })

  it('pioggia: probabilità oltre il limite e millimetri previsti', () => {
    const r = evaluateHour(calm({ precipitationProbability: 60, precipitation: 0.4 }), day, T)
    expect(r.status).toBe('red')
    expect(r.reasons.map((x) => x.text)).toEqual([
      'Probabilità di pioggia: 60%, oltre il tuo limite di 20%',
      'Pioggia prevista: 0,4 mm',
    ])
  })

  it('di notte è rosso se si vola solo di giorno, altrimenti no', () => {
    const night: HourContext = { kp: 1, light: { state: 'night', note: 'Dopo il tramonto (16:40): volo solo di giorno' } }
    expect(evaluateHour(calm(), night, T).status).toBe('red')
    expect(evaluateHour(calm(), night, { ...T, daylightOnly: false }).status).toBe('green')
  })

  it('luce parziale (ora dell\'alba o del tramonto): giallo', () => {
    const partial: HourContext = { kp: 1, light: { state: 'partial', note: 'Tramonto alle 16:40: luce solo per parte dell\'ora' } }
    expect(evaluateHour(calm(), partial, T).status).toBe('yellow')
  })

  it('Kp: sotto 4 ok, 4–6 attenzione, 7 o più rosso, oltre la soglia utente rosso', () => {
    const at = (kp: number, t = T) => evaluateHour(calm(), { ...day, kp }, t).status
    expect(at(3.33)).toBe('green')
    expect(at(4)).toBe('yellow')
    expect(at(6)).toBe('yellow')
    expect(at(6.67)).toBe('red')
    expect(at(5, { ...T, maxKp: 4 })).toBe('red')
  })

  it('Kp non disponibile non cambia lo stato', () => {
    expect(evaluateHour(calm(), { ...day, kp: null }, T).status).toBe('green')
  })

  it('dato meteo mancante: giallo con spiegazione', () => {
    const r = evaluateHour(calm({ visibility: null }), day, T)
    expect(r.status).toBe('yellow')
    expect(r.reasons[0].text).toBe('Dato mancante: visibilità')
  })

  it('i motivi rossi vengono prima dei gialli', () => {
    const r = evaluateHour(calm({ gusts10: 40, wind120: 22 }), day, T)
    expect(r.reasons.map((x) => x.status)).toEqual(['red', 'yellow'])
  })
})

describe('findBestHours', () => {
  const H = 3_600_000
  const ev = (hour: number, status: HourEvaluation['status'], worstRatio = 0.5): HourEvaluation => ({
    time: hour * H,
    status,
    reasons: [],
    worstRatio,
  })

  it('trova la finestra verde più lunga e l\'ora con più margine', () => {
    const hours = [ev(8, 'red'), ev(9, 'green', 0.6), ev(10, 'green', 0.3), ev(11, 'yellow'), ev(12, 'green'), ev(13, 'green'), ev(14, 'green')]
    const r = findBestHours(hours)
    expect(r.windows[0]).toEqual({ start: 12 * H, end: 15 * H, hours: 3, status: 'green' })
    expect(r.windows[1].hours).toBe(2)
    expect(r.best?.time).toBe(10 * H)
  })

  it('se non ci sono ore verdi propone le gialle', () => {
    const r = findBestHours([ev(9, 'red'), ev(10, 'yellow'), ev(11, 'yellow')])
    expect(r.windows).toEqual([{ start: 10 * H, end: 12 * H, hours: 2, status: 'yellow' }])
  })

  it('giornata tutta rossa: nessuna finestra', () => {
    const r = findBestHours([ev(9, 'red'), ev(10, 'red')])
    expect(r.windows).toEqual([])
    expect(r.best).toBeNull()
  })
})
