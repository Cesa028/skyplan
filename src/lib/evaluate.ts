/**
 * Valutazione delle condizioni di volo, ora per ora.
 * Modulo puro: nessuna dipendenza dall'interfaccia, dalla rete o dal database.
 *
 * Regola dei colori:
 *  - rosso  = oltre il limite dell'utente
 *  - giallo = a meno del 20% dal limite (oppure dato mancante o situazione dubbia)
 *  - verde  = tutto entro i limiti con margine
 */
import type { HourContext, HourEvaluation, HourWeather, Reason, SpeedUnit, Status, Thresholds } from './types'
import { formatDecimal, formatSpeed, formatVisibility, speedNumber } from './units'

/** Quota del limite oltre la quale si passa al giallo (20%). */
export const WARN_FRACTION = 0.2

/** Margine minimo assoluto, per i limiti vicini allo zero (es. 0 °C o 0%). */
const MIN_MARGIN = { speed: 2, percent: 5, visibility: 200, temp: 2 } as const

/** Classi Kp fissate dall'interpretazione dell'app: 4–6 attenzione, 7+ rosso. */
export const KP_WARN_CLASS = 4
export const KP_RED_CLASS = 7

interface Check {
  /** Vicinanza al limite: 0,8 = inizio giallo, 1 = sul limite, >1 = oltre. */
  closeness: number
  status: Status
}

/**
 * Calcola la vicinanza al limite.
 * `distance` è quanto manca al limite (positivo = dentro, negativo = oltre).
 * Il giallo inizia quando distance <= margine (20% del limite, con un minimo assoluto).
 */
export function checkLimit(distance: number, limit: number, minMargin: number): Check {
  const margin = Math.max(Math.abs(limit) * WARN_FRACTION, minMargin)
  const closeness = Math.max(0, 1 - (distance / margin) * WARN_FRACTION)
  const status: Status = distance < 0 ? 'red' : distance <= margin ? 'yellow' : 'green'
  return { closeness, status }
}

const checkMax = (value: number, limit: number, minMargin: number) => checkLimit(limit - value, limit, minMargin)
const checkMin = (value: number, limit: number, minMargin: number) => checkLimit(value - limit, limit, minMargin)

interface Outcome {
  check: Check
  reason?: Reason
}

function describe(check: Check, label: string, over: string, near: string): Outcome {
  if (check.status === 'green') return { check }
  return { check, reason: { status: check.status, text: `${label}, ${check.status === 'red' ? over : near}` } }
}

function missing(what: string): Outcome {
  return { check: { closeness: 0.8, status: 'yellow' }, reason: { status: 'yellow', text: `Dato mancante: ${what}` } }
}

function windOutcome(w: HourWeather, t: Thresholds, unit: SpeedUnit): Outcome {
  const levels = [
    { h: 10, v: w.wind10 },
    { h: 80, v: w.wind80 },
    { h: 120, v: w.wind120 },
  ].filter((l): l is { h: number; v: number } => l.v !== null)
  if (levels.length === 0) return missing('vento')
  const worst = levels.reduce((a, b) => (b.v > a.v ? b : a))
  const check = checkMax(worst.v, t.maxWind, MIN_MARGIN.speed)
  const limit = speedNumber(t.maxWind, unit)
  return describe(
    check,
    `Vento a ${worst.h} m: ${formatSpeed(worst.v, unit)}`,
    `oltre il tuo limite di ${limit}`,
    `vicino al tuo limite di ${limit}`,
  )
}

function gustOutcome(w: HourWeather, t: Thresholds, unit: SpeedUnit): Outcome {
  if (w.gusts10 === null) return missing('raffiche')
  const limit = speedNumber(t.maxGust, unit)
  return describe(
    checkMax(w.gusts10, t.maxGust, MIN_MARGIN.speed),
    `Raffiche a 10 m: ${formatSpeed(w.gusts10, unit)}`,
    `oltre il tuo limite di ${limit}`,
    `vicine al tuo limite di ${limit}`,
  )
}

function rainOutcomes(w: HourWeather, t: Thresholds): Outcome[] {
  const out: Outcome[] = []
  if (w.precipitationProbability === null) out.push(missing('probabilità di pioggia'))
  else
    out.push(
      describe(
        checkMax(w.precipitationProbability, t.maxPrecipProbability, MIN_MARGIN.percent),
        `Probabilità di pioggia: ${Math.round(w.precipitationProbability)}%`,
        `oltre il tuo limite di ${t.maxPrecipProbability}%`,
        `vicina al tuo limite di ${t.maxPrecipProbability}%`,
      ),
    )
  if (w.precipitation !== null && w.precipitation > 0) {
    out.push({
      check: { closeness: 0.8, status: 'yellow' },
      reason: { status: 'yellow', text: `Pioggia prevista: ${formatDecimal(w.precipitation, 1)} mm` },
    })
  }
  return out
}

function visibilityOutcome(w: HourWeather, t: Thresholds): Outcome {
  if (w.visibility === null) return missing('visibilità')
  const limit = formatVisibility(t.minVisibility)
  return describe(
    checkMin(w.visibility, t.minVisibility, MIN_MARGIN.visibility),
    `Visibilità: ${formatVisibility(w.visibility)}`,
    `sotto il tuo minimo di ${limit}`,
    `vicina al tuo minimo di ${limit}`,
  )
}

