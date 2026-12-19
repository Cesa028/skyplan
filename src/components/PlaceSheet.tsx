import { useEffect, useRef, useState } from 'react'
import { Crosshair, MapPin, Search, Star } from 'lucide-react'
import { currentPosition, searchPlaces } from '../lib/api/geocoding'
import { placeId } from '../lib/db'
import type { Place } from '../lib/types'
import { useApp } from '../hooks/useApp'
import { Banner, Button, Sheet, cx, inputCls } from './ui'

export function PlaceSheet({
  open,
  onClose,
  title = 'Scegli il luogo',
  intro,
  onPick,
}: {
  open: boolean
  onClose: () => void
  title?: string
  intro?: string
  /** Al posto di "apri il meteo di questo luogo" (es. aggiungerlo a una lista) */
  onPick?: (p: Place) => void | Promise<void>
}) {
  const { places, selectPlace, currentPlace } = useApp()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Place[]>([])
  const [searching, setSearching] = useState(false)
  const [locating, setLocating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    setQuery('')
    setResults([])
    setError(null)
    setTimeout(() => inputRef.current?.focus(), 50)
  }, [open])

  // Ricerca con attesa di 350 ms dopo l'ultima lettera, annullando quella precedente
  useEffect(() => {
    const q = query.trim()
    if (q.length < 2) {
      setResults([])
      setSearching(false)
      return
    }
    const ctrl = new AbortController()
    const timer = setTimeout(() => {
      setSearching(true)
      setError(null)
      searchPlaces(q, ctrl.signal, { lat: currentPlace.lat, lon: currentPlace.lon })
        .then((r) => {
          setResults(r)
          if (r.length === 0) setError(`Nessun luogo trovato per "${q}". Prova ad aggiungere il comune o la provincia, es. "Montebello (RN)".`)
        })
        .catch((e: Error) => !ctrl.signal.aborted && setError(e.message))
        .finally(() => !ctrl.signal.aborted && setSearching(false))
    }, 350)
    return () => {
      clearTimeout(timer)
      ctrl.abort()
    }
  }, [query]) // eslint-disable-line react-hooks/exhaustive-deps -- il luogo attivo serve solo a ordinare i risultati

  const choose = async (p: Place) => {
    if (onPick) await onPick(places.find((x) => x.id === p.id) ?? p)
    else await selectPlace(p)
    onClose()
  }

  const useMyPosition = async () => {
    setLocating(true)
    setError(null)
    try {
      const { lat, lon } = await currentPosition()
      await choose({
        id: placeId(lat, lon),
        name: 'La mia posizione',
        region: `${lat.toFixed(4)}, ${lon.toFixed(4)}`,
        lat,
        lon,
        favorite: false,
        note: '',
      })
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLocating(false)
    }
  }

  const favorites = places.filter((p) => p.favorite).sort((a, b) => a.name.localeCompare(b.name, 'it'))

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="flex flex-col gap-4">
        {intro && <p className="-mt-1 text-[15px] text-muted">{intro}</p>}
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted" aria-hidden />
          <label htmlFor="place-search" className="sr-only">
            Cerca un luogo
          </label>
          <input
            ref={inputRef}
            id="place-search"
            type="search"
            autoComplete="off"
            enterKeyHint="search"
            placeholder="Città, frazione o locale, es. Montebello (RN)"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className={cx(inputCls, 'pl-10')}
          />
        </div>

        <Button icon={Crosshair} onClick={useMyPosition} loading={locating}>
          Usa la mia posizione
        </Button>

        {error && <Banner tone="warn" role="alert">{error}</Banner>}

        {(searching || results.length > 0) && (
          <div>
            <h3 className="mb-2 text-sm font-semibold text-muted">Risultati</h3>
            {searching && results.length === 0 ? (
              <p className="text-sm text-muted" aria-live="polite">
                Ricerca in corso…
              </p>
            ) : (
              <>
                <PlaceList places={results} currentId={currentPlace.id} onPick={choose} />
                <p className="mt-1 px-3 text-[11px] text-muted">Dati © contributori di OpenStreetMap</p>
              </>
            )}
          </div>
        )}

        <div>
          <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-muted">
            <Star className="size-4" aria-hidden /> Preferiti
          </h3>
          {favorites.length ? (
            <PlaceList places={favorites} currentId={currentPlace.id} onPick={choose} />
          ) : (
            <p className="text-sm text-muted">Nessun preferito. Tocca la stella accanto al nome del luogo per salvarlo.</p>
          )}
        </div>
      </div>
    </Sheet>
  )
}

function PlaceList({ places, currentId, onPick }: { places: Place[]; currentId: string; onPick: (p: Place) => void }) {
  return (
    <ul className="flex flex-col gap-1">
      {places.map((p) => (
        <li key={p.id}>
          <button
            type="button"
            onClick={() => onPick(p)}
            aria-current={p.id === currentId || undefined}
            className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition duration-150 hover:bg-surface-2 aria-[current]:bg-info-bg"
          >
            <MapPin className="size-5 shrink-0 text-primary" aria-hidden />
            <span className="min-w-0">
              <span className="block truncate font-medium">{p.name}</span>
              {p.region && <span className="block truncate text-[13px] text-muted">{p.region}</span>}
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}
