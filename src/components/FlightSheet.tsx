import { useEffect, useState, type FormEvent } from 'react'
import { Save, Trash2 } from 'lucide-react'
import { useApp } from '../hooks/useApp'
import { newId } from '../lib/db'
import { placeByName } from '../lib/links'
import { isValidYmd, todayYmd } from '../lib/time'
import type { Flight, Place } from '../lib/types'
import { Button, Field, Sheet, Toggle, cx, inputCls } from './ui'

interface Draft {
  date: string
  startTime: string
  /** id di un luogo delle liste, OTHER per un nome scritto a mano, '' per nessuno */
  placeId: string
  place: string
  droneId: string
  durationMin: string
  batteryPct: string
  batteryId: string
  maxHeightM: string
  notes: string
  problem: boolean
  problemNote: string
}

const OTHER = '__altro'

/** Luogo iniziale: quello collegato al volo, oppure (voli vecchi) quello delle liste con lo stesso nome. */
const initialPlaceId = (f: Flight | null, listed: Place[]): string => {
  if (!f) return ''
  if (f.placeId && listed.some((p) => p.id === f.placeId)) return f.placeId
  const byName = placeByName(f.place, listed)
  return byName ? byName.id : f.place.trim() ? OTHER : ''
}

const toDraft = (f: Flight | null, listed: Place[], defaultDroneId: string): Draft => ({
  date: f?.date ?? todayYmd(),
  startTime: f?.startTime ?? '',
  placeId: initialPlaceId(f, listed),
  place: f?.place ?? '',
  droneId: f ? (f.droneId ?? '') : defaultDroneId,
  durationMin: f ? String(f.durationMin) : '',
  batteryPct: f?.batteryPct == null ? '' : String(f.batteryPct),
  batteryId: f?.batteryId ?? '',
  maxHeightM: f?.maxHeightM == null ? '' : String(f.maxHeightM),
  notes: f?.notes ?? '',
  problem: f?.problem ?? false,
  problemNote: f?.problemNote ?? '',
})

const num = (s: string) => Number(s.replace(',', '.'))

function validate(d: Draft): Partial<Record<keyof Draft, string>> {
  const e: Partial<Record<keyof Draft, string>> = {}
  if (!isValidYmd(d.date)) e.date = 'Inserisci la data del volo.'
  else if (d.date > todayYmd()) e.date = 'La data è nel futuro: il logbook registra voli già fatti.'
  if (d.durationMin.trim() === '' || !(num(d.durationMin) > 0)) e.durationMin = 'Inserisci la durata in minuti (più di 0).'
  else if (num(d.durationMin) > 600) e.durationMin = 'Durata troppo lunga: controlla di averla scritta in minuti.'
  if (d.batteryPct.trim() !== '' && !(num(d.batteryPct) >= 0 && num(d.batteryPct) <= 100)) e.batteryPct = 'Valore tra 0 e 100.'
  if (d.maxHeightM.trim() !== '' && !(num(d.maxHeightM) >= 0 && num(d.maxHeightM) <= 10000)) e.maxHeightM = 'Inserisci un\'altezza valida in metri.'
  return e
}

