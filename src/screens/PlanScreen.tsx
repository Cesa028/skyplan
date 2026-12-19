import { useEffect, useState } from 'react'
import { CalendarClock, CheckCircle2, ChevronDown, CloudOff, Compass, Flag, MapPin, RefreshCw, Star, X } from 'lucide-react'
import { AirspaceNotice, PlaceNote } from '../components/AirspaceNotice'
import { AmCompareCard } from '../components/AmCompareCard'
import { DflightLoginHint } from '../components/DflightCard'
import { DayPicker } from '../components/DayPicker'
import { HourList } from '../components/HourList'
import { KpCard, SummaryCard, SunCard } from '../components/PlanCards'
import { WebLimitBanner } from '../components/InstallPrompt'
import { UpdateBanner } from '../components/UpdateCard'
import { PlaceSheet } from '../components/PlaceSheet'
import { Banner, Button, Card, IconButton, LargeTitle, SectionTitle, Sheet, Skeleton, Toggle, cx } from '../components/ui'
import type { PlaceListKind } from '../lib/types'
import { useApp } from '../hooks/useApp'
import { usePlanData } from '../hooks/usePlanData'
import { droneInsurance, dronesNeedingAttention, remindersNeedingAttention, reminderStatus, REMINDER_LABELS } from '../lib/reminders'
import { formatDayLong, formatStamp, todayYmd } from '../lib/time'
import { isLimited, LOCKED_MESSAGE } from '../lib/webLimits'

