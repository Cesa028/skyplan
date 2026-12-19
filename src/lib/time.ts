/** Funzioni di data e ora. Tutti gli istanti sono millisecondi UTC; le date di calendario sono "YYYY-MM-DD". */

const formatters = new Map<string, Intl.DateTimeFormat>()

function fmt(timeZone: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = timeZone + JSON.stringify(options)
  let f = formatters.get(key)
  if (!f) {
    f = new Intl.DateTimeFormat('it-IT', { ...options, timeZone })
    formatters.set(key, f)
  }
  return f
}

/** "07:35" nel fuso del luogo. */
export const formatTime = (ms: number, timeZone: string): string =>
  fmt(timeZone, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ms)

/** "19/12 alle 11:30" nel fuso del dispositivo. */
export const formatStamp = (ms: number): string => {
  const d = new Date(ms)
  const date = d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' })
  const time = d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
  return `${date} alle ${time}`
}

/** "sab 20 dic" */
export const formatDayShort = (ymd: string): string =>
  ymdToUtcDate(ymd).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })

/** "sabato 20 dicembre 2026" */
export const formatDayLong = (ymd: string): string =>
  ymdToUtcDate(ymd).toLocaleDateString('it-IT', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })

export const ymdToUtcDate = (ymd: string): Date => {
  const [y, m, d] = ymd.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

export const isValidYmd = (ymd: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return false
  return ymdToUtcDate(ymd).toISOString().slice(0, 10) === ymd
}

/** Data di calendario di oggi nel fuso del dispositivo. */
export const todayYmd = (now: Date = new Date()): string => {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export const addDays = (ymd: string, days: number): string => {
  const d = ymdToUtcDate(ymd)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** Giorni interi da `from` a `to` (date di calendario). */
export const daysBetween = (from: string, to: string): number =>
  Math.round((ymdToUtcDate(to).getTime() - ymdToUtcDate(from).getTime()) / 86_400_000)

/** "02:05" → "2 h 05 min", "45" → "45 min" */
export const formatDuration = (minutes: number): string => {
  const h = Math.floor(minutes / 60)
  const m = Math.round(minutes % 60)
  return h > 0 ? `${h} h ${String(m).padStart(2, '0')} min` : `${m} min`
}

/** Metri in forma leggibile: "850 m", "1,5 km". */
export const formatMeters = (m: number): string =>
  m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toLocaleString('it-IT', { maximumFractionDigits: 1 })} km`

/** Sempre in km, con un decimale: "0,3 km", "12,4 km". */
export const formatKm = (m: number): string => `${(m / 1000).toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`
