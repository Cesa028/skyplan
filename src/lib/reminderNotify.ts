/**
 * Notifica di sistema il giorno prima di ogni scadenza (alle 9), anche ad app chiusa.
 * Android: notifiche locali programmate. Windows: notifiche programmate di Windows. Sito: nessuna (solo avviso in app).
 */
import { invoke } from '@tauri-apps/api/core'
import { platform } from './platform'
import { REMINDER_LABELS } from './reminders'
import { isValidYmd } from './time'
import type { Drone, Reminder, ReminderKind } from './types'

/** Ora della notifica, il giorno prima della scadenza. */
export const NOTIFY_HOUR = 9

const IDS: Record<ReminderKind, number> = { insurance: 101, dflight: 102, license: 103 }
/** Le assicurazioni dei droni usano gli id da 1000 a 99999 (ricavati dall'id del drone). */
const droneNotifyId = (id: string) => {
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return 1000 + (h % 99000)
}
const isOurs = (id: number) => (id >= 101 && id <= 103) || (id >= 1000 && id < 100_000)

interface Due {
  key: string
  id: number
  label: string
  expiry: string
}
const dues = (list: Reminder[], drones: Drone[]): Due[] => [
  ...list.map((r) => ({ key: notifyKey(r), id: IDS[r.kind], label: REMINDER_LABELS[r.kind].title, expiry: r.expiry })),
  ...drones.map((d) => ({ key: `drone:${d.id}:${d.insuranceExpiry}`, id: droneNotifyId(d.id), label: `Assicurazione di ${d.name}`, expiry: d.insuranceExpiry })),
]

export interface PlannedNotification {
  id: number
  /** Millisecondi Unix */
  at: number
  title: string
  body: string
}

const itDate = (ymd: string) => ymd.split('-').reverse().join('/')

/** Chiave che identifica l'avviso di una certa scadenza (per non ripeterlo). */
export const notifyKey = (r: Reminder) => `${r.kind}:${r.expiry}`

/**
 * Notifiche da programmare: una per scadenza impostata, alle 9 del giorno prima.
 * Se le 9 del giorno prima sono già passate ma la scadenza è ancora futura (es. scadenza impostata per domani
 * nel pomeriggio), avvisa tra un minuto, una volta sola (`alreadyNotified`). Modulo puro.
 */
export function planReminderNotifications(
  list: Reminder[],
  now = Date.now(),
  alreadyNotified: ReadonlySet<string> = new Set(),
  drones: Drone[] = [],
): PlannedNotification[] {
  const out: PlannedNotification[] = []
  for (const r of dues(list, drones)) {
    if (!isValidYmd(r.expiry)) continue
    const [y, m, d] = r.expiry.split('-').map(Number)
    let at = new Date(y, m - 1, d - 1, NOTIFY_HOUR, 0, 0, 0).getTime()
    if (at <= now) {
      const expiryStart = new Date(y, m - 1, d).getTime()
      if (now >= expiryStart || alreadyNotified.has(r.key)) continue
      at = now + 60_000
    }
    out.push({ id: r.id, at, title: `Domani scade: ${r.label}`, body: `La scadenza è il ${itDate(r.expiry)}. Ricordati di rinnovarla per volare in regola.` })
  }
  return out
}

const NOTIFIED_KEY = 'skyplan-reminder-notified'
const readNotified = (): Set<string> => {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(NOTIFIED_KEY) ?? '[]')
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
  } catch {
    return new Set()
  }
}
/** Segna come già avvisate le scadenze la cui notifica "di recupero" è stata programmata. */
const rememberCatchUp = (items: Due[], plan: PlannedNotification[], now: number) => {
  const set = readNotified()
  for (const r of items) if (plan.some((n) => n.id === r.id && n.at - now <= 120_000)) set.add(r.key)
  localStorage.setItem(NOTIFIED_KEY, JSON.stringify([...set].slice(-60)))
}

let last = ''

/** Riprogramma tutte le notifiche delle scadenze (sostituisce quelle vecchie). */
export async function syncReminderNotifications(list: Reminder[], askPermission = false, drones: Drone[] = []): Promise<void> {
  if (platform === 'web') return
  const now = Date.now()
  const items = dues(list, drones)
  const plan = planReminderNotifications(list, now, readNotified(), drones).slice(0, 50)
  const key = JSON.stringify(plan.map((n) => [n.id, n.title, n.body]))
  if (key === last && !askPermission) return
  if (platform === 'windows') {
    await invoke('schedule_reminder_notifications', { items: plan })
    rememberCatchUp(items, plan, now)
  } else if (platform === 'android') {
    const { LocalNotifications } = await import('@capacitor/local-notifications')
    const pending = await LocalNotifications.getPending()
    const ours = pending.notifications.filter((n) => isOurs(n.id))
    if (ours.length) await LocalNotifications.cancel({ notifications: ours.map((n) => ({ id: n.id })) })
    if (!plan.length) {
      last = key
      return
    }
    let perm = await LocalNotifications.checkPermissions()
    if (perm.display !== 'granted' && askPermission) perm = await LocalNotifications.requestPermissions()
    if (perm.display !== 'granted') return
    await LocalNotifications.schedule({
      notifications: plan.map((n) => ({ id: n.id, title: n.title, body: n.body, schedule: { at: new Date(n.at), allowWhileIdle: true } })),
    })
    rememberCatchUp(items, plan, now)
  }
  last = key
}
