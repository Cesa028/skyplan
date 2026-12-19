import { describe, expect, it } from 'vitest'
import { flightsToCsv, csvToFlights } from './csv'
import { parseSyncDoc } from './sync'
import { cleanFlight, cleanPlace, cleanSharedSettings } from './validate'

describe('dati da fuori (backup, Drive)', () => {
  it('scarta luoghi con coordinate assurde o senza id', () => {
    expect(cleanPlace({ id: 'a', name: 'X', lat: 999, lon: 0 })).toBeNull()
    expect(cleanPlace({ name: 'X', lat: 1, lon: 1 })).toBeNull()
    expect(cleanPlace({ id: 'a', name: 'X', lat: 44, lon: 12, favorite: 'sì' })?.favorite).toBe(false)
  })

  it('scarta voli non validi e taglia i testi troppo lunghi', () => {
    expect(cleanFlight({ id: 'f', date: 'ieri', durationMin: 5 })).toBeNull()
    const f = cleanFlight({ id: 'f', date: '2026-12-19', durationMin: 5, notes: 'x'.repeat(10_000) })
    expect(f?.notes.length).toBe(2000)
  })

  it('le impostazioni importate non toccano il blocco dell\'app', () => {
    const s = cleanSharedSettings({ unit: 'ms', theme: 'light', appLock: false, thresholds: { maxWind: 'tanto' } })
    expect(s).not.toHaveProperty('appLock')
    expect(s?.unit).toBe('ms')
    expect(typeof s?.thresholds.maxWind).toBe('number')
  })

  it('il file di Drive viene ripulito', () => {
    const d = parseSyncDoc({ app: 'skyplan', places: [{ id: 'p', lat: 'x' }], flights: 'no', tombstones: [{ store: 'cache', id: 'z', deletedAt: 1 }] })
    expect(d.places).toEqual([])
    expect(d.flights).toEqual([])
    expect(d.tombstones).toEqual([])
  })
})

describe('CSV e formule di Excel', () => {
  it('neutralizza le celle che Excel eseguirebbe come formule e le ripristina all\'importazione', () => {
    const flight = {
      id: 'a', date: '2026-12-19', startTime: '', place: '=HYPERLINK("http://x","clic")', durationMin: 5,
      batteryPct: null, batteryId: '+1', maxHeightM: null, notes: '@SUM(A1)', problem: false, problemNote: '-2',
    }
    const csv = flightsToCsv([flight])
    expect(csv).not.toMatch(/;=|;\+|;@|;-2/)
    const back = csvToFlights(csv, () => 'x').flights[0]
    expect(back.place).toBe(flight.place)
    expect(back.batteryId).toBe('+1')
    expect(back.notes).toBe('@SUM(A1)')
    expect(back.problemNote).toBe('-2')
  })
})

describe('pulsante "Installa l\'app"', async () => {
  const { visitorDevice } = await import('./webLimits')
  it('sceglie la versione in base al dispositivo', () => {
    expect(visitorDevice('Mozilla/5.0 (Linux; Android 15; 2509FPN0BC) AppleWebKit/537.36 Chrome/143 Mobile Safari/537.36')).toBe('android')
    expect(visitorDevice('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/143 Safari/537.36')).toBe('windows')
    expect(visitorDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15')).toBe('other')
  })
})

describe('liste dei luoghi', () => {
  it('tiene lista e data di visita valide e scarta il resto', () => {
    expect(cleanPlace({ id: 'a', name: 'X', lat: 44, lon: 12, list: 'visited', visitedOn: '2026-12-19' })).toMatchObject({ list: 'visited', visitedOn: '2026-12-19' })
    expect(cleanPlace({ id: 'a', name: 'X', lat: 44, lon: 12, list: 'boh', visitedOn: 'ieri' })).toMatchObject({ list: undefined, visitedOn: undefined })
  })
})

describe('ricerca dei luoghi', async () => {
  const { expandProvince, photonToPlaces } = await import('./api/geocoding')
  it('capisce la sigla della provincia', () => {
    expect(expandProvince('Montebello (RN)')).toBe('Montebello Rimini')
    expect(expandProvince('osteria la chiacchiera (rn)')).toBe('osteria la chiacchiera Rimini')
    expect(expandProvince('Bar (XX)')).toBe('Bar (XX)')
  })
  it('tiene frazioni e locali, scarta le strade', () => {
    const places = photonToPlaces({
      features: [
        { geometry: { coordinates: [12.42, 43.98] }, properties: { name: 'Montebello', osm_key: 'place', osm_value: 'hamlet', city: 'Poggio Torriana', state: 'Emilia-Romagna', countrycode: 'IT' } },
        { geometry: { coordinates: [12.4, 43.9] }, properties: { name: 'Via Montebello', osm_key: 'highway', osm_value: 'residential' } },
        { geometry: { coordinates: [12.56, 44.06] }, properties: { name: 'Osteria La Chiacchiera', osm_key: 'amenity', osm_value: 'restaurant', city: 'Rimini', state: 'Emilia-Romagna', countrycode: 'IT' } },
      ],
    })
    expect(places.map((p) => p.name)).toEqual(['Montebello', 'Osteria La Chiacchiera'])
    expect(places[0].region).toBe('Frazione · Poggio Torriana · Emilia-Romagna')
    expect(places[1].region).toBe('Ristorante · Rimini · Emilia-Romagna')
  })
})

describe('ricerca: niente doppioni', async () => {
  const { photonToPlaces } = await import('./api/geocoding')
  it('un solo risultato per Viserbella, senza fossi e nomi solo simili', () => {
    const f = (name: string, key: string, value: string, lon: number, lat: number, city?: string) => ({ geometry: { coordinates: [lon, lat] }, properties: { name, osm_key: key, osm_value: value, city } })
    const places = photonToPlaces(
      {
        features: [
          f('Viserbella', 'place', 'village', 12.5256, 44.0953, 'Rimini'),
          f('Viserbella', 'waterway', 'drain', 12.5246, 44.0966, 'Rimini'),
          f('Viserbella', 'natural', 'beach', 12.5226, 44.0949, 'Rimini'),
          f('Farmacia Viserbella', 'amenity', 'pharmacy', 12.5272, 44.0957, 'Rimini'),
          f('Vistabella', 'place', 'village', -1.15, 41.21),
        ],
      },
      'viserbella',
    )
    expect(places.map((p) => p.name)).toEqual(['Viserbella', 'Farmacia Viserbella'])
  })
})

describe('ricerca: apostrofi e vicinanza', async () => {
  const { queryVariants, rankPlaces, nameKey } = await import('./api/geocoding')
  it('prova anche la forma con l\'apostrofo', () => {
    expect(queryVariants('arco di augusto')).toEqual(['arco di augusto', "arco d'augusto"])
    expect(queryVariants("Arco d'Augusto")).toEqual(["Arco d'Augusto", 'Arco di Augusto'])
    expect(nameKey("Arco d'Augusto")).toBe(nameKey('arco di augusto'))
  })
  it('a parità di nome mette prima il più vicino', () => {
    const p = (name: string, lat: number, lon: number) => ({ id: `${lat},${lon}`, name, lat, lon, favorite: false, note: '' })
    const r = rankPlaces([p('Arco di Augusto', 41.89, 12.48), p('Via Arco di Augusto', 42.9, 12.6), p("Arco d'Augusto", 44.06, 12.57)], 'arco di augusto', { lat: 44.06, lon: 12.57 })
    expect(r.map((x) => x.lat)).toEqual([44.06, 41.89, 42.9])
  })
})
