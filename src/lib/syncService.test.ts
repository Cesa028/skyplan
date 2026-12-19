import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DriveNotFoundError } from './api/drive'
import { AuthRequiredError, type AuthProvider } from './auth/types'
import * as db from './db'
import type { SyncDoc } from './sync'
import { SyncService, type SyncDeps } from './syncService'
import type { Flight } from './types'

const flight = (id: string, notes = ''): Flight => ({
  id,
  date: '2026-12-19',
  startTime: '',
  place: 'Rimini',
  durationMin: 10,
  batteryPct: null,
  batteryId: '',
  maxHeightM: null,
  notes,
  problem: false,
  problemNote: '',
})

/** Drive finto: un solo file in memoria. */
function fakeDrive() {
  const files = new Map<string, SyncDoc>()
  let seq = 0
  return {
    files,
    findSyncFile: vi.fn(async () => files.keys().next().value ?? null),
    downloadSyncDoc: vi.fn(async (_t: string, id: string) => {
      const d = files.get(id)
      if (!d) throw new DriveNotFoundError('x')
      return structuredClone(d)
    }),
    createSyncFile: vi.fn(async (_t: string, doc: SyncDoc) => {
      const id = `f${++seq}`
      files.set(id, structuredClone(doc))
      return id
    }),
    updateSyncFile: vi.fn(async (_t: string, id: string, doc: SyncDoc) => {
      if (!files.has(id)) throw new DriveNotFoundError('x')
      files.set(id, structuredClone(doc))
    }),
    deleteSyncFile: vi.fn(async (_t: string, id: string) => void files.delete(id)),
  }
}

const auth = (over: Partial<AuthProvider> = {}): AuthProvider => ({
  signIn: async () => ({ email: 'pilota@example.com', name: 'Pilota' }),
  accessToken: async () => 'token',
  signOut: async () => undefined,
  ...over,
})

let drive: ReturnType<typeof fakeDrive>
let onChanged: ReturnType<typeof vi.fn>
const service = (a: AuthProvider | null = auth()) =>
  new SyncService({ auth: a, drive, onLocalDataChanged: onChanged } as unknown as SyncDeps)

beforeEach(async () => {
  await db.deleteAll()
  drive = fakeDrive()
  onChanged = vi.fn()
})

describe('SyncService', () => {
  it('senza accesso Google (browser) è "non disponibile"', async () => {
    const s = service(null)
    await s.start()
    expect(s.current.status).toBe('unavailable')
  })

  it('primo accesso: carica su Drive i voli già presenti sul dispositivo', async () => {
    await db.saveFlight(flight('a', 'volo del telefono'))
    const s = service()
    await s.start()
    expect(s.current.status).toBe('signed-out')
    await s.signIn()
    expect(s.current).toMatchObject({ status: 'idle', account: { email: 'pilota@example.com' } })
    const remote = [...drive.files.values()][0]
    expect(remote.flights.map((f) => f.notes)).toEqual(['volo del telefono'])
  })

  it('scarica i voli aggiunti e cancellati da un altro dispositivo', async () => {
    await db.saveFlight(flight('a'))
    await db.saveFlight(flight('b'))
    const s = service()
    await s.start()
    await s.signIn()

    // Il PC aggiunge "c" e cancella "a"
    const [id, remote] = [...drive.files.entries()][0]
    const later = Date.now() + 1000
    remote.flights = remote.flights.filter((f) => f.id !== 'a')
    remote.flights.push({ ...flight('c', 'dal PC'), updatedAt: later })
    remote.tombstones.push({ key: 'flights:a', store: 'flights', id: 'a', deletedAt: later })
    drive.files.set(id, remote)

    await s.syncNow()
    expect((await db.listFlights()).map((f) => f.id).sort()).toEqual(['b', 'c'])
    expect(onChanged).toHaveBeenCalled()
  })

  it('se il file su Drive è stato cancellato, lo ricrea', async () => {
    const s = service()
    await s.start()
    await s.signIn()
    drive.files.clear()
    await db.saveFlight(flight('z'))
    await s.syncNow()
    expect(s.current.status).toBe('idle')
    expect([...drive.files.values()][0].flights.map((f) => f.id)).toEqual(['z'])
  })

  it('accesso scaduto: stato "auth-required" con messaggio chiaro, i dati locali restano', async () => {
    await db.saveFlight(flight('a'))
    let expired = false
    const s = service(auth({ accessToken: async () => {
      if (expired) throw new AuthRequiredError()
      return 'token'
    } }))
    await s.start()
    await s.signIn()
    expired = true
    await s.syncNow()
    expect(s.current.status).toBe('auth-required')
    expect(s.current.error).toMatch(/accedi di nuovo/)
    expect(await db.listFlights()).toHaveLength(1)
  })

  it('errore di rete: stato "error" con il messaggio', async () => {
    const s = service()
    await s.start()
    await s.signIn()
    drive.findSyncFile.mockRejectedValueOnce(new Error('Impossibile raggiungere Google Drive. Controlla la connessione.'))
    await db.deleteMeta('drive-file-id')
    await s.syncNow()
    expect(s.current).toMatchObject({ status: 'error', error: 'Impossibile raggiungere Google Drive. Controlla la connessione.' })
  })

  it('uscita con cancellazione della copia su Drive', async () => {
    const s = service()
    await s.start()
    await s.signIn()
    expect(drive.files.size).toBe(1)
    await s.signOut(true)
    expect(drive.files.size).toBe(0)
    expect(s.current).toMatchObject({ status: 'signed-out', account: null })
  })
})
