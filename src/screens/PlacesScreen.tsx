import { useEffect, useState } from 'react'
import { Check, CheckCircle2, CloudSun, Drone as DroneIcon, Flag, MapPin, Pencil, Plus, Search, Trash2, Undo2 } from 'lucide-react'
import { PlaceSheet } from '../components/PlaceSheet'
import { Button, Card, EmptyState, Field, IconButton, LargeTitle, Segmented, Sheet, cx, inputCls } from '../components/ui'
import { useApp } from '../hooks/useApp'
import * as db from '../lib/db'
import { dronesAtPlace, flightsAtPlace, totals } from '../lib/links'
import { formatDayShort, formatDuration, isValidYmd, todayYmd } from '../lib/time'
import type { Flight, Place, PlaceListKind } from '../lib/types'

const TEXT: Record<PlaceListKind, { empty: string; hint: string; add: string }> = {
  wish: {
    empty: 'Nessun luogo da visitare',
    hint: 'Aggiungi i posti dove vorresti volare: li ritrovi qui, con il meteo a un tocco.',
    add: 'Aggiungi un luogo da visitare',
  },
  visited: {
    empty: 'Nessun luogo visitato',
    hint: 'Quando hai volato in un posto della lista "Da visitare", segnalo come visitato. Puoi anche aggiungerlo direttamente qui.',
    add: 'Aggiungi un luogo visitato',
  },
}

