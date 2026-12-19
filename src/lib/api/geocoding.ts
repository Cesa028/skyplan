/**
 * Ricerca dei luoghi. Prima OpenStreetMap tramite Photon (trova anche frazioni, località, monti e locali,
 * es. "Montebello (RN)" o "Osteria La Chiacchiera"); se non risponde, Open-Meteo Geocoding (solo comuni).
 * Si inviano solo il testo cercato e, per ordinare i risultati vicini prima, le coordinate del luogo attivo.
 */
import { placeId } from '../db'
import type { Place } from '../types'
import { fetchJson } from './net'

/** Sigle delle province italiane: "Montebello (RN)" diventa "Montebello Rimini". */
const PROVINCE: Record<string, string> = {
  AG: 'Agrigento', AL: 'Alessandria', AN: 'Ancona', AO: 'Aosta', AP: 'Ascoli Piceno', AQ: "L'Aquila", AR: 'Arezzo', AT: 'Asti',
  AV: 'Avellino', BA: 'Bari', BG: 'Bergamo', BI: 'Biella', BL: 'Belluno', BN: 'Benevento', BO: 'Bologna', BR: 'Brindisi',
  BS: 'Brescia', BT: 'Barletta-Andria-Trani', BZ: 'Bolzano', CA: 'Cagliari', CB: 'Campobasso', CE: 'Caserta', CH: 'Chieti',
  CL: 'Caltanissetta', CN: 'Cuneo', CO: 'Como', CR: 'Cremona', CS: 'Cosenza', CT: 'Catania', CZ: 'Catanzaro', EN: 'Enna',
  FC: 'Forlì-Cesena', FE: 'Ferrara', FG: 'Foggia', FI: 'Firenze', FM: 'Fermo', FR: 'Frosinone', GE: 'Genova', GO: 'Gorizia',
  GR: 'Grosseto', IM: 'Imperia', IS: 'Isernia', KR: 'Crotone', LC: 'Lecco', LE: 'Lecce', LI: 'Livorno', LO: 'Lodi', LT: 'Latina',
  LU: 'Lucca', MB: 'Monza e Brianza', MC: 'Macerata', ME: 'Messina', MI: 'Milano', MN: 'Mantova', MO: 'Modena', MS: 'Massa-Carrara',
  MT: 'Matera', NA: 'Napoli', NO: 'Novara', NU: 'Nuoro', OR: 'Oristano', PA: 'Palermo', PC: 'Piacenza', PD: 'Padova', PE: 'Pescara',
  PG: 'Perugia', PI: 'Pisa', PN: 'Pordenone', PO: 'Prato', PR: 'Parma', PT: 'Pistoia', PU: 'Pesaro e Urbino', PV: 'Pavia',
  PZ: 'Potenza', RA: 'Ravenna', RC: 'Reggio Calabria', RE: 'Reggio Emilia', RG: 'Ragusa', RI: 'Rieti', RM: 'Roma', RN: 'Rimini',
  RO: 'Rovigo', SA: 'Salerno', SI: 'Siena', SO: 'Sondrio', SP: 'La Spezia', SR: 'Siracusa', SS: 'Sassari', SU: 'Sud Sardegna',
  SV: 'Savona', TA: 'Taranto', TE: 'Teramo', TN: 'Trento', TO: 'Torino', TP: 'Trapani', TR: 'Terni', TS: 'Trieste', TV: 'Treviso',
  UD: 'Udine', VA: 'Varese', VB: 'Verbano-Cusio-Ossola', VC: 'Vercelli', VE: 'Venezia', VI: 'Vicenza', VR: 'Verona', VT: 'Viterbo',
  VV: 'Vibo Valentia', SM: 'San Marino',
}

/** "Montebello (RN)" → "Montebello Rimini"; il resto resta com'è. */
export function expandProvince(query: string): string {
  return query.replace(/\(\s*([a-zA-Z]{2})\s*\)/g, (m, s: string) => (PROVINCE[s.toUpperCase()] ? ` ${PROVINCE[s.toUpperCase()]}` : m)).replace(/\s+/g, ' ').trim()
}

