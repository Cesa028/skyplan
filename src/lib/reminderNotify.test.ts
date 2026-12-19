import { describe, expect, it } from 'vitest'
import { planReminderNotifications } from './reminderNotify'

describe('notifica il giorno prima della scadenza', () => {
  const now = new Date(2026, 11, 19, 12, 0).getTime()
  it('programma alle 9 del giorno prima', () => {
    const [n] = planReminderNotifications([{ kind: 'insurance', expiry: '2027-03-01', note: '' }], now)
    const at = new Date(n.at)
    expect([at.getFullYear(), at.getMonth(), at.getDate(), at.getHours()]).toEqual([2027, 1, 28, 9])
    expect(n.title).toContain('Assicurazione')
    expect(n.body).toContain('01/03/2027')
  })
  it('salta scadenze non impostate o già arrivate', () => {
    expect(planReminderNotifications([
      { kind: 'insurance', expiry: '', note: '' },
      { kind: 'dflight', expiry: '2026-12-19', note: '' },
      { kind: 'license', expiry: '2026-12-21', note: '' },
    ], now).map((n) => n.id)).toEqual([103])
  })
  it('scadenza domani impostata dopo le 9: avvisa tra un minuto, una volta sola', () => {
    const r = { kind: 'dflight' as const, expiry: '2026-12-20', note: '' }
    expect(planReminderNotifications([r], now)[0].at).toBe(now + 60_000)
    expect(planReminderNotifications([r], now, new Set(['dflight:2026-12-20']))).toEqual([])
  })
})
