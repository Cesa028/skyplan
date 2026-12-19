/** Scarica meteo e Kp per luogo e giorno, poi valuta ogni ora con le soglie dell'utente. */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { getForecast, type Forecast } from '../lib/api/weather'
import { getKp } from '../lib/api/kpApi'
import type { Fetched } from '../lib/api/net'
import { evaluateHour, findBestHours } from '../lib/evaluate'
import { kpAt, maxKpBetween, type KpPoint } from '../lib/kp'
import { getSunInfo, lightForHour } from '../lib/sun'
import type { HourEvaluation, HourWeather, Place, Settings } from '../lib/types'

interface Loadable<T> {
  loading: boolean
  result: Fetched<T> | null
  error: string | null
}

const idle = <T,>(): Loadable<T> => ({ loading: true, result: null, error: null })

export interface PlannedHour {
  weather: HourWeather
  evaluation: HourEvaluation
  kp: number | null
  isNight: boolean
}

export function usePlanData(place: Place, ymd: string, settings: Settings) {
  const [weather, setWeather] = useState<Loadable<Forecast>>(idle)
  const [kp, setKp] = useState<Loadable<KpPoint[]>>(idle)
  const [nonce, setNonce] = useState(0)
  const reload = useCallback(() => setNonce((n) => n + 1), [])

  useEffect(() => {
    const ctrl = new AbortController()
    setWeather((w) => ({ ...w, loading: true, error: null }))
    getForecast(place.lat, place.lon, ymd, ctrl.signal)
      .then((result) => !ctrl.signal.aborted && setWeather({ loading: false, result, error: null }))
      .catch((e: Error) => !ctrl.signal.aborted && setWeather({ loading: false, result: null, error: e.message }))
    return () => ctrl.abort()
  }, [place.lat, place.lon, ymd, nonce])

  useEffect(() => {
    const ctrl = new AbortController()
    setKp((k) => ({ ...k, loading: true, error: null }))
    getKp(ctrl.signal)
      .then((result) => !ctrl.signal.aborted && setKp({ loading: false, result, error: null }))
      .catch((e: Error) => !ctrl.signal.aborted && setKp({ loading: false, result: null, error: e.message }))
    return () => ctrl.abort()
  }, [nonce])

  const forecast = weather.result?.data ?? null
  const kpPoints = useMemo(() => kp.result?.data ?? [], [kp.result])

  const sun = useMemo(
    () => (forecast ? getSunInfo(ymd, place.lat, place.lon, Math.round(forecast.utcOffsetSeconds / 60)) : null),
    [forecast, ymd, place.lat, place.lon],
  )

  const hours = useMemo<PlannedHour[]>(() => {
    if (!forecast || !sun) return []
    return forecast.hours.map((w) => {
      const light = lightForHour(w.time, sun, forecast.timezone)
      const hourKp = kpAt(kpPoints, w.time)
      return {
        weather: w,
        kp: hourKp,
        isNight: light.state === 'night',
        evaluation: evaluateHour(w, { kp: hourKp, light }, settings.thresholds, settings.unit),
      }
    })
  }, [forecast, sun, kpPoints, settings.thresholds, settings.unit])

  // Le ore già passate non contano per le "ore migliori"
  const best = useMemo(() => {
    const now = Date.now()
    return findBestHours(hours.filter((h) => h.weather.time + 3_600_000 > now).map((h) => h.evaluation))
  }, [hours])

  const dayKp = useMemo(() => {
    if (!forecast?.hours.length) return null
    const first = forecast.hours[0].time
    return maxKpBetween(kpPoints, first, forecast.hours[forecast.hours.length - 1].time + 3_600_000)
  }, [forecast, kpPoints])

  return { weather, kp, forecast, sun, hours, best, dayKp, reload }
}
