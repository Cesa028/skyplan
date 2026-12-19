import { useEffect, useMemo, useState } from 'react'
import { CalendarClock, Drone as DroneIcon, Gauge, MapPin, NotebookPen, Plus, ShieldCheck, Timer, Trash2 } from 'lucide-react'
import { ReminderCard, STATE_STYLE } from '../components/ReminderCard'
import { Banner, Button, EmptyState, Field, LargeTitle, SectionTitle, Sheet, cx } from '../components/ui'
import { useApp } from '../hooks/useApp'
import * as db from '../lib/db'
import { flightsOfDrone, placesOfDrone, totals } from '../lib/links'
import { NOTIFY_HOUR, syncReminderNotifications } from '../lib/reminderNotify'
import { WARN_DAYS, droneInsurance, reminderStatus } from '../lib/reminders'
import { formatDayShort, formatDuration, formatKm, formatMeters, isValidYmd, todayYmd } from '../lib/time'
import type { Drone, DroneClass, Flight } from '../lib/types'

const CLASS_LABELS: { value: DroneClass; label: string }[] = [
  { value: '', label: 'Non indicata' },
  { value: 'C0', label: 'C0 (sotto 250 g)' },
  { value: 'C1', label: 'C1 (sotto 900 g)' },
  { value: 'C2', label: 'C2 (sotto 4 kg)' },
  { value: 'C3', label: 'C3' },
  { value: 'C4', label: 'C4' },
  { value: 'legacy', label: 'Senza marcatura (legacy)' },
]

export function DronesScreen({ navigate }: { navigate: (to: string) => void }) {
  const { drones, reminders, dataVersion } = useApp()
  const [flights, setFlights] = useState<Flight[]>([])
  const [editing, setEditing] = useState<Drone | 'new' | null>(null)
  useEffect(() => {
    void db.listFlights().then(setFlights).catch(() => setFlights([]))
  }, [dataVersion, editing])

  // L'assicurazione "generale" resta visibile finché non ci sono droni, o se ha ancora una data
  const general = reminders.filter((r) => r.kind !== 'insurance' || drones.length === 0 || r.expiry)

  return (
    <div className="flex flex-col gap-4">
      <LargeTitle
        action={
          <Button variant="primary" icon={Plus} onClick={() => setEditing('new')}>
            Aggiungi drone
          </Button>
        }
      >
        Droni
      </LargeTitle>

      {drones.length === 0 ? (
        <EmptyState
          icon={DroneIcon}
          title="Nessun drone"
          action={
            <Button variant="primary" icon={Plus} onClick={() => setEditing('new')}>
              Aggiungi il tuo drone
            </Button>
          }
        >
          Aggiungi i tuoi droni con la loro assicurazione: potrai collegarli ai voli del logbook e ai luoghi visitati.
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-2">
          {drones.map((d) => (
            <li key={d.id}>
              <DroneRow drone={d} flights={flights} onOpen={() => setEditing(d)} />
            </li>
          ))}
        </ul>
      )}

      <SectionTitle icon={CalendarClock}>Scadenze del pilota</SectionTitle>
      <Banner tone="info">
        Skyplan ti avvisa quando mancano {WARN_DAYS} giorni o meno a una scadenza, comprese le assicurazioni dei droni, e ti manda una{' '}
        <strong>notifica il giorno prima</strong> alle {NOTIFY_HOUR}, anche ad app chiusa.
      </Banner>
      {general.map((r) => (
        <ReminderCard key={r.kind} reminder={r} />
      ))}

      <DroneSheet drone={editing} flights={flights} onClose={() => setEditing(null)} navigate={navigate} />
    </div>
  )
}