/** Tipi di OpenStreetMap che non sono "luoghi" da scegliere (strade, fossi e canali, confini, terreni...). */
// Gli edifici con un nome restano: molti monumenti (es. l'Arco d'Augusto di Rimini) sono segnati così
const SKIP_KEYS = new Set(['highway', 'landuse', 'boundary', 'railway', 'power', 'waterway', 'man_made', 'barrier', 'public_transport', 'route'])

const KIND: Record<string, string> = {
  restaurant: 'Ristorante', cafe: 'Bar', bar: 'Bar', pub: 'Pub', fast_food: 'Ristorazione', hotel: 'Hotel', guest_house: 'B&B',
  camp_site: 'Campeggio', peak: 'Cima', hamlet: 'Frazione', village: 'Paese', town: 'Città', city: 'Città', locality: 'Località',
  isolated_dwelling: 'Località', suburb: 'Quartiere', castle: 'Castello', beach: 'Spiaggia', park: 'Parco', viewpoint: 'Panorama',
  aerodrome: 'Aeroporto', farm: 'Agriturismo', attraction: 'Attrazione', lake: 'Lago',
}

/** Città e paesi: con il nome esatto vanno sempre prima dei locali omonimi (es. "Roma" prima di "Hotel Roma"). */
const SETTLEMENT = new Set(['city', 'town', 'village'])
const settlements = new WeakSet<Place>()

interface PhotonFeature {
  geometry?: { coordinates?: [number, number] }
  properties?: Record<string, string | undefined>
}

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Nome ridotto all'essenziale per i confronti: "Arco d'Augusto" e "arco di augusto" diventano uguali. */
const STOP = new Set(['di', 'd', 'del', 'della', 'dello', 'dei', 'degli', 'delle', 'de', 'la', 'il', 'lo', 'l', 'le', 'i', 'gli'])
export const nameKey = (s: string) =>
  norm(s)
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !STOP.has(w))
    .join(' ')

