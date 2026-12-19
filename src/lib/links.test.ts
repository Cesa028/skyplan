import { describe, expect, it } from 'vitest'
import { csvToFlights, flightsToCsv } from './csv'
import { dronesAtPlace, flightsAtPlace, placeByName, placesOfDrone, totals, typedPlaceNames } from './links'
import { planReminderNotifications } from './reminderNotify'
import { emptyDoc, mergeDocs, parseSyncDoc } from './sync'
import type { Drone, Flight, Place } from './types'
import { cleanDrone, cleanFlight, cleanPlace } from './validate'

const drone = (id: string, name: string, extra: Partial<Drone> = {}): Drone => ({
  id, name, model: '', serial: '', classMark: '', massG: null, insuranceExpiry: '', insuranceNote: '', notes: '', ...extra,
})
const place = (id: string, name: string, extra: Partial<Place> = {}): Place => ({ id, name, lat: 44, lon: 12, favorite: false, note: '', ...extra })
const flight = (id: string, extra: Partial<Flight>): Flight => ({
  id, date: '2026-12-01', startTime: '', place: '', durationMin: 10, distanceM: null, maxHeightM: null, notes: '', problem: false, problemNote: '', ...extra,
})

const mini = drone('d1', 'Mini 4 Pro')
const avata = drone('d2', 'Avata')
const monte = place('p1', 'Montebello')
const rimini = place('p2', 'Rimini', { droneIds: ['d2'] })
const flights = [
  flight('f1', { droneId: 'd1', placeId: 'p1', place: 'Montebello', durationMin: 20 }),
  flight('f2', { droneId: 'd1', place: 'montebello', durationMin: 5, date: '2026-12-05' }), // vecchio volo: collegato per nome
  flight('f3', { droneId: 'd2', place: 'Altrove' }),
]

describe('collegamenti droni ↔ voli ↔ luoghi', () => {
  it('voli di un luogo: per id o, nei voli vecchi, per nome', () => expect(flightsAtPlace(monte, flights).map((f) => f.id)).toEqual(['f1', 'f2']))
  it('totali e contachilometri (distanze + quote)', () => {
    expect(totals(flights.slice(0, 2))).toEqual({ count: 2, minutes: 25, distanceM: 0, climbM: 0, totalM: 0, last: '2026-12-05' })
    const t = totals([flight('a', { distanceM: 1500, maxHeightM: 100 }), flight('b', { distanceM: 2300, maxHeightM: null }), flight('c', {})])
    expect([t.distanceM, t.climbM, t.totalM]).toEqual([3800, 100, 3900])
  })
  it('nomi scritti a mano nei voli, senza doppioni né luoghi delle liste', () => {
    const fl = [
      flight('a', { place: 'Molo di Rimini', date: '2026-11-01' }),
      flight('b', { place: 'Spiaggia Viserba', date: '2026-12-01' }),
      flight('c', { place: 'molo di rimini ', date: '2026-10-01' }),
      flight('d', { place: 'montebello' }),
      flight('e', { place: '' }),
    ]
    expect(typedPlaceNames(fl, [monte, rimini])).toEqual(['Spiaggia Viserba', 'Molo di Rimini'])
  })
  it('CSV vecchio con la colonna altezza_max_m', () => {
    const r = csvToFlights('data;durata_min;altezza_max_m;batteria_pct\n2026-12-01;10;90;50\n', () => 'x')
    expect(r.flights[0]).toMatchObject({ maxHeightM: 90, distanceM: null })
  })
  it('luoghi di un drone: dai voli e segnati a mano', () => {
    expect(placesOfDrone('d1', flights, [monte, rimini]).map((p) => p.id)).toEqual(['p1'])
    expect(placesOfDrone('d2', flights, [monte, rimini]).map((p) => p.id)).toEqual(['p2'])
  })
  it('droni di un luogo, con la provenienza', () => {
    expect(dronesAtPlace(monte, flights, [mini, avata])).toEqual([{ drone: mini, manual: false, fromFlights: true }])
    expect(dronesAtPlace(rimini, flights, [mini, avata])).toEqual([{ drone: avata, manual: true, fromFlights: false }])
  })
  it('luogo per nome, preferendo quello attivo se ci sono omonimi', () => {
    const other = place('p9', 'Montebello')
    expect(placeByName(' montebello ', [monte, other])?.id).toBe('p1')
    expect(placeByName('Montebello', [monte, other], 'p9')?.id).toBe('p9')
    expect(placeByName('', [monte])).toBeUndefined()
  })
})

describe('droni nei dati', () => {
  it('validazione: campi sconosciuti scartati, classe e date controllate', () => {
    expect(cleanDrone({ id: 'x', name: 'A', classMark: 'C9', insuranceExpiry: '31/12/2026', massG: -3, evil: 1 })).toEqual(drone('x', 'A'))
    expect(cleanDrone({ name: 'senza id' })).toBeNull()
    expect(cleanFlight({ ...flights[0], droneId: 42 })?.droneId).toBeUndefined()
    expect(cleanPlace({ ...rimini, droneIds: ['d2', 'd2', 5, ''] })?.droneIds).toEqual(['d2'])
  })
  it('sincronizzazione: unione per id, vince la modifica più recente, la cancellazione vale', () => {
    const a = { ...emptyDoc(), drones: [{ ...mini, updatedAt: 1 }, { ...avata, updatedAt: 1 }] }
    const b = { ...emptyDoc(), drones: [{ ...mini, name: 'Mini nuovo', updatedAt: 2 }], tombstones: [{ key: 'drones:d2', store: 'drones' as const, id: 'd2', deletedAt: 5 }] }
    expect(mergeDocs(a, b).drones.map((d) => d.name)).toEqual(['Mini nuovo'])
  })
  it('un file di sincronizzazione vecchio, senza droni, è valido', () => expect(parseSyncDoc({ app: 'skyplan', places: [] }).drones).toEqual([]))
  it('CSV: il drone viaggia per nome', () => {
    const csv = flightsToCsv([flights[0]], [mini])
    expect(csv.split('\r\n')[1]).toContain(';Mini 4 Pro;')
    const back = csvToFlights(csv, () => 'n', [mini], [monte])
    expect(back.flights[0]).toMatchObject({ droneId: 'd1', placeId: 'p1' })
    expect(csvToFlights(csv, () => 'n').flights[0].droneId).toBeUndefined()
  })
  it('notifica per l\'assicurazione di ogni drone', () => {
    const now = new Date(2026, 11, 19, 12, 0).getTime()
    const plan = planReminderNotifications([], now, new Set(), [drone('d1', 'Mini', { insuranceExpiry: '2027-03-01' }), drone('d2', 'Avata', { insuranceExpiry: '2027-04-01' })])
    expect(plan.map((n) => n.title)).toEqual(['Domani scade: Assicurazione di Mini', 'Domani scade: Assicurazione di Avata'])
    expect(new Set(plan.map((n) => n.id)).size).toBe(2)
    expect(plan.every((n) => n.id >= 1000 && n.id < 100_000)).toBe(true)
  })
})
