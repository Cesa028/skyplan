import { describe, expect, it } from 'vitest'
import { emptyDoc, mergeDocs, parseSyncDoc, sameContent, type SyncDoc } from './sync'
import { DEFAULT_THRESHOLDS } from './evaluate'
import type { Flight } from './types'

const flight = (id: string, updatedAt: number, notes = ''): Flight => ({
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
  updatedAt,
})

const doc = (over: Partial<SyncDoc>): SyncDoc => ({ ...emptyDoc(), ...over })

describe('mergeDocs', () => {
  it('unisce voli diversi dei due dispositivi', () => {
    const m = mergeDocs(doc({ flights: [flight('a', 1)] }), doc({ flights: [flight('b', 2)] }))
    expect(m.flights.map((f) => f.id).sort()).toEqual(['a', 'b'])
  })

  it('per lo stesso volo vince la modifica più recente, in qualsiasi ordine', () => {
    const phone = doc({ flights: [flight('a', 10, 'dal telefono')] })
    const pc = doc({ flights: [flight('a', 20, 'dal PC')] })
    expect(mergeDocs(phone, pc).flights[0].notes).toBe('dal PC')
    expect(mergeDocs(pc, phone).flights[0].notes).toBe('dal PC')
  })

  it('una cancellazione successiva elimina il volo anche dall\'altro dispositivo', () => {
    const a = doc({ tombstones: [{ key: 'flights:x', store: 'flights', id: 'x', deletedAt: 50 }] })
    const b = doc({ flights: [flight('x', 40)] })
    const m = mergeDocs(a, b)
    expect(m.flights).toEqual([])
    expect(m.tombstones).toHaveLength(1)
  })

  it('una modifica fatta dopo la cancellazione fa "rinascere" il volo', () => {
    const a = doc({ tombstones: [{ key: 'flights:x', store: 'flights', id: 'x', deletedAt: 50 }] })
    const b = doc({ flights: [flight('x', 60)] })
    expect(mergeDocs(a, b).flights).toHaveLength(1)
  })

  it('impostazioni: vince la più recente; se una manca, resta l\'altra', () => {
    const s1 = { thresholds: DEFAULT_THRESHOLDS, unit: 'kmh' as const, theme: 'dark' as const, updatedAt: 1 }
    const s2 = { ...s1, unit: 'ms' as const, updatedAt: 2 }
    expect(mergeDocs(doc({ settings: s1 }), doc({ settings: s2 })).settings?.unit).toBe('ms')
    expect(mergeDocs(doc({ settings: s1 }), doc({})).settings).toEqual(s1)
  })

  it('i promemoria si uniscono per tipo', () => {
    const m = mergeDocs(
      doc({ reminders: [{ kind: 'insurance', expiry: '2027-01-01', note: '', updatedAt: 5 }] }),
      doc({ reminders: [{ kind: 'insurance', expiry: '2027-06-01', note: '', updatedAt: 9 }] }),
    )
    expect(m.reminders).toEqual([{ kind: 'insurance', expiry: '2027-06-01', note: '', updatedAt: 9 }])
  })

  it('elementi vecchi senza data di modifica perdono contro quelli datati', () => {
    const old = { ...flight('a', 0, 'vecchio') }
    delete old.updatedAt
    expect(mergeDocs(doc({ flights: [old] }), doc({ flights: [flight('a', 1, 'nuovo')] })).flights[0].notes).toBe('nuovo')
  })
})

describe('parseSyncDoc / sameContent', () => {
  it('rifiuta file che non sono di Skyplan', () => {
    expect(() => parseSyncDoc({ hello: 1 })).toThrow()
    expect(() => parseSyncDoc(null)).toThrow()
  })
  it('scarta righe senza identificativo', () => {
    const d = parseSyncDoc({ app: 'skyplan', flights: [flight('a', 1), { nope: true }] })
    expect(d.flights).toHaveLength(1)
  })
  it('riconosce lo stesso contenuto anche in ordine diverso', () => {
    const a = doc({ flights: [flight('a', 1), flight('b', 2)], savedAt: 1 })
    const b = doc({ flights: [flight('b', 2), flight('a', 1)], savedAt: 99 })
    expect(sameContent(a, b)).toBe(true)
    expect(sameContent(a, doc({}))).toBe(false)
  })
})