export function PlanScreen({ navigate }: { navigate: (to: string) => void }) {
  const app = useApp()
  const { settings, currentPlace } = app
  const [ymd, setYmd] = useState(todayYmd())
  const [placeOpen, setPlaceOpen] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const [listOpen, setListOpen] = useState(false)
  const data = usePlanData(currentPlace, ymd, settings)
  const timeZone = data.forecast?.timezone ?? 'Europe/Rome'

  // Scorciatoia: "/" apre la ricerca del luogo
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)
      if (e.key === '/' && !typing && !placeOpen) {
        e.preventDefault()
        setPlaceOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [placeOpen])

  const toggleFavorite = () => {
    const favorite = !currentPlace.favorite
    void app.upsertPlace({ ...currentPlace, favorite })
    app.toast(favorite ? `${currentPlace.name} aggiunto ai preferiti` : `${currentPlace.name} tolto dai preferiti`)
  }

  const setList = (list: PlaceListKind | undefined) => {
    setListOpen(false)
    if (list === currentPlace.list) return
    void app.upsertPlace({ ...currentPlace, list, visitedOn: list === 'visited' ? todayYmd() : undefined })
    app.toast(
      list === 'wish' ? `${currentPlace.name} aggiunto ai luoghi da visitare` : list === 'visited' ? `${currentPlace.name} segnato come visitato` : `${currentPlace.name} tolto dalle liste`,
      { action: { label: 'Vedi', run: () => navigate('luoghi') } },
    )
  }
  const ListIcon = currentPlace.list === 'visited' ? CheckCircle2 : Flag

  const visibleHours = showAll ? data.hours : data.hours.filter((h) => !h.isNight)
  const due = [
    ...remindersNeedingAttention(app.reminders, todayYmd()).map((r) => ({ key: r.kind, label: REMINDER_LABELS[r.kind].title, r })),
    ...dronesNeedingAttention(app.drones, todayYmd()).map((d) => ({ key: d.id, label: `Assicurazione di ${d.name}`, r: droneInsurance(d) })),
  ]

  return (
    <div className="flex flex-col gap-4">
      {/* Titolo grande: il luogo, toccabile per cambiarlo */}
      <LargeTitle
        subtitle={<>{formatDayLong(ymd)}{currentPlace.region ? ` · ${currentPlace.region}` : ''}</>}
        action={
          <div className="flex gap-2">
          <IconButton
            icon={ListIcon}
            label={currentPlace.list === 'visited' ? 'Luogo visitato: cambia lista' : currentPlace.list === 'wish' ? 'Luogo da visitare: cambia lista' : 'Aggiungi alle liste dei luoghi'}
            onClick={() => setListOpen(true)}
            className={cx('!size-12 border border-line bg-surface shadow-card', currentPlace.list === 'visited' ? '!text-ok' : currentPlace.list === 'wish' ? '!text-primary [&_svg]:fill-current' : '')}
          />
          <IconButton
            icon={Star}
            label={currentPlace.favorite ? 'Togli dai preferiti' : 'Aggiungi ai preferiti'}
            aria-pressed={currentPlace.favorite}
            onClick={toggleFavorite}
            className={cx('!size-12 border border-line bg-surface shadow-card', currentPlace.favorite ? '!text-warn [&_svg]:fill-current' : '')}
          />
          </div>
        }
      >
        <button
          type="button"
          onClick={() => setPlaceOpen(true)}
          title="Cambia luogo (/)"
          className="group -ml-1 flex max-w-full items-center gap-2 rounded-2xl px-1 text-left transition duration-200 active:scale-[0.98]"
        >
          <MapPin className="size-7 shrink-0 text-primary" aria-hidden />
          <span className="truncate">{currentPlace.name}</span>
          <ChevronDown className="size-6 shrink-0 text-muted transition group-hover:translate-y-0.5" aria-hidden />
          <span className="sr-only">Cambia luogo</span>
        </button>
      </LargeTitle>

      <DayPicker value={ymd} onChange={setYmd} onLocked={() => app.toast(LOCKED_MESSAGE, { tone: 'info' })} />

      <UpdateBanner />

      {due.length > 0 && (
        <Banner
          tone={due.some((x) => reminderStatus(x.r, todayYmd()).state === 'expired') ? 'error' : 'warn'}
          title="Scadenze da controllare"
          action={
            <Button size="sm" icon={CalendarClock} onClick={() => navigate('droni')}>
              Apri le scadenze
            </Button>
          }
        >
          {due.map((x) => (
            <span key={x.key} className="block">
              {x.label}: <strong>{reminderStatus(x.r, todayYmd()).message.toLowerCase()}</strong>
            </span>
          ))}
        </Banner>
      )}

      {/* Avviso spazio aereo: sempre visibile, subito prima del risultato */}
      <AirspaceNotice />
      <DflightLoginHint navigate={navigate} />

      <WeatherStatus data={data} />

      {data.weather.loading && !data.forecast ? (
        <div className="grid gap-4 lg:grid-cols-[5fr_6fr]" aria-busy="true" aria-label="Caricamento previsioni">
          <div className="flex flex-col gap-4">
            <Skeleton className="h-52 !rounded-3xl" />
            <Skeleton className="h-32 !rounded-3xl" />
          </div>
          <Skeleton className="h-96 !rounded-3xl" />
        </div>
      ) : data.forecast && data.sun ? (
        <div className="grid items-start gap-4 fade-in lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
          <div className="flex flex-col gap-4 lg:sticky lg:top-6">
            <SummaryCard best={data.best} hours={data.hours} timeZone={timeZone} isToday={ymd === todayYmd()} />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 2xl:grid-cols-2">
              <SunCard sun={data.sun} timeZone={timeZone} />
              <KpCard kp={data.dayKp} loading={data.kp.loading} error={data.kp.error} />
            </div>
            {data.kp.result?.stale && (
              <Banner tone="warn">
                Indice Kp non aggiornato: mostro l'ultimo dato salvato il {formatStamp(data.kp.result.savedAt)}. {data.kp.result.error}
              </Banner>
            )}
          </div>
          <div className="flex flex-col gap-4">
            <Card>
              <SectionTitle icon={Compass}>Ora per ora</SectionTitle>
              <div className="mb-3">
                <Toggle checked={showAll} onChange={setShowAll} label="Mostra anche le ore di buio" />
              </div>
              <HourList hours={visibleHours} unit={settings.unit} timeZone={timeZone} />
            </Card>
            <AmCompareCard place={currentPlace} hours={data.hours} unit={settings.unit} timeZone={timeZone} />
          </div>
        </div>
      ) : null}

      {isLimited && <WebLimitBanner />}

      {!settings.welcomeDismissed && (
        <Banner
          tone="info"
          title="Benvenuto in Skyplan"
          action={
            <>
              <Button size="sm" variant="primary" onClick={() => navigate('impostazioni')}>
                Controlla le soglie
              </Button>
              <Button size="sm" variant="ghost" icon={X} onClick={() => app.updateSettings({ welcomeDismissed: true })}>
                Ho capito
              </Button>
            </>
          }
        >
          <ol className="mt-1 list-decimal space-y-0.5 pl-4">
            <li>Scegli luogo e giorno: vedi il meteo ora per ora in verde, giallo o rosso.</li>
            <li>Le soglie iniziali sono prudenti: confrontale con il manuale del tuo drone.</li>
            <li>Prima di volare controlla sempre lo spazio aereo su D-Flight.</li>
          </ol>
        </Banner>
      )}

      <Card>
        <PlaceNote />
      </Card>

      <p className="px-1 text-[12px] leading-relaxed text-muted">
        Dati meteo:{' '}
        <a className="underline underline-offset-2 hover:text-fg" href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">
          Open-Meteo.com
        </a>{' '}
        (licenza{' '}
        <a className="underline underline-offset-2 hover:text-fg" href="https://creativecommons.org/licenses/by/4.0/deed.it" target="_blank" rel="noopener noreferrer">
          CC BY 4.0
        </a>
        ). Indice Kp:{' '}
        <a className="underline underline-offset-2 hover:text-fg" href="https://www.swpc.noaa.gov/" target="_blank" rel="noopener noreferrer">
          NOAA SWPC
        </a>
        . Alba e tramonto calcolati sul dispositivo. Le previsioni possono sbagliare: la decisione di volare è sempre del pilota.
      </p>

      <PlaceSheet open={placeOpen} onClose={() => setPlaceOpen(false)} />

      <Sheet open={listOpen} onClose={() => setListOpen(false)} title={`${currentPlace.name}: liste`}>
        <div className="flex flex-col gap-3">
          <Button variant={currentPlace.list === 'wish' ? 'primary' : 'secondary'} icon={Flag} onClick={() => setList('wish')}>
            Da visitare
          </Button>
          <Button variant={currentPlace.list === 'visited' ? 'primary' : 'secondary'} icon={CheckCircle2} onClick={() => setList('visited')}>
            Visitato
          </Button>
          {currentPlace.list && (
            <Button icon={X} onClick={() => setList(undefined)}>
              Togli dalle liste
            </Button>
          )}
          <p className="text-sm text-muted">Trovi le liste nella sezione Luoghi.</p>
        </div>
      </Sheet>
    </div>
  )
}