export function FlightSheet({
  open,
  flight,
  defaultDroneId = '',
  onClose,
  onSave,
  onDelete,
}: {
  open: boolean
  flight: Flight | null
  defaultDroneId?: string
  onClose: () => void
  onSave: (f: Flight) => Promise<void>
  onDelete: (f: Flight) => void
}) {
  const { drones, places } = useApp()
  // Si sceglie tra i luoghi delle liste: prima i visitati (dal più recente), poi quelli da visitare
  const visited = places.filter((p) => p.list === 'visited').sort((a, b) => (b.visitedOn ?? '').localeCompare(a.visitedOn ?? '') || a.name.localeCompare(b.name, 'it'))
  const wish = places.filter((p) => p.list === 'wish').sort((a, b) => a.name.localeCompare(b.name, 'it'))
  // Un volo vecchio collegato a un luogo che non è più nelle liste resta selezionabile
  const extra = places.filter((p) => p.id === flight?.placeId && !p.list)
  const listed = [...visited, ...wish, ...extra]
  const [d, setD] = useState<Draft>(() => toDraft(flight, listed, defaultDroneId))
  const [touched, setTouched] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open) {
      setD(toDraft(flight, listed, defaultDroneId))
      setTouched(false)
    }
    // Si reimposta solo all'apertura della scheda
  }, [open, flight, defaultDroneId])
  const linked = listed.find((p) => p.id === d.placeId)

  const errors = touched ? validate(d) : {}
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }))

  const submit = async (e?: FormEvent) => {
    e?.preventDefault()
    setTouched(true)
    const errs = validate(d)
    if (Object.keys(errs).length) {
      requestAnimationFrame(() => (document.querySelector('[aria-invalid="true"]') as HTMLElement | null)?.focus())
      return
    }
    setSaving(true)
    try {
      await onSave({
        id: flight?.id ?? newId(),
        date: d.date,
        startTime: d.startTime,
        place: linked ? linked.name : d.placeId === OTHER ? d.place.trim() : '',
        placeId: linked?.id,
        droneId: drones.some((x) => x.id === d.droneId) ? d.droneId : undefined,
        durationMin: num(d.durationMin),
        batteryPct: d.batteryPct.trim() === '' ? null : num(d.batteryPct),
        batteryId: d.batteryId.trim(),
        maxHeightM: d.maxHeightM.trim() === '' ? null : num(d.maxHeightM),
        notes: d.notes.trim(),
        problem: d.problem,
        problemNote: d.problem ? d.problemNote.trim() : '',
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={flight ? 'Modifica volo' : 'Nuovo volo'}
      footer={
        <>
          {flight && (
            <Button variant="danger" icon={Trash2} onClick={() => onDelete(flight)} className="mr-auto">
              Elimina
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            Annulla
          </Button>
          <Button variant="primary" icon={Save} onClick={() => submit()} loading={saving} title="Salva (Ctrl+Invio)">
            Salva volo
          </Button>
        </>
      }
    >
      <form
        onSubmit={submit}
        noValidate
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && (e.key === 'Enter' || e.key === 's')) {
            e.preventDefault()
            void submit()
          }
        }}
        className="flex flex-col gap-4"
      >
        <div className="grid grid-cols-2 gap-3">
          <Field label="Data *" error={errors.date}>
            {(p) => <input {...p} type="date" required max={todayYmd()} value={d.date} onChange={(e) => set('date', e.target.value)} />}
          </Field>
          <Field label="Ora di inizio">
            {(p) => <input {...p} type="time" value={d.startTime} onChange={(e) => set('startTime', e.target.value)} />}
          </Field>
        </div>
        <Field
          label="Luogo"
          help={
            listed.length === 0
              ? 'Aggiungi i posti in Luoghi (Visitati o Da visitare) per collegarli ai voli'
              : linked?.list === 'wish'
                ? 'Salvando il volo, questo luogo passa tra i visitati con la data del volo'
                : linked?.visitedOn && linked.visitedOn !== d.date
                  ? `In Luoghi la visita è del ${linked.visitedOn.split('-').reverse().join('/')}`
                  : undefined
          }
        >
          {(p) => (
            <select
              {...p}
              value={d.placeId}
              onChange={(e) => {
                const id = e.target.value
                // Un luogo visitato porta con sé la data della visita: il volo è di quel giorno
                const visit = listed.find((x) => x.id === id)?.visitedOn
                setD((x) => ({ ...x, placeId: id, ...(visit && isValidYmd(visit) ? { date: visit } : {}) }))
              }}
            >
              <option value="">Non indicato</option>
              {visited.length > 0 && (
                <optgroup label="Visitati">
                  {visited.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                      {x.region ? ` · ${x.region.split(' · ').slice(-2).join(', ')}` : ''}
                    </option>
                  ))}
                </optgroup>
              )}
              {wish.length > 0 && (
                <optgroup label="Da visitare">
                  {wish.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                      {x.region ? ` · ${x.region.split(' · ').slice(-2).join(', ')}` : ''}
                    </option>
                  ))}
                </optgroup>
              )}
              {extra.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
              <option value={OTHER}>Altro luogo (scrivi il nome)</option>
            </select>
          )}
        </Field>
        {d.placeId === OTHER && (
          <Field label="Nome del luogo">
            {(p) => <input {...p} type="text" autoComplete="off" maxLength={200} value={d.place} onChange={(e) => set('place', e.target.value)} placeholder="Es. Rimini, molo" />}
          </Field>
        )}
        {drones.length > 0 && (
          <Field label="Drone">
            {(p) => (
              <select {...p} value={d.droneId} onChange={(e) => set('droneId', e.target.value)}>
                <option value="">Non indicato</option>
                {drones.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                    {x.model ? ` (${x.model})` : ''}
                  </option>
                ))}
              </select>
            )}
          </Field>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Durata *" suffix="min" error={errors.durationMin}>
            {(p) => <input {...p} type="number" inputMode="decimal" min={1} required value={d.durationMin} onChange={(e) => set('durationMin', e.target.value)} />}
          </Field>
          <Field label="Altezza massima" suffix="m" error={errors.maxHeightM} help="Categoria Open: max 120 m dal suolo">
            {(p) => <input {...p} type="number" inputMode="numeric" min={0} value={d.maxHeightM} onChange={(e) => set('maxHeightM', e.target.value)} />}
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Batteria usata" suffix="%" error={errors.batteryPct} help="Quanta carica hai consumato">
            {(p) => <input {...p} type="number" inputMode="numeric" min={0} max={100} value={d.batteryPct} onChange={(e) => set('batteryPct', e.target.value)} />}
          </Field>
          <Field label="Quale batteria" help="Es. B1, B2">
            {(p) => <input {...p} type="text" autoComplete="off" value={d.batteryId} onChange={(e) => set('batteryId', e.target.value)} />}
          </Field>
        </div>
        <div className="rounded-xl border border-line px-3 py-1">
          <Toggle checked={d.problem} onChange={(v) => set('problem', v)} label="C'è stato un problema" description="Perdita di segnale, avvisi, atterraggio forzato…" />
          {d.problem && (
            <div className="pb-3">
              <Field label="Che cosa è successo">
                {(p) => <textarea {...p} rows={2} className={cx(inputCls, 'py-2.5')} value={d.problemNote} onChange={(e) => set('problemNote', e.target.value)} />}
              </Field>
            </div>
          )}
        </div>
        <Field label="Note">
          {(p) => <textarea {...p} rows={3} className={cx(inputCls, 'py-2.5')} value={d.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Riprese fatte, condizioni reali, cose da ricordare" />}
        </Field>
        <p className="text-[13px] text-muted">* campo obbligatorio</p>
        <button type="submit" hidden />
      </form>
    </Sheet>
  )
}