/** Liste personali di luoghi: da visitare e già visitati. Si sincronizzano con Google Drive insieme ai luoghi. */
export function PlacesScreen({ navigate }: { navigate: (to: string) => void }) {
  const { places, upsertPlace, removePlace, selectPlace, currentPlace, toast, dataVersion } = useApp()
  const [flights, setFlights] = useState<Flight[]>([])
  useEffect(() => {
    void db.listFlights().then(setFlights).catch(() => setFlights([]))
  }, [dataVersion])
  const [tab, setTab] = useState<PlaceListKind>('wish')
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Place | null>(null)
  const [filter, setFilter] = useState('')

  const byName = (a: Place, b: Place) => a.name.localeCompare(b.name, 'it')
  const wish = places.filter((p) => p.list === 'wish').sort(byName)
  const visited = places
    .filter((p) => p.list === 'visited')
    .sort((a, b) => (b.visitedOn ?? '').localeCompare(a.visitedOn ?? '') || byName(a, b))
  const q = filter.trim().toLowerCase()
  const shown = (tab === 'wish' ? wish : visited).filter(
    (p) => !q || [p.name, p.region, p.diary, p.note].some((t) => t?.toLowerCase().includes(q)),
  )
  const total = tab === 'wish' ? wish.length : visited.length

  const setList = async (p: Place, list: PlaceListKind | undefined) => {
    const next: Place = { ...p, list, visitedOn: list === 'visited' ? (p.visitedOn ?? todayYmd()) : undefined }
    // Un luogo che non è più in nessuna lista, né preferito né attivo, si può cancellare del tutto
    if (!list && !p.favorite && p.id !== currentPlace.id) await removePlace(p.id)
    else await upsertPlace(next)
  }

  const add = async (p: Place) => {
    if (p.list === tab) {
      toast(`${p.name} è già nella lista`, { tone: 'info' })
      return
    }
    await setList(p, tab)
    toast(tab === 'wish' ? `${p.name} aggiunto ai luoghi da visitare` : `${p.name} aggiunto ai luoghi visitati`)
  }

  const markVisited = async (p: Place) => {
    await upsertPlace({ ...p, list: 'visited', visitedOn: todayYmd() })
    toast(`${p.name} segnato come visitato`, { action: { label: 'Annulla', run: () => void upsertPlace(p) } })
  }

  const backToWish = async (p: Place) => {
    await upsertPlace({ ...p, list: 'wish', visitedOn: undefined })
    toast(`${p.name} rimesso tra i luoghi da visitare`, { action: { label: 'Annulla', run: () => void upsertPlace(p) } })
  }

  const remove = async (p: Place) => {
    await setList(p, undefined)
    toast(`${p.name} tolto dalla lista`, { tone: 'info', action: { label: 'Annulla', run: () => void upsertPlace(p) } })
  }

  const openWeather = async (p: Place) => {
    await selectPlace(p)
    navigate('pianifica')
  }

  return (
    <div className="flex flex-col gap-4">
      <LargeTitle
        subtitle="I posti dove vuoi volare e quelli dove sei già stato"
        action={<Button variant="primary" icon={Plus} onClick={() => setAdding(true)}>Aggiungi</Button>}
      >
        Luoghi
      </LargeTitle>

      <div>
        <Segmented
          label="Lista"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'wish', label: `Da visitare (${wish.length})` },
            { value: 'visited', label: `Visitati (${visited.length})` },
          ]}
        />
      </div>

      {total > 4 && (
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted" aria-hidden />
          <label htmlFor="places-filter" className="sr-only">
            Cerca nella lista
          </label>
          <input
            id="places-filter"
            type="search"
            placeholder="Cerca nella lista (nome, zona, appunti)"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className={cx(inputCls, 'pl-10')}
          />
        </div>
      )}

      {total > 0 && shown.length === 0 ? (
        <p className="px-1 text-sm text-muted">Nessun luogo corrisponde a "{filter}".</p>
      ) : shown.length === 0 ? (
        <EmptyState
          icon={tab === 'wish' ? Flag : CheckCircle2}
          title={TEXT[tab].empty}
          action={<Button icon={Plus} onClick={() => setAdding(true)}>{TEXT[tab].add}</Button>}
        >
          {TEXT[tab].hint}
        </EmptyState>
      ) : (
        <Card className="!p-2">
          <ul className="flex flex-col">
            {shown.map((p) => (
              <li key={p.id} className="flex items-center gap-2 border-b border-line px-2 py-2 last:border-b-0">
                <button
                  type="button"
                  onClick={() => setEditing(p)}
                  className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-xl px-1 text-left transition duration-150 hover:bg-surface-2"
                  aria-label={`Dettagli di ${p.name}`}
                >
                  {tab === 'wish' ? <MapPin className="size-5 shrink-0 text-primary" aria-hidden /> : <CheckCircle2 className="size-5 shrink-0 text-ok" aria-hidden />}
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{p.name}</span>
                    {p.diary && <span className="block truncate text-[13px] text-fg/80">{p.diary}</span>}
                    <span className="block truncate text-[13px] text-muted">
                      {[tab === 'visited' && p.visitedOn ? `Visitato il ${p.visitedOn.split('-').reverse().join('/')}` : null, p.region].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                </button>
                <IconButton icon={CloudSun} label={`Meteo di ${p.name}`} onClick={() => void openWeather(p)} />
                <IconButton icon={Pencil} label={`Modifica ${p.name}`} onClick={() => setEditing(p)} className="max-sm:hidden" />
                {tab === 'wish' ? (
                  <IconButton icon={CheckCircle2} label={`Segna ${p.name} come visitato`} onClick={() => void markVisited(p)} className="!text-ok" />
                ) : (
                  <IconButton icon={Undo2} label={`Rimetti ${p.name} tra i luoghi da visitare`} onClick={() => void backToWish(p)} />
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <PlaceEditSheet
        place={editing}
        flights={flights}
        onClose={() => setEditing(null)}
        onWeather={(p) => {
          setEditing(null)
          void openWeather(p)
        }}
        onRemove={(p) => {
          setEditing(null)
          void remove(p)
        }}
      />

      <PlaceSheet
        open={adding}
        onClose={() => setAdding(false)}
        title={TEXT[tab].add}
        intro="Cerca il luogo per nome o usa la tua posizione."
        onPick={add}
      />
    </div>
  )
}

/** Scheda di un luogo delle liste: nome, lista, data della visita, appunti e nota sullo spazio aereo. */
function PlaceEditSheet({
  place,
  flights,
  onClose,
  onWeather,
  onRemove,
}: {
  place: Place | null
  flights: Flight[]
  onClose: () => void
  onWeather: (p: Place) => void
  onRemove: (p: Place) => void
}) {
  const { upsertPlace, toast, drones } = useApp()
  const [droneIds, setDroneIds] = useState<string[]>([])
  const [name, setName] = useState('')
  const [list, setList] = useState<PlaceListKind>('wish')
  const [visitedOn, setVisitedOn] = useState('')
  const [diary, setDiary] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!place) return
    setName(place.name)
    setList(place.list ?? 'wish')
    setVisitedOn(place.visitedOn ?? '')
    setDiary(place.diary ?? '')
    setDroneIds(place.droneIds ?? [])
    setNote(place.note)
    setError(null)
  }, [place])

  if (!place) return null

  const save = async () => {
    const n = name.trim()
    if (!n) return setError('Scrivi un nome per il luogo.')
    if (list === 'visited' && visitedOn && (!isValidYmd(visitedOn) || visitedOn > todayYmd()))
      return setError('La data della visita non può essere nel futuro.')
    try {
      await upsertPlace({
        ...place,
        name: n.slice(0, 200),
        list,
        visitedOn: list === 'visited' ? visitedOn || todayYmd() : undefined,
        diary: diary.trim().slice(0, 2000) || undefined,
        droneIds: droneIds.length ? droneIds : undefined,
        note: note.trim().slice(0, 2000),
      })
      toast('Luogo salvato')
      onClose()
    } catch {
      setError('Non sono riuscito a salvare. Riprova.')
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={place.name}
      footer={
        <>
          <Button icon={Trash2} onClick={() => onRemove(place)}>
            Togli dalla lista
          </Button>
          <Button variant="primary" onClick={() => void save()}>
            Salva
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {place.region && <p className="-mt-1 text-sm text-muted">{place.region}</p>}
        <Field label="Nome">
          {(p) => <input {...p} type="text" autoComplete="off" maxLength={200} value={name} onChange={(e) => setName(e.target.value)} />}
        </Field>
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Lista</span>
          <div>
            <Segmented
              label="Lista"
              value={list}
              onChange={(v) => {
                setList(v)
                if (v === 'visited' && !visitedOn) setVisitedOn(todayYmd())
              }}
              options={[
                { value: 'wish', label: 'Da visitare' },
                { value: 'visited', label: 'Visitato' },
              ]}
            />
          </div>
        </div>
        {list === 'visited' && (
          <Field label="Data della visita">
            {(p) => <input {...p} type="date" max={todayYmd()} value={visitedOn} onChange={(e) => setVisitedOn(e.target.value)} />}
          </Field>
        )}
        {drones.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Droni portati qui</span>
            <div className="flex flex-wrap gap-2">
              {drones.map((x) => {
                const at = dronesAtPlace({ ...place, droneIds }, flights, [x])[0]
                const on = droneIds.includes(x.id)
                return (
                  <button
                    key={x.id}
                    type="button"
                    aria-pressed={on || Boolean(at?.fromFlights)}
                    disabled={!on && at?.fromFlights}
                    title={at?.fromFlights && !on ? 'Collegato da un volo del logbook' : undefined}
                    onClick={() => setDroneIds((l) => (on ? l.filter((i) => i !== x.id) : [...l, x.id]))}
                    className={cx(
                      'inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3 text-sm transition duration-150',
                      on || at?.fromFlights ? 'border-primary/40 bg-info-bg text-fg' : 'border-line text-muted hover:bg-surface-2',
                    )}
                  >
                    {on || at?.fromFlights ? <Check className="size-4 text-primary" aria-hidden /> : <DroneIcon className="size-4" aria-hidden />}
                    {x.name}
                    {at?.fromFlights && <span className="text-[12px] text-muted">· dai voli</span>}
                  </button>
                )
              })}
            </div>
          </div>
        )}
        <PlaceFlights place={place} flights={flights} />
        <Field label="Appunti" help="Com'è andata, da dove decollare, parcheggio, cosa vedere...">
          {(p) => <textarea {...p} rows={4} maxLength={2000} className={cx(p.className, 'py-3')} value={diary} onChange={(e) => setDiary(e.target.value)} />}
        </Field>
        <Field label="Nota sullo spazio aereo" help="La vedi anche in Pianifica, sotto l'avviso D-Flight">
          {(p) => <input {...p} type="text" autoComplete="off" maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />}
        </Field>
        {error && (
          <p role="alert" className="text-sm text-bad">
            {error}
          </p>
        )}
        <Button icon={CloudSun} onClick={() => onWeather(place)}>
          Vedi il meteo
        </Button>
      </div>
    </Sheet>
  )
}

/** Voli del logbook fatti in questo luogo. */
function PlaceFlights({ place, flights }: { place: Place; flights: Flight[] }) {
  const { drones } = useApp()
  const here = flightsAtPlace(place, flights)
  if (!here.length) return null
  const t = totals(here)
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-medium">
        Voli qui <span className="font-normal text-muted">· {t.count} · {formatDuration(t.minutes)}</span>
      </span>
      <ul className="flex flex-col divide-y divide-line-soft rounded-xl bg-surface-2 px-3 text-sm">
        {here.slice(0, 5).map((f) => (
          <li key={f.id} className="flex justify-between gap-3 py-2">
            <span className="truncate first-letter:uppercase">
              {formatDayShort(f.date)}
              {drones.find((d) => d.id === f.droneId) && <span className="text-muted"> · {drones.find((d) => d.id === f.droneId)!.name}</span>}
            </span>
            <span className="shrink-0 text-muted tabular">{formatDuration(f.durationMin)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