function temperatureOutcome(w: HourWeather, t: Thresholds): Outcome {
  if (w.temperature === null) return missing('temperatura')
  const value = `Temperatura: ${formatDecimal(w.temperature, 1)} °C`
  const low = checkMin(w.temperature, t.minTemp, MIN_MARGIN.temp)
  const high = checkMax(w.temperature, t.maxTemp, MIN_MARGIN.temp)
  return low.closeness >= high.closeness
    ? describe(low, value, `sotto il tuo minimo di ${t.minTemp} °C`, `vicina al tuo minimo di ${t.minTemp} °C`)
    : describe(high, value, `oltre il tuo massimo di ${t.maxTemp} °C`, `vicina al tuo massimo di ${t.maxTemp} °C`)
}

/** Classe Kp intera: i valori NOAA sono in terzi (es. 4,67 = "5-"). */
export const kpClass = (kp: number): number => Math.round(kp)

function kpOutcome(kp: number | null, t: Thresholds): Outcome {
  if (kp === null) return { check: { closeness: 0, status: 'green' } }
  const cls = kpClass(kp)
  const label = `Indice Kp ${formatDecimal(kp, 1)}`
  if (cls > t.maxKp)
    return {
      check: { closeness: 1.2, status: 'red' },
      reason: { status: 'red', text: `${label}, oltre il tuo limite di ${t.maxKp}: GPS poco affidabile` },
    }
  if (cls >= KP_RED_CLASS)
    return {
      check: { closeness: 1.2, status: 'red' },
      reason: { status: 'red', text: `${label}: tempesta geomagnetica, GPS poco affidabile` },
    }
  if (cls >= KP_WARN_CLASS || cls >= t.maxKp)
    return {
      check: { closeness: 0.9, status: 'yellow' },
      reason: { status: 'yellow', text: `${label}: attività geomagnetica, il GPS può essere meno preciso` },
    }
  return { check: { closeness: (cls / Math.max(t.maxKp, 1)) * 0.8, status: 'green' } }
}

function lightOutcome(ctx: HourContext, t: Thresholds): Outcome {
  if (!t.daylightOnly || ctx.light.state === 'day') return { check: { closeness: 0, status: 'green' } }
  const status: Status = ctx.light.state === 'night' ? 'red' : 'yellow'
  return { check: { closeness: status === 'red' ? 1.2 : 0.9, status }, reason: { status, text: ctx.light.note } }
}

const RANK: Record<Status, number> = { green: 0, yellow: 1, red: 2 }

export function worstStatus(statuses: Status[]): Status {
  return statuses.reduce<Status>((a, b) => (RANK[b] > RANK[a] ? b : a), 'green')
}

/** Valuta un'ora: restituisce stato e motivi in italiano (prima i rossi). */
export function evaluateHour(
  weather: HourWeather,
  ctx: HourContext,
  thresholds: Thresholds,
  unit: SpeedUnit = 'kmh',
): HourEvaluation {
  const outcomes: Outcome[] = [
    lightOutcome(ctx, thresholds),
    windOutcome(weather, thresholds, unit),
    gustOutcome(weather, thresholds, unit),
    ...rainOutcomes(weather, thresholds),
    visibilityOutcome(weather, thresholds),
    temperatureOutcome(weather, thresholds),
    kpOutcome(ctx.kp, thresholds),
  ]
  const reasons = outcomes
    .map((o) => o.reason)
    .filter((r): r is Reason => r !== undefined)
    .sort((a, b) => RANK[b.status] - RANK[a.status])
  return {
    time: weather.time,
    status: worstStatus(outcomes.map((o) => o.check.status)),
    reasons,
    worstRatio: Math.max(...outcomes.map((o) => o.check.closeness)),
  }
}

export interface FlightWindow {
  start: number
  /** fine esclusa (inizio dell'ora successiva) */
  end: number
  hours: number
  status: Status
}

export interface BestHours {
  /** Finestre consecutive verdi (o gialle se non ce ne sono di verdi), dalla più lunga. */
  windows: FlightWindow[]
  /** L'ora con più margine dai limiti, se non è rossa. */
  best: HourEvaluation | null
}

const HOUR_MS = 3_600_000

/** Trova le finestre di volo migliori in una giornata. */
export function findBestHours(hours: HourEvaluation[]): BestHours {
  const runsOf = (status: Status): FlightWindow[] => {
    const runs: FlightWindow[] = []
    for (const h of hours) {
      const last = runs[runs.length - 1]
      if (h.status !== status) continue
      if (last && last.end === h.time) {
        last.end += HOUR_MS
        last.hours += 1
      } else runs.push({ start: h.time, end: h.time + HOUR_MS, hours: 1, status })
    }
    return runs.sort((a, b) => b.hours - a.hours || a.start - b.start)
  }
  const green = runsOf('green')
  const windows = green.length > 0 ? green : runsOf('yellow')
  const candidates = hours.filter((h) => h.status !== 'red')
  const best = candidates.length
    ? candidates.reduce((a, b) => (RANK[b.status] < RANK[a.status] || (b.status === a.status && b.worstRatio < a.worstRatio) ? b : a))
    : null
  return { windows, best }
}

/** Soglie iniziali prudenti. Vanno confrontate con il manuale ufficiale del proprio drone. */
export const DEFAULT_THRESHOLDS: Thresholds = {
  maxWind: 25,
  maxGust: 30,
  maxPrecipProbability: 20,
  minVisibility: 3000,
  minTemp: 0,
  maxTemp: 35,
  maxKp: 6,
  daylightOnly: true,
}
