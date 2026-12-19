/** Scadenze (assicurazione, registrazione D-Flight, attestato): calcolo dello stato. Modulo puro. */
import type { Reminder, ReminderKind } from './types'
import { daysBetween, isValidYmd } from './time'

/** Quanti giorni prima della scadenza l'app comincia ad avvisare. */
export const WARN_DAYS = 30

export const REMINDER_LABELS: Record<ReminderKind, { title: string; hint: string }> = {
  insurance: { title: 'Assicurazione RC', hint: 'Polizza di responsabilità civile per il drone' },
  dflight: { title: 'Registrazione operatore D-Flight', hint: 'Codice operatore UAS da rinnovare sul portale D-Flight' },
  license: { title: 'Attestato pilota', hint: 'Attestato A1/A3 o A2 rilasciato da ENAC' },
}

export const REMINDER_KINDS: ReminderKind[] = ['insurance', 'dflight', 'license']

export type ReminderState = 'unset' | 'ok' | 'soon' | 'expired'

export interface ReminderStatus {
  state: ReminderState
  daysLeft: number | null
  message: string
}

export function reminderStatus(r: Reminder, today: string, warnDays = WARN_DAYS): ReminderStatus {
  if (!isValidYmd(r.expiry)) return { state: 'unset', daysLeft: null, message: 'Scadenza non impostata' }
  const days = daysBetween(today, r.expiry)
  if (days < 0) return { state: 'expired', daysLeft: days, message: `Scaduta da ${-days} ${-days === 1 ? 'giorno' : 'giorni'}` }
  if (days === 0) return { state: 'soon', daysLeft: 0, message: 'Scade oggi' }
  if (days <= warnDays) return { state: 'soon', daysLeft: days, message: `Scade tra ${days} ${days === 1 ? 'giorno' : 'giorni'}` }
  return { state: 'ok', daysLeft: days, message: `Valida ancora ${days} giorni` }
}

/** Scadenze che richiedono attenzione (vicine o già passate). */
export function remindersNeedingAttention(list: Reminder[], today: string): Reminder[] {
  return list.filter((r) => {
    const s = reminderStatus(r, today).state
    return s === 'soon' || s === 'expired'
  })
}
