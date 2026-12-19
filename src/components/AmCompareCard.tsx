import { useEffect, useState } from 'react'
import { Scale } from 'lucide-react'
import { AM_AVAILABLE, getMeteoAm, type AmHour } from '../lib/api/meteoam'
import type { PlannedHour } from '../hooks/usePlanData'
import { formatTime } from '../lib/time'
import { speedNumber, unitLabel } from '../lib/units'
import type { Place, SpeedUnit } from '../lib/types'
import { Card, SectionTitle } from './ui'

const round = (n: number | null) => (n == null ? '–' : String(Math.round(n)))

/** Confronto con le previsioni dell'Aeronautica Militare (solo app Windows). Non influisce sui semafori. */
export function AmCompareCard({ place, hours, unit, timeZone }: { place: Place; hours: PlannedHour[]; unit: SpeedUnit; timeZone: string }) {
  const [am, setAm] = useState<AmHour[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!AM_AVAILABLE) return
    let live = true
    setAm(null)
    setError(null)
    getMeteoAm(place.lat, place.lon)
      .then((r) => live && setAm(r))
      .catch((e: Error) => live && setError(e.message))
    return () => {
      live = false
    }
  }, [place.lat, place.lon])

  if (!AM_AVAILABLE) return null
  const byTime = new Map((am ?? []).map((h) => [h.time, h]))
  // Una riga ogni 2 ore, solo di giorno
  const rows = hours.filter((h) => !h.isNight).filter((_, i) => i % 2 === 0)

  return (
    <Card aria-labelledby="am-title">
      <SectionTitle icon={Scale}>
        <span id="am-title">Confronto con l'Aeronautica Militare</span>
      </SectionTitle>
      {error ? (
        <p className="text-sm text-muted">Previsioni dell'Aeronautica Militare non disponibili: {error}</p>
      ) : !am ? (
        <p className="text-sm text-muted">Caricamento…</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[20rem] text-sm tabular">
            <thead className="text-left text-[12px] text-muted">
              <tr>
                <th className="py-1 pr-2 font-medium">Ora</th>
                <th className="py-1 pr-2 font-medium">Temp. °C<br />Open-Meteo / AM</th>
                <th className="py-1 font-medium">Vento 10 m {unitLabel(unit)}<br />Open-Meteo / AM</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((h) => {
                const a = byTime.get(h.weather.time)
                return (
                  <tr key={h.weather.time} className="border-t border-line">
                    <td className="py-1.5 pr-2">{formatTime(h.weather.time, timeZone)}</td>
                    <td className="py-1.5 pr-2">
                      {round(h.weather.temperature)} / {round(a?.temperature ?? null)}
                    </td>
                    <td className="py-1.5">
                      {h.weather.wind10 == null ? '–' : speedNumber(h.weather.wind10, unit)} /{' '}
                      {a?.windKmh == null ? '–' : speedNumber(a.windKmh, unit)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-[12px] text-muted">
        Fonte: Servizio Meteo dell'Aeronautica Militare (meteoam.it). Solo confronto: i semafori usano Open-Meteo.
      </p>
    </Card>
  )
}
