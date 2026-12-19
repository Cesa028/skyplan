import { useEffect, useId, useState } from 'react'
import { Copy, ExternalLink, ShieldAlert, StickyNote } from 'lucide-react'
import { useApp } from '../hooks/useApp'
import { openDflightWindow } from '../lib/dflightAccount'
import { cx, inputCls } from './ui'

/** Mappa ufficiale (web app D-Flight). Non accetta la posizione nell'indirizzo, quindi offriamo "Copia coordinate". */
export const DFLIGHT_URL = 'https://www.d-flight.it/web-app/'

/**
 * Avviso fisso sullo spazio aereo: l'app valuta solo il meteo e non dice mai "puoi volare qui".
 * Non legge né copia alcun dato di D-Flight: apre soltanto il sito ufficiale in una nuova scheda.
 */
export function AirspaceNotice() {
  const { currentPlace, toast } = useApp()
  const coords = `${currentPlace.lat.toFixed(5)}, ${currentPlace.lon.toFixed(5)}`
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(coords)
      toast(`Coordinate copiate: ${coords}. Incollale nella ricerca di D-Flight.`, { tone: 'info' })
    } catch {
      toast(`Coordinate: ${coords}`, { tone: 'info' })
    }
  }
  return (
    <aside
      aria-label="Avviso spazio aereo"
      className="rounded-3xl border border-warn/40 bg-warn-bg p-4 backdrop-blur-xl"
    >
      <div className="flex gap-3.5">
        <ShieldAlert className="mt-0.5 size-6 shrink-0 text-warn" aria-hidden />
        <div className="min-w-0 sm:flex sm:flex-1 sm:items-center sm:justify-between sm:gap-5">
         <div>
          <p className="font-semibold">Il meteo non basta: controlla lo spazio aereo</p>
          <p className="mt-1 text-sm text-muted">
            Skyplan valuta <strong className="text-fg">solo le condizioni meteo</strong>, non dice se in questo luogo si può volare. Prima di
            ogni volo controlla le zone geografiche UAS sulla mappa ufficiale <strong className="text-fg">D-Flight</strong> e rispetta le
            regole <strong className="text-fg">ENAC</strong>.
          </p>
         </div>
          <div className="mt-3 flex shrink-0 flex-wrap gap-2 sm:mt-0 sm:flex-col">
            <a
              href={DFLIGHT_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={async (e) => {
                // App: finestra di Skyplan con il login D-Flight automatico. Browser: link normale.
                e.preventDefault()
                e.stopPropagation()
                try {
                  if (!(await openDflightWindow())) window.open(DFLIGHT_URL, '_blank', 'noopener,noreferrer')
                } catch {
                  toast('Non riesco ad aprire la finestra D-Flight.', { tone: 'error' })
                }
              }}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-warn px-5 text-[15px] font-semibold text-on-warn transition duration-200 hover:brightness-110 active:scale-[0.96]"
            >
              Apri la mappa D-Flight
              <ExternalLink className="size-4" aria-hidden />
              <span className="sr-only">(si apre in una nuova scheda)</span>
            </a>
            <button
              type="button"
              onClick={() => void copy()}
              title={`Copia le coordinate di ${currentPlace.name}`}
              className="inline-flex min-h-9 items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold text-fg transition duration-200 hover:bg-surface-2 active:scale-[0.96]"
            >
              <Copy className="size-4" aria-hidden />
              Copia coordinate
            </button>
          </div>
        </div>
      </div>
    </aside>
  )
}

/** Nota dell'utente sul luogo (es. "zona vicina all'aeroporto: serve autorizzazione"), salvata sul dispositivo. */
export function PlaceNote() {
  const { currentPlace, upsertPlace, toast } = useApp()
  const [text, setText] = useState(currentPlace.note)
  const id = useId()
  useEffect(() => setText(currentPlace.note), [currentPlace.id, currentPlace.note])

  const save = async () => {
    if (text === currentPlace.note) return
    try {
      await upsertPlace({ ...currentPlace, note: text.trim() })
      toast('Nota del luogo salvata')
    } catch {
      toast('Non sono riuscito a salvare la nota. Riprova.', { tone: 'error' })
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="flex items-center gap-1.5 text-sm font-medium">
        <StickyNote className="size-4 text-primary" aria-hidden />
        La tua nota sullo spazio aereo di questo luogo
      </label>
      <textarea
        id={id}
        rows={2}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={save}
        placeholder="Es. zona vicina all'aeroporto: serve autorizzazione"
        className={cx(inputCls, 'min-h-16 resize-y py-2.5')}
      />
      <p className="text-[13px] text-muted">Si salva da sola quando esci dal campo. Resta solo su questo dispositivo.</p>
    </div>
  )
}