/** Varianti con e senza apostrofo: "arco di augusto" ↔ "arco d'augusto" (OpenStreetMap usa l'una o l'altra). */
export function queryVariants(q: string): string[] {
  const elided = q.replace(/\b(d)i\s+(?=[aeiouàèéìòù])/gi, "$1'")
  const full = q.replace(/\b(d)['’]\s*(?=[a-zàèéìòù])/gi, '$1i ')
  return [...new Set([q, elided, full])].slice(0, 2)
}

/** Distanza approssimata in km (basta per riconoscere i doppioni vicini). */
const km = (a: Place, b: Place) => Math.hypot((a.lat - b.lat) * 111, (a.lon - b.lon) * 111 * Math.cos((a.lat * Math.PI) / 180))

/**
 * Risultati di Photon trasformati in luoghi di Skyplan. Modulo puro.
 * Toglie i doppioni (stesso nome a meno di 2 km, es. i tratti di un fosso) e, se qualche risultato contiene
 * una parola cercata, scarta quelli trovati solo per somiglianza (es. "Vista Bella" cercando "Viserbella").
 */
export function photonToPlaces(json: unknown, query = ''): Place[] {
  const feats = ((json as { features?: PhotonFeature[] })?.features ?? []).slice(0, 30)
  const words = norm(query).split(/[^a-z0-9]+/).filter((w) => w.length >= 3)
  const matches = (name: string) => words.some((w) => norm(name).includes(w))
  const anyMatch = words.length > 0 && feats.some((f) => f.properties?.name && matches(f.properties.name))
  const out: Place[] = []
  for (const f of feats) {
    const p = f.properties ?? {}
    const [lon, lat] = f.geometry?.coordinates ?? []
    if (!p.name || typeof lat !== 'number' || typeof lon !== 'number' || SKIP_KEYS.has(p.osm_key ?? '')) continue
    if (anyMatch && !matches(p.name)) continue
    const town = p.city ?? p.town ?? p.village ?? p.district ?? p.county
    const kind = KIND[p.osm_value ?? '']
    const region = [kind, town && town !== p.name ? town : null, p.state, p.countrycode && p.countrycode !== 'IT' ? p.country : null]
      .filter(Boolean)
      .join(' · ')
    const place: Place = { id: placeId(lat, lon), name: p.name.slice(0, 120), region: region.slice(0, 200), lat, lon, favorite: false, note: '' }
    if (out.some((x) => x.id === place.id || (norm(x.name) === norm(place.name) && km(x, place) < 2))) continue
    if (p.osm_key === 'place' && SETTLEMENT.has(p.osm_value ?? '')) settlements.add(place)
    out.push(place)
  }
  return out
}

/**
 * Ordine dei risultati: prima città e paesi con esattamente il nome cercato (contando "di" e "d'" uguali),
 * poi gli altri con il nome esatto, tra questi prima quelli entro 60 km dal luogo attivo; per il resto l'ordine del servizio.
 */
export function rankPlaces(list: Place[], query: string, near?: { lat: number; lon: number }): Place[] {
  const key = nameKey(query)
  const score = (p: Place) => {
    const exact = nameKey(p.name) === key ? 2 : 0
    const close = near && km(p, { ...p, lat: near.lat, lon: near.lon }) < 60 ? 1 : 0
    return exact ? exact + close + (settlements.has(p) ? 2 : 0) : 0
  }
  return list
    .map((p, i) => ({ p, i, s: score(p) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.p)
    .slice(0, 10)
}

interface GeoResult {
  name: string
  latitude: number
  longitude: number
  admin1?: string
  admin2?: string
  country?: string
}

async function openMeteo(query: string, signal?: AbortSignal): Promise<Place[]> {
  const p = new URLSearchParams({ name: query, count: '10', language: 'it', format: 'json' })
  const json = (await fetchJson(`https://geocoding-api.open-meteo.com/v1/search?${p}`, signal)) as { results?: GeoResult[] }
  return (json.results ?? []).map((r) => ({
    id: placeId(r.latitude, r.longitude),
    name: r.name,
    region: [r.admin2 ?? r.admin1, r.country].filter(Boolean).join(', '),
    lat: r.latitude,
    lon: r.longitude,
    favorite: false,
    note: '',
  }))
}

/** Cerca un luogo; `near` mette prima i risultati vicini (di solito il luogo attivo). */
export async function searchPlaces(query: string, signal?: AbortSignal, near?: { lat: number; lon: number }): Promise<Place[]> {
  const q = expandProvince(query.trim())
  try {
    const ask = (text: string) => {
      const p = new URLSearchParams({ q: text, limit: '30' })
      if (near) {
        p.set('lat', near.lat.toFixed(2))
        p.set('lon', near.lon.toFixed(2))
        p.set('zoom', '12')
        p.set('location_bias_scale', '0.5')
      }
      return fetchJson(`https://photon.komoot.io/api/?${p}`, signal) as Promise<{ features?: PhotonFeature[] }>
    }
    // Basta che risponda una delle due ricerche
    const answers = await Promise.allSettled(queryVariants(q).map(ask))
    if (answers.every((a) => a.status === 'rejected')) throw (answers[0] as PromiseRejectedResult).reason
    const merged = { features: answers.flatMap((a) => (a.status === 'fulfilled' ? (a.value.features ?? []) : [])) }
    const found = rankPlaces(photonToPlaces(merged, q), q, near)
    if (found.length) return found
  } catch (e) {
    if (signal?.aborted) throw e
  }
  return openMeteo(q, signal)
}
/** Posizione del dispositivo tramite il browser (non lascia il dispositivo, se non nella richiesta meteo). */
export function currentPosition(): Promise<{ lat: number; lon: number }> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) return reject(new Error('Questo browser non permette di leggere la posizione.'))
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
      (err) =>
        reject(
          new Error(
            err.code === err.PERMISSION_DENIED
              ? 'Permesso di posizione negato. Puoi attivarlo nelle impostazioni del browser, oppure cercare il luogo per nome.'
              : 'Posizione non disponibile in questo momento. Riprova o cerca il luogo per nome.',
          ),
        ),
      { enableHighAccuracy: false, timeout: 15_000, maximumAge: 300_000 },
    )
  })
}
