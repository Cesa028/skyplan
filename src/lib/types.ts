export type Status = 'green' | 'yellow' | 'red'
export type SpeedUnit = 'kmh' | 'ms'
export type ThemeChoice = 'dark' | 'light' | 'system'

/** Dati meteo di una singola ora. Velocità in km/h, visibilità in metri. */
export interface HourWeather {
  /** Inizio dell'ora, in millisecondi UTC. */
  time: number
  temperature: number | null
  precipitation: number | null
  precipitationProbability: number | null
  cloudCover: number | null
  visibility: number | null
  gusts10: number | null
  wind10: number | null
  windDir10: number | null
  wind80: number | null
  windDir80: number | null
  wind120: number | null
  windDir120: number | null
}

export interface Thresholds {
  /** km/h, vale per il vento a 10, 80 e 120 m */
  maxWind: number
  /** km/h, raffiche a 10 m */
  maxGust: number
  /** % */
  maxPrecipProbability: number
  /** metri */
  minVisibility: number
  /** °C */
  minTemp: number
  /** °C */
  maxTemp: number
  /** indice Kp (0–9) */
  maxKp: number
  daylightOnly: boolean
}

export type LightState = 'day' | 'partial' | 'night'

export interface HourContext {
  /** Kp previsto per quell'ora, null se non disponibile. */
  kp: number | null
  light: { state: LightState; note: string }
}

export interface Reason {
  status: Exclude<Status, 'green'>
  text: string
}

export interface HourEvaluation {
  time: number
  status: Status
  reasons: Reason[]
  /** Quanto si è vicini al limite più stretto: 0 = lontanissimo, 1 = sul limite, >1 = oltre. */
  worstRatio: number
}

export type PlaceListKind = 'wish' | 'visited'

export interface Place {
  /** "lat,lon" arrotondati a 4 decimali */
  id: string
  name: string
  region?: string
  lat: number
  lon: number
  favorite: boolean
  /** Lista personale: luogo da visitare o già visitato */
  list?: PlaceListKind
  /** YYYY-MM-DD: quando è stato visitato (solo per list = 'visited') */
  visitedOn?: string
  /** Appunti personali sul luogo (com'è andata, dove decollare, parcheggio...) */
  diary?: string
  /** Droni portati in questo luogo (id della tabella droni) */
  droneIds?: string[]
  /** Nota dell'utente sullo spazio aereo, es. "vicino all'aeroporto: serve autorizzazione" */
  note: string
  /** Ultima modifica (ms), per la sincronizzazione */
  updatedAt?: number
}

export interface Settings {
  thresholds: Thresholds
  unit: SpeedUnit
  theme: ThemeChoice
  lastPlaceId: string | null
  welcomeDismissed: boolean
  /** L'utente ha già scelto (o saltato) la zona al primo avvio */
  placeChosen?: boolean
  /** l'invito ad attivare il blocco (passkey/biometria) è già stato mostrato */
  lockOffered?: boolean
  /** Blocco dell'app con impronta, volto o PIN del dispositivo (solo Android) */
  appLock: boolean
  /** Ultima modifica (ms) di soglie, unità e tema: sono le sole impostazioni sincronizzate */
  updatedAt?: number
}

export interface Flight {
  id: string
  /** YYYY-MM-DD */
  date: string
  /** HH:MM, facoltativa */
  startTime: string
  /** Nome del luogo (testo libero, o il nome del luogo collegato) */
  place: string
  /** Luogo salvato collegato (id della tabella luoghi), facoltativo */
  placeId?: string
  /** Drone usato (id della tabella droni), facoltativo */
  droneId?: string
  durationMin: number
  /** Percentuale di batteria consumata (0–100), facoltativa */
  batteryPct: number | null
  /** Identificativo della batteria, es. "B2", facoltativo */
  batteryId: string
  maxHeightM: number | null
  notes: string
  problem: boolean
  problemNote: string
  updatedAt?: number
}

export type ReminderKind = 'insurance' | 'dflight' | 'license'

export interface Reminder {
  kind: ReminderKind
  /** YYYY-MM-DD oppure stringa vuota se non impostata */
  expiry: string
  note: string
  updatedAt?: number
}

/** Classe di marcatura UE del drone (C0…C4), "legacy" per i droni senza marcatura. */
export type DroneClass = '' | 'C0' | 'C1' | 'C2' | 'C3' | 'C4' | 'legacy'

export interface Drone {
  id: string
  /** Nome che gli dà l'utente, es. "Mini 4 Pro" o "Il piccolo" */
  name: string
  /** Marca e modello */
  model: string
  serial: string
  classMark: DroneClass
  /** Peso al decollo in grammi */
  massG: number | null
  /** Scadenza dell'assicurazione RC di questo drone, YYYY-MM-DD o '' */
  insuranceExpiry: string
  /** Compagnia, numero di polizza... */
  insuranceNote: string
  notes: string
  updatedAt?: number
}

export type SyncedStore = 'places' | 'flights' | 'reminders' | 'drones'

/** Traccia di un elemento cancellato, perché la cancellazione arrivi anche sugli altri dispositivi. */
export interface Tombstone {
  /** "flights:<id>" */
  key: string
  store: SyncedStore
  id: string
  deletedAt: number
}
