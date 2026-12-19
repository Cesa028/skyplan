import { describe, expect, it } from 'vitest'
import { reminderStatus, remindersNeedingAttention } from './reminders'
import type { Reminder } from './types'

const r = (expiry: string): Reminder => ({ kind: 'insurance', expiry, note: '' })
const TODAY = '2026-12-19'

describe('reminderStatus', () => {
  it('non impostata', () => expect(reminderStatus(r(''), TODAY).state).toBe('unset'))
  it('lontana', () => expect(reminderStatus(r('2027-06-01'), TODAY)).toMatchObject({ state: 'ok' }))
  it('vicina (entro 30 giorni)', () =>
    expect(reminderStatus(r('2027-01-10'), TODAY)).toEqual({ state: 'soon', daysLeft: 22, message: 'Scade tra 22 giorni' }))
  it('oggi', () => expect(reminderStatus(r(TODAY), TODAY).message).toBe('Scade oggi'))
  it('scaduta', () =>
    expect(reminderStatus(r('2026-12-18'), TODAY)).toEqual({ state: 'expired', daysLeft: -1, message: 'Scaduta da 1 giorno' }))
  it('elenco di quelle da segnalare', () =>
    expect(remindersNeedingAttention([r('2027-06-01'), r('2026-12-25'), r('')], TODAY)).toHaveLength(1))
})