function DroneRow({ drone, flights, onOpen }: { drone: Drone; flights: Flight[]; onOpen: () => void }) {
  const { places } = useApp()
  const t = totals(flightsOfDrone(drone.id, flights))
  const nPlaces = placesOfDrone(drone.id, flights, places).length
  const ins = reminderStatus(droneInsurance(drone), todayYmd())
  return (
    <button
      type="button"
      onClick={onOpen}
      className="w-full rounded-2xl border border-line bg-surface p-3.5 text-left shadow-card transition duration-150 hover:border-muted/60 active:scale-[0.99]"
    >
      <span className="flex items-start gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-info-bg">
          <DroneIcon className="size-6 text-primary" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{drone.name}</span>
          <span className="block truncate text-[13px] text-muted">
            {[drone.model, drone.classMark && drone.classMark !== 'legacy' ? `Classe ${drone.classMark}` : '', drone.massG ? `${drone.massG} g` : ''].filter(Boolean).join(' · ') || 'Nessun dettaglio'}
          </span>
          <span className={cx('mt-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold', STATE_STYLE[ins.state])}>
            <ShieldCheck className="size-3.5" aria-hidden />
            {ins.state === 'unset' ? 'Assicurazione non impostata' : `Assicurazione: ${ins.message.toLowerCase()}`}
          </span>
          <span className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm tabular">
            <span className="inline-flex items-center gap-1.5">
              <NotebookPen className="size-4 text-muted" aria-hidden /> {t.count} {t.count === 1 ? 'volo' : 'voli'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Timer className="size-4 text-muted" aria-hidden /> {formatDuration(t.minutes)}
            </span>
            <span className="inline-flex items-center gap-1.5" title="Distanze percorse più quote dei voli">
              <Gauge className="size-4 text-muted" aria-hidden /> {formatKm(t.totalM)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="size-4 text-muted" aria-hidden /> {nPlaces} {nPlaces === 1 ? 'luogo' : 'luoghi'}
            </span>
          </span>
        </span>
      </span>
    </button>
  )
}

const emptyDrone = (): Drone => ({ id: db.newId(), name: '', model: '', serial: '', classMark: '', massG: null, insuranceExpiry: '', insuranceNote: '', notes: '' })

function DroneSheet({ drone, flights, onClose, navigate }: { drone: Drone | 'new' | null; flights: Flight[]; onClose: () => void; navigate: (to: string) => void }) {
  const { drones, places, reminders, upsertDrone, removeDrone, updateReminder, toast } = useApp()
  const [d, setD] = useState<Drone>(emptyDrone)
  const [mass, setMass] = useState('')
  const [error, setError] = useState<string | null>(null)
  const isNew = drone === 'new'

  useEffect(() => {
    if (!drone) return
    let base = drone === 'new' ? emptyDrone() : drone
    // Il primo drone eredita l'assicurazione impostata prima che esistessero i droni
    const general = reminders.find((r) => r.kind === 'insurance')
    if (drone === 'new' && drones.length === 0 && general?.expiry) base = { ...base, insuranceExpiry: general.expiry, insuranceNote: general.note }
    setD(base)
    setMass(base.massG == null ? '' : String(base.massG))
    setError(null)
  }, [drone, drones.length, reminders])

  const mine = useMemo(() => (drone && drone !== 'new' ? flightsOfDrone(drone.id, flights) : []), [drone, flights])
  const where = useMemo(() => (drone && drone !== 'new' ? placesOfDrone(drone.id, flights, places) : []), [drone, flights, places])
  if (!drone) return null

  const set = <K extends keyof Drone>(k: K, v: Drone[K]) => setD((x) => ({ ...x, [k]: v }))
  const ins = reminderStatus(droneInsurance(d), todayYmd())
  const t = totals(mine)

  const save = async () => {
    const name = d.name.trim()
    if (!name) return setError('Dai un nome al drone, es. "Mini 4 Pro".')
    const m = mass.trim() === '' ? null : Number(mass.replace(',', '.'))
    if (m !== null && !(m > 0 && m < 1_000_000)) return setError('Il peso va scritto in grammi, es. 249.')
    if (d.insuranceExpiry && !isValidYmd(d.insuranceExpiry)) return setError('Data di scadenza non valida.')
    const next: Drone = { ...d, name: name.slice(0, 200), model: d.model.trim(), serial: d.serial.trim(), massG: m, insuranceNote: d.insuranceNote.trim(), notes: d.notes.trim() }
    try {
      await upsertDrone(next)
      // L'assicurazione generale è passata al primo drone: si svuota per non avere due avvisi uguali
      const general = reminders.find((r) => r.kind === 'insurance')
      if (isNew && drones.length === 0 && general?.expiry && general.expiry === next.insuranceExpiry) await updateReminder({ ...general, expiry: '', note: '' })
      if (next.insuranceExpiry) void syncReminderNotifications(reminders, true, [...drones.filter((x) => x.id !== next.id), next]).catch(() => undefined)
      toast(isNew ? 'Drone aggiunto' : 'Drone salvato')
      onClose()
    } catch {
      setError('Non sono riuscito a salvare. Riprova.')
    }
  }

  const remove = async () => {
    const old = drone as Drone
    await removeDrone(old.id)
    onClose()
    toast(`${old.name} eliminato. I voli restano nel logbook.`, { tone: 'info', action: { label: 'Annulla', run: () => void upsertDrone(old) } })
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={isNew ? 'Nuovo drone' : d.name || 'Drone'}
      footer={
        <>
          {!isNew && (
            <Button variant="danger" icon={Trash2} onClick={() => void remove()} className="mr-auto">
              Elimina
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            Annulla
          </Button>
          <Button variant="primary" onClick={() => void save()}>
            Salva
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Nome *">
          {(p) => <input {...p} type="text" autoComplete="off" maxLength={200} value={d.name} onChange={(e) => set('name', e.target.value)} placeholder="Es. Mini 4 Pro" />}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Marca e modello">
            {(p) => <input {...p} type="text" autoComplete="off" maxLength={200} value={d.model} onChange={(e) => set('model', e.target.value)} placeholder="Es. DJI Mini 4 Pro" />}
          </Field>
          <Field label="Numero di serie">
            {(p) => <input {...p} type="text" autoComplete="off" maxLength={100} value={d.serial} onChange={(e) => set('serial', e.target.value)} />}
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Classe">
            {(p) => (
              <select {...p} value={d.classMark} onChange={(e) => set('classMark', e.target.value as DroneClass)}>
                {CLASS_LABELS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Peso al decollo" suffix="g">
            {(p) => <input {...p} type="number" inputMode="numeric" min={1} value={mass} onChange={(e) => setMass(e.target.value)} />}
          </Field>
        </div>

        <div className="flex flex-col gap-3 rounded-2xl border border-line p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 font-semibold">
              <ShieldCheck className="size-5 text-primary" aria-hidden /> Assicurazione RC
            </span>
            <span className={cx('rounded-full px-2.5 py-1 text-xs font-semibold', STATE_STYLE[ins.state])}>{ins.message}</span>
          </div>
          <Field label="Scadenza">
            {(p) => <input {...p} type="date" value={d.insuranceExpiry} onChange={(e) => set('insuranceExpiry', e.target.value)} />}
          </Field>
          <Field label="Compagnia e numero di polizza">
            {(p) => <input {...p} type="text" autoComplete="off" maxLength={2000} value={d.insuranceNote} onChange={(e) => set('insuranceNote', e.target.value)} />}
          </Field>
        </div>

        <Field label="Note">
          {(p) => <textarea {...p} rows={2} maxLength={2000} className={cx(p.className, 'py-2.5')} value={d.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Eliche cambiate, firmware, accessori..." />}
        </Field>

        {!isNew && (
          <>
            <div className="grid grid-cols-3 gap-2" aria-label="Contachilometri">
              <KmTile label="Km totali" value={formatKm(t.totalM)} strong />
              <KmTile label="Distanza" value={formatMeters(t.distanceM)} />
              <KmTile label="Quota" value={formatMeters(t.climbM)} />
            </div>
            <p className="-mt-2 text-[12px] text-muted">Km totali = distanze percorse più quote massime dei voli con questo drone.</p>
            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold">
                Voli con questo drone <span className="font-normal text-muted">· {t.count} · {formatDuration(t.minutes)}</span>
              </h3>
              {mine.length === 0 ? (
                <p className="text-sm text-muted">Nessun volo ancora. Nel logbook scegli questo drone quando registri un volo.</p>
              ) : (
                <ul className="flex flex-col divide-y divide-line-soft rounded-xl bg-surface-2 px-3 text-sm">
                  {mine.slice(0, 5).map((f) => (
                    <li key={f.id} className="flex justify-between gap-3 py-2">
                      <span className="truncate first-letter:uppercase">
                        {formatDayShort(f.date)} · {f.place || 'Luogo non indicato'}
                      </span>
                      <span className="shrink-0 text-muted tabular">{formatDuration(f.durationMin)}</span>
                    </li>
                  ))}
                </ul>
              )}
              {mine.length > 5 && (
                <Button size="sm" variant="ghost" onClick={() => navigate('logbook')}>
                  Vedi tutti nel logbook
                </Button>
              )}
            </div>
            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold">Luoghi dove ha volato</h3>
              {where.length === 0 ? (
                <p className="text-sm text-muted">Nessuno. I luoghi si collegano dai voli o dalla scheda del luogo in Luoghi.</p>
              ) : (
                <ul className="flex flex-wrap gap-2">
                  {where.map((p) => (
                    <li key={p.id} className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-3 py-1.5 text-sm">
                      <MapPin className="size-4 text-primary" aria-hidden /> {p.name}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
        {error && (
          <p role="alert" className="text-sm text-bad">
            {error}
          </p>
        )}
      </div>
    </Sheet>
  )
}

function KmTile({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="rounded-xl bg-surface-2 p-2.5">
      <p className="text-[12px] text-muted">{label}</p>
      <p className={cx('font-semibold tabular', strong ? 'text-lg text-primary' : 'text-base')}>{value}</p>
    </div>
  )
}
