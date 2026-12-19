import { useEffect, useState } from 'react'
import { BadgeCheck, CalendarClock, FileBadge, ShieldCheck } from 'lucide-react'
import { Banner, Card, Field, LargeTitle, cx, inputCls } from '../components/ui'
import { useApp } from '../hooks/useApp'
import { REMINDER_LABELS, WARN_DAYS, reminderStatus, type ReminderState } from '../lib/reminders'
import { todayYmd } from '../lib/time'
import { isLimited } from '../lib/webLimits'
import { NOTIFY_HOUR, syncReminderNotifications } from '../lib/reminderNotify'
import type { Reminder, ReminderKind } from '../lib/types'

const ICONS: Record<ReminderKind, typeof ShieldCheck> = { insurance: ShieldCheck, dflight: BadgeCheck, license: FileBadge }

const STATE_STYLE: Record<ReminderState, string> = {
  unset: 'bg-surface-2 text-muted',
  ok: 'bg-ok-bg text-ok',
  soon: 'bg-warn-bg text-warn',
  expired: 'bg-bad-bg text-bad',
}

export function RemindersScreen() {
  const { reminders } = useApp()
  return (
    <div className="flex flex-col gap-4">
      <LargeTitle>Promemoria</LargeTitle>
      <Banner tone="info">
        Skyplan ti avvisa dentro l'app quando mancano {WARN_DAYS} giorni o meno a una scadenza
        {isLimited ? '.' : <>, e ti manda una <strong>notifica il giorno prima</strong> alle {NOTIFY_HOUR}, anche ad app chiusa.</>}
      </Banner>
      {reminders.map((r) => (
        <ReminderCard key={r.kind} reminder={r} />
      ))}
    </div>
  )
}

function ReminderCard({ reminder }: { reminder: Reminder }) {
  const { updateReminder, toast, reminders } = useApp()
  const [expiry, setExpiry] = useState(reminder.expiry)
  const [note, setNote] = useState(reminder.note)
  useEffect(() => {
    setExpiry(reminder.expiry)
    setNote(reminder.note)
  }, [reminder])

  const label = REMINDER_LABELS[reminder.kind]
  const Icon = ICONS[reminder.kind]
  const status = reminderStatus({ ...reminder, expiry }, todayYmd())

  const save = async (patch: Partial<Reminder>) => {
    const next = { ...reminder, expiry, note, ...patch }
    if (next.expiry === reminder.expiry && next.note === reminder.note) return
    try {
      await updateReminder(next)
      toast('Promemoria salvato')
      // Alla prima scadenza impostata chiede il permesso per le notifiche (Android)
      if (next.expiry) void syncReminderNotifications(reminders.map((x) => (x.kind === next.kind ? next : x)), true).catch(() => undefined)
    } catch {
      toast('Non sono riuscito a salvare. Riprova.', { tone: 'error' })
    }
  }

  return (
    <Card aria-labelledby={`rem-${reminder.kind}`}>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-surface-2">
            <Icon className="size-5 text-primary" aria-hidden />
          </div>
          <div>
            <h2 id={`rem-${reminder.kind}`} className="font-semibold leading-snug">
              {label.title}
            </h2>
            <p className="text-[13px] text-muted">{label.hint}</p>
          </div>
        </div>
      </div>
      <p className={cx('mb-3 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold', STATE_STYLE[status.state])} aria-live="polite">
        <CalendarClock className="size-3.5" aria-hidden />
        {status.message}
      </p>
      <div className="flex flex-col gap-3">
        <Field label="Data di scadenza">
          {(p) => (
            <input
              {...p}
              type="date"
              value={expiry}
              onChange={(e) => {
                setExpiry(e.target.value)
                void save({ expiry: e.target.value })
              }}
            />
          )}
        </Field>
        <Field label="Nota" help="Es. numero di polizza, codice operatore">
          {(p) => <input {...p} type="text" autoComplete="off" className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => save({ note })} />}
        </Field>
      </div>
    </Card>
  )
}
