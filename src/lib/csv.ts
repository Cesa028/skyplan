/** Esportazione e importazione del logbook in CSV (separatore ";" per Excel in italiano). Modulo puro. */
import { droneByName, placeByName } from './links'
import type { Drone, Flight, Place } from './types'
import { isValidYmd } from './time'

export const CSV_COLUMNS = [
  'id',
  'data',
  'ora_inizio',
  'luogo',
  'drone',
  'durata_min',
  'distanza_m',
  'quota_max_m',
  'problema',
  'nota_problema',
  'note',
] as const

/** Una cella che inizia con = + - @ (o tab/a capo) verrebbe eseguita da Excel come formula: si antepone un apostrofo. */
const FORMULA = /^[=+\-@\t\r]/
const defuse = (v: string): string => (FORMULA.test(v) ? `'${v}` : v)
/** All'importazione si toglie l'apostrofo aggiunto all'esportazione. */
const restore = (v: string): string => (v.startsWith("'") && FORMULA.test(v.slice(1)) ? v.slice(1) : v)
const escapeCell = (raw: string): string => {
  const v = defuse(raw)
  return /[";\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
}
const num = (v: number | null): string => (v === null ? '' : String(v))

export function flightsToCsv(flights: Flight[], drones: Drone[] = []): string {
  const lines = [CSV_COLUMNS.join(';')]
  for (const f of flights) {
    lines.push(
      [
        f.id,
        f.date,
        f.startTime,
        f.place,
        drones.find((d) => d.id === f.droneId)?.name ?? '',
        String(f.durationMin),
        num(f.distanceM),
        num(f.maxHeightM),
        f.problem ? 'sì' : 'no',
        f.problemNote,
        f.notes,
      ]
        .map(escapeCell)
        .join(';'),
    )
  }
  // BOM: Excel riconosce così le lettere accentate
  return '\uFEFF' + lines.join('\r\n') + '\r\n'
}

/** Divide un testo CSV in righe e celle, rispettando virgolette e a capo dentro le celle. */
export function parseCsv(text: string, delimiter: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  const src = text.replace(/^\uFEFF/, '')
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        cell += '"'
        i++
      } else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"') quoted = true
    else if (c === delimiter) {
      row.push(cell)
      cell = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else cell += c
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell)
    rows.push(row)
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''))
}

export interface ImportResult {
  flights: Flight[]
  errors: { line: number; message: string }[]
}

const optionalNumber = (v: string): number | null | undefined => {
  const t = v.trim().replace(',', '.')
  if (t === '') return null
  const n = Number(t)
  return Number.isFinite(n) ? n : undefined
}

const truthy = (v: string) => ['sì', 'si', 'yes', 'true', '1', 'x'].includes(v.trim().toLowerCase())

/** Legge il CSV; il drone e il luogo vengono collegati per nome a quelli salvati, se ci sono. */
export function csvToFlights(text: string, newId: () => string, drones: Drone[] = [], places: Place[] = []): ImportResult {
  const firstLine = text.replace(/^\uFEFF/, '').split(/\r?\n/, 1)[0] ?? ''
  const delimiter = firstLine.split(';').length >= firstLine.split(',').length ? ';' : ','
  const rows = parseCsv(text, delimiter)
  const result: ImportResult = { flights: [], errors: [] }
  if (rows.length === 0) {
    result.errors.push({ line: 1, message: 'Il file è vuoto.' })
    return result
  }
  const header = rows[0].map((h) => h.trim().toLowerCase())
  const col = (name: (typeof CSV_COLUMNS)[number] | 'altezza_max_m') => header.indexOf(name)
  if (col('data') < 0 || col('durata_min') < 0) {
    result.errors.push({ line: 1, message: 'Intestazione non riconosciuta: servono almeno le colonne "data" e "durata_min".' })
    return result
  }
  rows.slice(1).forEach((r, idx) => {
    const line = idx + 2
    const get = (name: (typeof CSV_COLUMNS)[number] | 'altezza_max_m') => (col(name) >= 0 ? restore((r[col(name)] ?? '').trim()) : '')
    const date = get('data')
    if (!isValidYmd(date)) return result.errors.push({ line, message: `data non valida ("${date}"), serve AAAA-MM-GG` })
    const duration = optionalNumber(get('durata_min'))
    if (duration === undefined || duration === null || duration < 0)
      return result.errors.push({ line, message: 'durata mancante o non valida' })
    const distance = optionalNumber(get('distanza_m'))
    // "altezza_max_m" è il nome della colonna nei file esportati fino alla versione 1.6
    const height = optionalNumber(get('quota_max_m') || get('altezza_max_m'))
    if (distance === undefined || height === undefined)
      return result.errors.push({ line, message: 'distanza o quota non numeriche' })
    result.flights.push({
      id: get('id') || newId(),
      date,
      startTime: /^\d{2}:\d{2}$/.test(get('ora_inizio')) ? get('ora_inizio') : '',
      place: get('luogo'),
      placeId: placeByName(get('luogo'), places)?.id,
      droneId: droneByName(get('drone'), drones)?.id,
      durationMin: duration,
      distanceM: distance,
      maxHeightM: height,
      problem: truthy(get('problema')),
      problemNote: get('nota_problema'),
      notes: get('note'),
    })
  })
  return result
}
