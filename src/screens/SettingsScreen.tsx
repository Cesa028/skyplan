import { useEffect, useState } from 'react'
import { Database, Download, Gauge, Info, MapPin, Palette, RotateCcw, Star, Trash2, Upload } from 'lucide-react'
import { AccountCard, SecurityCard } from '../components/AccountCards'
import { DflightCard } from '../components/DflightCard'
import { Banner, Button, Card, Field, IconButton, LargeTitle, SectionTitle, Segmented, Sheet, Toggle } from '../components/ui'
import { useApp } from '../hooks/useApp'
import * as db from '../lib/db'
import { pickTextFile, saveFile } from '../lib/download'
import { DEFAULT_THRESHOLDS } from '../lib/evaluate'
import { todayYmd } from '../lib/time'
import type { SpeedUnit, ThemeChoice, Thresholds } from '../lib/types'
import { kmhToUnit, unitLabel, unitToKmh } from '../lib/units'

export { APP_VERSION } from '../lib/version'
import { APP_VERSION } from '../lib/version'
import { UpdateCard } from '../components/UpdateCard'

export function SettingsScreen() {
  return (
    <div className="flex flex-col gap-4">
      <LargeTitle>Impostazioni</LargeTitle>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          <ThresholdsCard />
          <DisplayCard />
        </div>
        <div className="flex flex-col gap-4">
          <AccountCard />
          <SecurityCard />
          <DflightCard />
          <PlacesCard />
          <DataCard />
          <UpdateCard />
          <AboutCard />
        </div>
      </div>
    </div>
  )
}

// ---------- Soglie ----------

type NumKey = Exclude<keyof Thresholds, 'daylightOnly'>

interface Def {
  key: NumKey
  label: string
  speed?: boolean
  suffix?: string
  help?: string
  min: number
  max: number
}

const DEFS: Def[] = [
  { key: 'maxWind', label: 'Vento massimo', speed: true, help: 'Vale a 10, 80 e 120 m di quota', min: 1, max: 150 },
  { key: 'maxGust', label: 'Raffiche massime', speed: true, help: 'Raffiche a 10 m', min: 1, max: 200 },
  { key: 'maxPrecipProbability', label: 'Pioggia, probabilità massima', suffix: '%', min: 0, max: 100 },
  { key: 'minVisibility', label: 'Visibilità minima', suffix: 'm', min: 0, max: 50000 },
  { key: 'minTemp', label: 'Temperatura minima', suffix: '°C', min: -40, max: 50 },
  { key: 'maxTemp', label: 'Temperatura massima', suffix: '°C', min: -40, max: 60 },
  { key: 'maxKp', label: 'Indice Kp massimo', help: 'Oltre questo valore l\'ora diventa rossa (sempre rossa da 7)', min: 0, max: 9 },
]

function toDisplay(def: Def, kmhOrRaw: number, unit: SpeedUnit): string {
  if (!def.speed) return String(kmhOrRaw)
  const v = kmhToUnit(kmhOrRaw, unit)
  return String(unit === 'kmh' ? Math.round(v) : Math.round(v * 10) / 10)
}

function ThresholdsCard() {
  const { settings, updateSettings, toast } = useApp()
  const t = settings.thresholds
  const unit = settings.unit
  const [values, setValues] = useState<Record<NumKey, string>>(() => Object.fromEntries(DEFS.map((d) => [d.key, toDisplay(d, t[d.key], unit)])) as Record<NumKey, string>)
  const [errors, setErrors] = useState<Partial<Record<NumKey, string>>>({})

  useEffect(() => {
    setValues(Object.fromEntries(DEFS.map((d) => [d.key, toDisplay(d, t[d.key], unit)])) as Record<NumKey, string>)
    setErrors({})
  }, [t, unit])

  const commit = async (def: Def) => {
    const raw = values[def.key].trim().replace(',', '.')
    const n = Number(raw)
    let err: string | undefined
    if (raw === '' || !Number.isFinite(n)) err = 'Inserisci un numero.'
    else if (n < def.min || n > def.max) err = `Valore fuori intervallo (${def.min}–${def.max}).`
    const next = { ...t, [def.key]: def.speed ? unitToKmh(n, unit) : n }
    if (!err && next.minTemp >= next.maxTemp) err = 'La temperatura minima deve essere più bassa della massima.'
    setErrors((e) => ({ ...e, [def.key]: err }))
    if (err) return
    if (next[def.key] === t[def.key]) return
    await updateSettings({ thresholds: next })
    toast('Soglia salvata')
  }

  return (
    <Card aria-labelledby="thr-title">
      <SectionTitle icon={Gauge}>
        <span id="thr-title">Soglie di volo</span>
      </SectionTitle>
      <Banner tone="warn">
        I valori iniziali sono <strong>prudenti ma generici</strong>. Confrontali con i limiti ufficiali del manuale del tuo drone e con la tua
        esperienza.
      </Banner>
      <div className="mt-4 grid grid-cols-1 gap-4 min-[420px]:grid-cols-2">
        {DEFS.map((def) => (
          <Field key={def.key} label={def.label} suffix={def.speed ? unitLabel(unit) : def.suffix} help={def.help} error={errors[def.key]}>
            {(p) => (
              <input
                {...p}
                type="text"
                inputMode="decimal"
                value={values[def.key]}
                onChange={(e) => setValues((v) => ({ ...v, [def.key]: e.target.value }))}
                onBlur={() => commit(def)}
                onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
              />
            )}
          </Field>
        ))}
      </div>
      <div className="mt-4 border-t border-line pt-3">
        <Toggle
          checked={t.daylightOnly}
          onChange={(v) => updateSettings({ thresholds: { ...t, daylightOnly: v } })}
          label="Volo solo di giorno"
          description="Le ore tra tramonto e alba diventano rosse"
        />
      </div>
      <p className="mt-3 text-[13px] text-muted">Giallo = a meno del 20% dal limite. Rosso = oltre il limite.</p>
      <Button
        className="mt-3"
        icon={RotateCcw}
        size="sm"
        variant="ghost"
        onClick={async () => {
          const previous = t
          await updateSettings({ thresholds: DEFAULT_THRESHOLDS })
          toast('Soglie riportate ai valori prudenti', { tone: 'info', action: { label: 'Annulla', run: () => void updateSettings({ thresholds: previous }) } })
        }}
      >
        Ripristina i valori prudenti
      </Button>
    </Card>
  )
}

