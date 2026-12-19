import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, BatteryMedium, Download, ArrowUpToLine, Drone as DroneIcon, NotebookPen, Plus, Timer, Upload } from 'lucide-react'
import { FlightSheet } from '../components/FlightSheet'
import { Banner, Button, Card, EmptyState, LargeTitle, Skeleton, cx, inputCls } from '../components/ui'
import { useApp } from '../hooks/useApp'
import { csvToFlights, flightsToCsv } from '../lib/csv'
import * as db from '../lib/db'
import { pickTextFile, saveFile } from '../lib/download'
import { formatDayShort, formatDuration, todayYmd, ymdToUtcDate } from '../lib/time'
import type { Drone, Flight } from '../lib/types'

export function LogbookScreen() {
  const { toast, dataVersion, drones, places, upsertPlace } = useApp()
  /** '' = tutti i droni */
  const [droneFilter, setDroneFilter] = useState('')
  const [flights, setFlights] = useState<Flight[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [editing, setEditing] = useState<Flight | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [importReport, setImportReport] = useState<{ ok: string; errors: string[] } | null>(null)

  const reload = useCallback(async () => {
    try {
      setFlights(await db.listFlights())
      setLoadError(null)
    } catch {
      setLoadError('Impossibile leggere il logbook salvato sul dispositivo.')
      setFlights([])
    }
  }, [])
  useEffect(() => void reload(), [reload, dataVersion])

  const openNew = () => {
    setEditing(null)
    setSheetOpen(true)
  }

  // Scorciatoia: "n" per un nuovo volo
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)
      if (e.key === 'n' && !typing && !sheetOpen && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault()
        openNew()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [sheetOpen])

  const save = async (f: Flight) => {
    try {
      await db.saveFlight(f)
      setSheetOpen(false)
      await reload()
      // Un volo in un luogo "da visitare" lo sposta tra i visitati, con la data del volo
      // e la data della visita del luogo segue quella del volo
      const p = places.find((x) => x.id === f.placeId)
      if (p?.list === 'wish') {
        await upsertPlace({ ...p, list: 'visited', visitedOn: f.date })
        toast(`Volo salvato. ${p.name} ora è tra i luoghi visitati`)
      } else if (p?.list === 'visited' && p.visitedOn !== f.date && !(flights ?? []).some((x) => x.id !== f.id && x.placeId === p.id)) {
        // Solo se è l'unico volo lì: con più voli la data della visita resta quella scelta in Luoghi
        await upsertPlace({ ...p, visitedOn: f.date })
        toast(`Volo salvato. Visita a ${p.name} aggiornata al ${f.date.split('-').reverse().join('/')}`)
      } else toast(editing ? 'Volo aggiornato' : 'Volo aggiunto al logbook')
    } catch {
      toast('Non sono riuscito a salvare il volo. Riprova.', { tone: 'error' })
    }
  }

  // Eliminazione con "Annulla" invece di una conferma
  const remove = async (f: Flight) => {
    await db.deleteFlight(f.id)
    setSheetOpen(false)
    await reload()
    toast('Volo eliminato', {
      tone: 'info',
      action: {
        label: 'Annulla',
        run: async () => {
          await db.saveFlight(f)
          await reload()
        },
      },
    })
  }

  const exportCsv = async () => {
    if (!flights?.length) return
    try {
      toast(await saveFile(`skyplan-logbook-${todayYmd()}.csv`, flightsToCsv(flights, drones), 'text/csv;charset=utf-8'))
    } catch {
      toast('Esportazione non riuscita. Riprova.', { tone: 'error' })
    }
  }

  const importCsv = async () => {
    try {
      const text = await pickTextFile('.csv,text/csv')
      if (text === null) return
      const res = csvToFlights(text, db.newId, drones, places)
      const { added, updated } = res.flights.length ? await db.saveFlights(res.flights) : { added: 0, updated: 0 }
      await reload()
      setImportReport({
        ok: `Importazione completata: ${added} voli nuovi, ${updated} aggiornati${res.errors.length ? `, ${res.errors.length} righe scartate` : ''}.`,
        errors: res.errors.slice(0, 8).map((e) => `Riga ${e.line}: ${e.message}`),
      })
    } catch (e) {
      setImportReport({ ok: '', errors: [(e as Error).message] })
    }
  }

  const shown = useMemo(
    () => (flights ?? []).filter((f) => !droneFilter || (droneFilter === 'none' ? !drones.some((d) => d.id === f.droneId) : f.droneId === droneFilter)),
    [flights, droneFilter, drones],
  )
  // Nuovo volo: proposto il drone dell'ultimo volo (o l'unico drone)
  const defaultDroneId = drones.length === 1 ? drones[0].id : drones.find((d) => d.id === flights?.[0]?.droneId)?.id ?? ''

  const stats = useMemo(() => {
    const list = shown
    return {
      count: list.length,
      minutes: list.reduce((s, f) => s + f.durationMin, 0),
      problems: list.filter((f) => f.problem).length,
    }
  }, [shown])

  const byMonth = useMemo(() => {
    const groups = new Map<string, Flight[]>()
    for (const f of shown) {
      const key = f.date.slice(0, 7)
      groups.set(key, [...(groups.get(key) ?? []), f])
    }
    return [...groups.entries()]
  }, [shown])

  return (
    <div className="flex flex-col gap-4">
      <LargeTitle
        action={
          <Button variant="primary" icon={Plus} onClick={openNew} title="Nuovo volo (N)">
            Aggiungi volo
          </Button>
        }
      >
        Logbook
      </LargeTitle>

      {loadError && <Banner tone="error">{loadError}</Banner>}

      {importReport && (
        <Banner
          tone={importReport.errors.length && !importReport.ok ? 'error' : importReport.errors.length ? 'warn' : 'success'}
          title={importReport.ok || 'Importazione non riuscita'}
          action={
            <Button size="sm" variant="ghost" onClick={() => setImportReport(null)}>
              Chiudi
            </Button>
          }
        >
          {importReport.errors.length > 0 && (
            <ul className="mt-1 list-disc pl-4">
              {importReport.errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
        </Banner>
      )}

      {flights === null ? (
        <div className="flex flex-col gap-2" aria-busy="true">
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
      ) : flights.length === 0 ? (
        <EmptyState
          icon={NotebookPen}
          title="Nessun volo registrato"
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="primary" icon={Plus} onClick={openNew}>
                Registra il primo volo
              </Button>
              <Button icon={Upload} onClick={importCsv}>
                Importa CSV
              </Button>
            </div>
          }
        >
          Dopo ogni volo annota durata, batteria, altezza e se c'è stato un problema. I dati restano sul tuo dispositivo.
        </EmptyState>
      ) : (
        <>
          {drones.length > 0 && (
            <div>
              <label htmlFor="drone-filter" className="sr-only">
                Mostra i voli di
              </label>
              <select id="drone-filter" value={droneFilter} onChange={(e) => setDroneFilter(e.target.value)} className={cx(inputCls, 'sm:max-w-xs')}>
                <option value="">Tutti i droni</option>
                {drones.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
                <option value="none">Senza drone indicato</option>
              </select>
            </div>
          )}
          <div className="grid grid-cols-3 gap-2">
            <Stat label="Voli" value={String(stats.count)} />
            <Stat label="Tempo totale" value={formatDuration(stats.minutes)} />
            <Stat label="Con problemi" value={String(stats.problems)} warn={stats.problems > 0} />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" icon={Download} onClick={exportCsv}>
              Esporta CSV
            </Button>
            <Button size="sm" icon={Upload} onClick={importCsv}>
              Importa CSV
            </Button>
          </div>
          {byMonth.map(([month, list]) => (
            <section key={month} aria-label={monthLabel(month)}>
              <h2 className="mb-2 px-1 text-[13px] font-semibold text-muted capitalize">{monthLabel(month)}</h2>
              <ul className="flex flex-col gap-2">
                {list.map((f) => (
                  <li key={f.id}>
                    <FlightRow
                      f={f}
                      drone={drones.find((d) => d.id === f.droneId)}
                      onOpen={() => {
                        setEditing(f)
                        setSheetOpen(true)
                      }}
                    />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}

      <FlightSheet open={sheetOpen} flight={editing} defaultDroneId={defaultDroneId} onClose={() => setSheetOpen(false)} onSave={save} onDelete={remove} />
    </div>
  )
}

const monthLabel = (ym: string) => ymdToUtcDate(`${ym}-01`).toLocaleDateString('it-IT', { month: 'long', year: 'numeric', timeZone: 'UTC' })

function Stat({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <Card className="p-3">
      <p className="text-[12px] text-muted">{label}</p>
      <p className={warn ? 'text-lg font-semibold text-warn tabular' : 'text-lg font-semibold tabular'}>{value}</p>
    </Card>
  )
}

function FlightRow({ f, drone, onOpen }: { f: Flight; drone?: Drone; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="w-full rounded-2xl border border-line bg-surface p-3.5 text-left shadow-card transition duration-150 hover:border-muted/60 active:scale-[0.99]"
    >
      <span className="flex items-start justify-between gap-3">
        <span className="min-w-0">
          <span className="block font-semibold first-letter:uppercase">
            {formatDayShort(f.date)}
            {f.startTime && <span className="font-normal text-muted"> · {f.startTime}</span>}
          </span>
          <span className="block truncate text-sm text-muted">{f.place || 'Luogo non indicato'}</span>
        </span>
        {f.problem && (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-warn-bg px-2.5 py-1 text-xs font-semibold text-warn">
            <AlertTriangle className="size-3.5" aria-hidden /> Problema
          </span>
        )}
      </span>
      <span className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm tabular">
        <span className="inline-flex items-center gap-1.5">
          <Timer className="size-4 text-muted" aria-hidden /> {formatDuration(f.durationMin)}
        </span>
        {f.batteryPct !== null && (
          <span className="inline-flex items-center gap-1.5">
            <BatteryMedium className="size-4 text-muted" aria-hidden /> {f.batteryPct}%{f.batteryId && ` (${f.batteryId})`}
          </span>
        )}
        {drone && (
          <span className="inline-flex items-center gap-1.5">
            <DroneIcon className="size-4 text-muted" aria-hidden /> {drone.name}
          </span>
        )}
        {f.maxHeightM !== null && (
          <span className="inline-flex items-center gap-1.5">
            <ArrowUpToLine className="size-4 text-muted" aria-hidden /> {f.maxHeightM} m
          </span>
        )}
      </span>
      {(f.problemNote || f.notes) && <span className="mt-1.5 line-clamp-2 block text-[13px] text-muted">{f.problemNote || f.notes}</span>}
    </button>
  )
}