function WeatherStatus({ data }: { data: ReturnType<typeof usePlanData> }) {
  const { weather, reload } = data
  if (weather.error && !weather.result)
    return (
      <Banner
        tone="error"
        role="alert"
        title="Previsioni non disponibili"
        action={
          <Button size="sm" icon={RefreshCw} onClick={reload} loading={weather.loading}>
            Riprova
          </Button>
        }
      >
        {weather.error} Non ci sono dati salvati per questo luogo e questo giorno.
      </Banner>
    )
  if (weather.result?.stale)
    return (
      <Banner
        tone="warn"
        title={
          <span className="flex items-center gap-1.5">
            <CloudOff className="size-4" aria-hidden /> Dati non aggiornati
          </span>
        }
        action={
          <Button size="sm" icon={RefreshCw} onClick={reload} loading={weather.loading}>
            Riprova
          </Button>
        }
      >
        {weather.result.error} Mostro l'ultima previsione salvata il <strong>{formatStamp(weather.result.savedAt)}</strong>.
      </Banner>
    )
  if (weather.result)
    return (
      <p className="-my-1 flex items-center justify-between gap-2 px-1 text-[12px] text-muted">
        <span>Aggiornato il {formatStamp(weather.result.savedAt)}</span>
        <button type="button" onClick={reload} className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 hover:bg-surface-2 hover:text-fg">
          <RefreshCw className={weather.loading ? 'size-3.5 animate-spin' : 'size-3.5'} aria-hidden /> Aggiorna
        </button>
      </p>
    )
  return null
}