// ---------- Unità e tema ----------

function DisplayCard() {
  const { settings, updateSettings } = useApp()
  return (
    <Card aria-labelledby="disp-title">
      <SectionTitle icon={Palette}>
        <span id="disp-title">Aspetto e unità</span>
      </SectionTitle>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-[15px] font-medium">Velocità del vento</span>
          <Segmented<SpeedUnit>
            label="Unità di misura del vento"
            value={settings.unit}
            onChange={(unit) => updateSettings({ unit })}
            options={[
              { value: 'kmh', label: 'km/h' },
              { value: 'ms', label: 'm/s' },
            ]}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-[15px] font-medium">Tema</span>
          <Segmented<ThemeChoice>
            label="Tema"
            value={settings.theme}
            onChange={(theme) => updateSettings({ theme })}
            options={[
              { value: 'dark', label: 'Scuro' },
              { value: 'light', label: 'Chiaro' },
              { value: 'system', label: 'Sistema' },
            ]}
          />
        </div>
      </div>
    </Card>
  )
}

// ---------- Luoghi preferiti ----------

function PlacesCard() {
  const { places, upsertPlace, removePlace, selectPlace, currentPlace, toast } = useApp()
  const favorites = places.filter((p) => p.favorite).sort((a, b) => a.name.localeCompare(b.name, 'it'))
  return (
    <Card aria-labelledby="pl-title">
      <SectionTitle icon={Star}>
        <span id="pl-title">Luoghi preferiti</span>
      </SectionTitle>
      {favorites.length === 0 ? (
        <p className="text-sm text-muted">Nessun preferito. In Pianifica tocca la stella accanto al nome del luogo.</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {favorites.map((p) => (
            <li key={p.id} className="flex items-center gap-2 rounded-xl px-1 py-1 hover:bg-surface-2">
              <button type="button" onClick={() => selectPlace(p).then(() => toast(`Luogo attivo: ${p.name}`))} className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 px-2 text-left">
                <MapPin className="size-4 shrink-0 text-primary" aria-hidden />
                <span className="min-w-0">
                  <span className="block truncate font-medium">
                    {p.name}
                    {p.id === currentPlace.id && <span className="ml-2 text-xs font-normal text-muted">(attivo)</span>}
                  </span>
                  {p.note && <span className="block truncate text-[13px] text-muted">{p.note}</span>}
                </span>
              </button>
              <IconButton
                icon={Trash2}
                label={`Togli ${p.name} dai preferiti`}
                onClick={async () => {
                  if (p.id === currentPlace.id || p.list) await upsertPlace({ ...p, favorite: false })
                  else await removePlace(p.id)
                  toast(`${p.name} tolto dai preferiti`, { tone: 'info', action: { label: 'Annulla', run: () => void upsertPlace(p) } })
                }}
              />
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

// ---------- Dati ----------

function DataCard() {
  const { toast, reloadAll, signOut } = useApp()
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)

  const exportJson = async () => {
    try {
      const data = await db.exportAll()
      toast(await saveFile(`skyplan-backup-${todayYmd()}.json`, JSON.stringify(data, null, 2), 'application/json'))
    } catch {
      toast('Esportazione non riuscita. Riprova.', { tone: 'error' })
    }
  }

  const importJson = async () => {
    try {
      const text = await pickTextFile('.json,application/json')
      if (text === null) return
      let parsed: db.Backup
      try {
        parsed = JSON.parse(text)
      } catch {
        throw new Error('Il file non è un JSON valido.')
      }
      await db.importAll(parsed)
      await reloadAll()
      toast('Backup importato')
    } catch (e) {
      toast((e as Error).message, { tone: 'error' })
    }
  }

  const wipe = async () => {
    setBusy(true)
    try {
      await signOut(false).catch(() => undefined)
      await db.deleteAll()
      await reloadAll()
      setConfirm(false)
      toast('Tutti i dati sono stati cancellati', { tone: 'info' })
    } catch {
      toast('Cancellazione non riuscita. Riprova.', { tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card aria-labelledby="data-title">
      <SectionTitle icon={Database}>
        <span id="data-title">I tuoi dati</span>
      </SectionTitle>
      <p className="mb-3 text-sm text-muted">
        Tutto (impostazioni, luoghi, logbook, promemoria) è salvato solo su questo dispositivo. Esporta un backup per conservarlo o spostarlo.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button icon={Download} onClick={exportJson}>
          Esporta backup
        </Button>
        <Button icon={Upload} onClick={importJson}>
          Importa backup
        </Button>
      </div>
      <div className="mt-4 border-t border-line pt-4">
        <Button variant="danger" icon={Trash2} onClick={() => setConfirm(true)}>
          Cancella tutti i dati
        </Button>
      </div>
      <Sheet
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Cancellare tutti i dati?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(false)} autoFocus>
              Annulla
            </Button>
            <Button variant="danger" icon={Trash2} onClick={wipe} loading={busy}>
              Sì, cancella tutto
            </Button>
          </>
        }
      >
        <p className="text-[15px]">
          Verranno eliminati <strong>logbook, promemoria, luoghi, note e impostazioni</strong> da questo dispositivo e verrai disconnesso da
          Google. L'operazione non si può annullare. La copia su Google Drive resta: per cancellarla usa "Esci" e scegli di cancellarla.
        </p>
        <p className="mt-2 text-sm text-muted">Se vuoi conservarli, chiudi questa finestra ed esporta prima un backup.</p>
      </Sheet>
    </Card>
  )
}

// ---------- Informazioni ----------

function AboutCard() {
  const link = 'underline underline-offset-2 hover:text-fg'
  return (
    <Card aria-labelledby="about-title">
      <SectionTitle icon={Info}>
        <span id="about-title">Informazioni</span>
      </SectionTitle>
      <p className="font-semibold">Skyplan {APP_VERSION}</p>
      <p className="text-sm text-muted">© {new Date().getFullYear()} Cesa028 · Licenza MIT</p>
      <h3 className="mt-3 text-sm font-semibold">Privacy</h3>
      <p className="text-sm text-muted">
        I dati restano sul dispositivo. Se accedi con Google, una copia viene salvata nella cartella nascosta di Skyplan nel{' '}
        <strong className="text-fg">tuo</strong> Google Drive: nessun altro server la riceve. Le altre richieste in rete sono: le coordinate
        del luogo scelto a Open-Meteo per il meteo, il nome cercato (con la posizione del luogo attivo, per mostrare prima i risultati vicini) al servizio di ricerca di OpenStreetMap Photon, o a quello di Open-Meteo se non risponde, e il download dei dati Kp
        pubblici da NOAA. Nelle app, a ogni apertura, Skyplan chiede a GitHub qual è l'ultima versione (senza inviare dati tuoi).
      </p>
      <h3 className="mt-3 text-sm font-semibold">Fonti e crediti</h3>
      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-muted">
        <li>
          Meteo e ricerca luoghi:{' '}
          <a className={link} href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">
            Open-Meteo.com
          </a>
          , licenza CC BY 4.0, uso gratuito non commerciale
        </li>
        <li>
          Ricerca di frazioni e locali: dati ©{' '}
          <a className={link} href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
            contributori di OpenStreetMap
          </a>{' '}
          (ODbL), tramite Photon di komoot
        </li>
        <li>
          Indice Kp:{' '}
          <a className={link} href="https://www.swpc.noaa.gov/" target="_blank" rel="noopener noreferrer">
            NOAA Space Weather Prediction Center
          </a>
        </li>
        <li>Alba e tramonto: SunCalc (BSD-2-Clause), calcolati sul dispositivo</li>
        <li>Interfaccia: React (MIT), Tailwind CSS (MIT), Lucide (ISC), idb (ISC)</li>
        <li>App: Capacitor (MIT) per Android, Tauri (MIT/Apache-2.0) per Windows</li>
      </ul>
      <p className="mt-3 text-[13px] text-muted">
        Skyplan non è collegata a ENAC, D-Flight o DJI. Valuta solo il meteo: la responsabilità del volo resta del pilota.
      </p>
    </Card>
  )
}
