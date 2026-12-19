/** Indice Kp da NOAA SWPC (dati pubblici). Nessun dato dell'utente viene inviato. */
import { mergeKp, parseKp, type KpPoint } from '../kp'
import { fetchJson, withCache, type Fetched } from './net'

const OBSERVED = 'https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json'
const FORECAST = 'https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json'

export function getKp(signal?: AbortSignal): Promise<Fetched<KpPoint[]>> {
  return withCache('kp', async () => {
    const [obs, fc] = await Promise.all([fetchJson(OBSERVED, signal), fetchJson(FORECAST, signal)])
    const points = mergeKp(parseKp(obs), parseKp(fc))
    if (points.length === 0) throw new Error('Dati Kp vuoti')
    return points
  })
}
