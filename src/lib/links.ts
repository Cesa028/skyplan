/**
 * Collegamenti tra le tabelle: droni ↔ voli ↔ luoghi. Modulo puro.
 * Un volo punta a un drone (droneId) e a un luogo salvato (placeId); un luogo può elencare
 * anche a mano i droni portati lì (droneIds). I voli vecchi senza placeId si collegano per nome.
 */
import type { Drone, Flight, Place } from './types'

const norm = (s: string) => s.trim().toLowerCase()

/** Il luogo salvato che ha esattamente questo nome (preferendo `prefer` se ce ne sono più di uno). */
export function placeByName(name: string, places: Place[], prefer?: string): Place | undefined {
  const n = norm(name)
  if (!n) return undefined
  const same = places.filter((p) => norm(p.name) === n)
  return same.find((p) => p.id === prefer) ?? same[0]
}

/** Il drone con questo nome (per l'importazione CSV). */
export const droneByName = (name: string, drones: Drone[]): Drone | undefined => drones.find((d) => norm(d.name) === norm(name) && norm(name) !== '')

/** Vero se il volo è avvenuto in quel luogo. */
export const flightAt = (f: Flight, p: Place): boolean => (f.placeId ? f.placeId === p.id : norm(f.place) !== '' && norm(f.place) === norm(p.name))

export const flightsAtPlace = (p: Place, flights: Flight[]): Flight[] => flights.filter((f) => flightAt(f, p))
export const flightsOfDrone = (droneId: string, flights: Flight[]): Flight[] => flights.filter((f) => f.droneId === droneId)

export interface Totals {
  count: number
  minutes: number
  /** Somma delle distanze percorse, in metri */
  distanceM: number
  /** Somma delle quote massime, in metri */
  climbM: number
  /** Contachilometri: distanze più quote, in metri */
  totalM: number
  /** YYYY-MM-DD dell'ultimo volo, '' se nessuno */
  last: string
}
export function totals(list: Flight[]): Totals {
  const distanceM = list.reduce((s, f) => s + (f.distanceM ?? 0), 0)
  const climbM = list.reduce((s, f) => s + (f.maxHeightM ?? 0), 0)
  return {
    count: list.length,
    minutes: list.reduce((s, f) => s + f.durationMin, 0),
    distanceM,
    climbM,
    totalM: distanceM + climbM,
    last: list.reduce((m, f) => (f.date > m ? f.date : m), ''),
  }
}

/** Luoghi dove è stato un drone: quelli segnati a mano sul luogo più quelli dei suoi voli. */
export function placesOfDrone(droneId: string, flights: Flight[], places: Place[]): Place[] {
  const mine = flightsOfDrone(droneId, flights)
  return places.filter((p) => p.droneIds?.includes(droneId) || mine.some((f) => flightAt(f, p)))
}

/** Droni portati in un luogo: segnati a mano oppure usati in un volo lì. */
export function dronesAtPlace(p: Place, flights: Flight[], drones: Drone[]): { drone: Drone; fromFlights: boolean; manual: boolean }[] {
  const here = flightsAtPlace(p, flights)
  return drones
    .map((drone) => ({ drone, manual: Boolean(p.droneIds?.includes(drone.id)), fromFlights: here.some((f) => f.droneId === drone.id) }))
    .filter((x) => x.manual || x.fromFlights)
}

/** Nomi scritti a mano nei voli (non presenti nelle liste), dal volo più recente; senza doppioni. */
export function typedPlaceNames(flights: Flight[], listed: Place[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const f of [...flights].sort((a, b) => b.date.localeCompare(a.date))) {
    const name = f.place.trim()
    const key = name.toLocaleLowerCase('it')
    if (!name || seen.has(key)) continue
    seen.add(key)
    if (f.placeId && listed.some((p) => p.id === f.placeId)) continue
    if (placeByName(name, listed)) continue
    out.push(name)
  }
  return out
}
