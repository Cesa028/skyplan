import { useCallback, useEffect, useRef, useState } from 'react'
import { CloudSun, Drone, MapPinned, Lock, NotebookPen, Settings as SettingsIcon, X, type LucideIcon } from 'lucide-react'
import { InstallButton, LockedScreen } from './components/InstallPrompt'
import { LockGate } from './components/LockGate'
import { LockInvite } from './components/LockInvite'
import { PlaceSheet } from './components/PlaceSheet'
import { cx } from './components/ui'
import { AppProvider, useApp } from './hooks/useApp'
import { dronesNeedingAttention, remindersNeedingAttention } from './lib/reminders'
import { todayYmd } from './lib/time'
import { isLimited } from './lib/webLimits'
import { LogbookScreen } from './screens/LogbookScreen'
import { PlacesScreen } from './screens/PlacesScreen'
import { startUpdateChecks } from './lib/updates'
import { PlanScreen } from './screens/PlanScreen'
import { DronesScreen } from './screens/DronesScreen'
import { SettingsScreen } from './screens/SettingsScreen'

type Route = 'pianifica' | 'luoghi' | 'logbook' | 'droni' | 'impostazioni'

const TABS: { route: Route; label: string; icon: LucideIcon }[] = [
  { route: 'pianifica', label: 'Pianifica', icon: CloudSun },
  { route: 'luoghi', label: 'Luoghi', icon: MapPinned },
  { route: 'logbook', label: 'Logbook', icon: NotebookPen },
  { route: 'droni', label: 'Droni', icon: Drone },
  { route: 'impostazioni', label: 'Impostazioni', icon: SettingsIcon },
]

const readRoute = (): Route => {
  const raw = location.hash.replace(/^#\/?/, '')
  // I promemoria ora stanno nella schermata Droni (vecchi collegamenti)
  const r = (raw === 'promemoria' ? 'droni' : raw) as Route
  return TABS.some((t) => t.route === r) ? r : 'pianifica'
}

function useHashRoute() {
  const [route, setRoute] = useState<Route>(readRoute)
  useEffect(() => {
    const on = () => setRoute(readRoute())
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  const navigate = useCallback((to: string) => {
    location.hash = `/${to}`
  }, [])
  return [route, navigate] as const
}

function Shell() {
  const { ready, reminders, drones, settings, updateSettings } = useApp()
  const [route, navigate] = useHashRoute()
  const mainRef = useRef<HTMLElement>(null)
  const dueCount = remindersNeedingAttention(reminders, todayYmd()).length + dronesNeedingAttention(drones, todayYmd()).length

  // Dopo lo sblocco controlla se c'è una versione nuova dell'app, e di nuovo quando torna in primo piano
  useEffect(() => {
    if (ready) startUpdateChecks()
  }, [ready])

  // Al cambio di schermata: torna in cima e sposta il focus sul contenuto (lettori di schermo)
  useEffect(() => {
    window.scrollTo({ top: 0 })
    mainRef.current?.focus({ preventScroll: true })
  }, [route])

  // Alt+1…5 per cambiare schermata
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const i = Number(e.key) - 1
      if (e.altKey && i >= 0 && i < TABS.length) {
        e.preventDefault()
        navigate(TABS[i].route)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navigate])

  return (
    <div className="min-h-dvh lg:pl-72">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-on-primary">
        Vai al contenuto
      </a>

      <nav
        aria-label="Sezioni"
        className="liquid fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 rounded-full p-1.5 lg:inset-x-auto lg:top-4 lg:bottom-4 lg:left-4 lg:flex lg:w-60 lg:flex-col lg:rounded-[32px] lg:p-3"
      >
        <div className="hidden items-center gap-3 px-3 pt-4 pb-6 lg:flex">
          <img src={`${import.meta.env.BASE_URL}icon-192.png`} alt="" className="size-10 rounded-[10px] shadow-card" />
          <span className="text-[22px] font-bold tracking-tight">Skyplan</span>
        </div>
        <ul className="flex lg:flex-col lg:gap-1">
          {TABS.map((t, i) => {
            const active = route === t.route
            const badge = t.route === 'droni' && dueCount > 0
            return (
              <li key={t.route} className="flex-1">
                <a
                  href={`#/${t.route}`}
                  aria-current={active ? 'page' : undefined}
                  title={`${t.label} (Alt+${i + 1})`}
                  className={cx(
                    'relative flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-semibold transition duration-300 active:scale-95 lg:min-h-12 lg:flex-row lg:justify-start lg:gap-3 lg:px-4 lg:text-[15px]',
                    active ? 'bg-info-bg text-primary' : 'text-muted hover:text-fg lg:hover:bg-surface-2',
                  )}
                >
                  <span className="relative flex items-center justify-center">
                    <t.icon className="size-[22px]" aria-hidden />
                    {badge && (
                      <span className="absolute -top-0.5 -right-1.5 size-2.5 rounded-full bg-warn ring-2 ring-bg">
                        <span className="sr-only">: {dueCount} scadenze da controllare</span>
                      </span>
                    )}
                  </span>
                  {t.label}
                  {isLimited && (t.route === 'logbook' || t.route === 'droni') && <Lock className="hidden size-3 opacity-70 lg:ml-auto lg:block" aria-label="Disponibile nell'app" />}
                </a>
              </li>
            )
          })}
        </ul>
        {isLimited && (
          <div className="hidden px-1 pt-4 lg:mt-auto lg:block">
            <InstallButton />
          </div>
        )}
      </nav>

      <main id="main" ref={mainRef} tabIndex={-1} className="mx-auto max-w-5xl px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-32 outline-none sm:px-6 lg:px-8 lg:pb-12 lg:pt-8">
        {!ready ? null : (
          <div key={route} className="fade-in">
            {route === 'pianifica' && <PlanScreen navigate={navigate} />}
            {route === 'luoghi' && <PlacesScreen navigate={navigate} />}
            {route === 'logbook' &&
              (isLimited ? (
                <LockedScreen title="Logbook" icon={NotebookPen}>
                  Il logbook dei voli, con esportazione CSV, è disponibile nell'app. Installala per sbloccarlo.
                </LockedScreen>
              ) : (
                <LogbookScreen />
              ))}
            {route === 'droni' &&
              (isLimited ? (
                <LockedScreen title="Droni" icon={Drone}>
                  I tuoi droni con le loro assicurazioni e le scadenze di D-Flight e attestato sono disponibili nell'app. Installala per sbloccarli.
                </LockedScreen>
              ) : (
                <DronesScreen navigate={navigate} />
              ))}
            {route === 'impostazioni' && <SettingsScreen />}
          </div>
        )}
      </main>

      {/* Primo avvio (app o sito): propone la zona. Chiudere la finestra lascia il luogo di ripiego (Italia). */}
      <PlaceSheet
        open={ready && !settings.placeChosen}
        onClose={() => void updateSettings({ placeChosen: true })}
        title="Dove voli di solito?"
        intro="Scegli la zona di cui vuoi vedere il meteo. Potrai cambiarla quando vuoi toccando il nome del luogo in Pianifica."
      />

      <LockInvite />
      <Toasts />
    </div>
  )
}

function Toasts() {
  const { toasts, dismissToast } = useApp()
  return (
    <div aria-live="polite" role="status" className="pointer-events-none fixed inset-x-0 bottom-28 z-40 flex flex-col items-center gap-2 px-4 lg:bottom-6">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={cx(
            'fade-in liquid liquid-strong pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-full py-2.5 pr-3 pl-5 text-sm',
            t.tone === 'error' && 'ring-1 ring-bad/50',
          )}
        >
          <span className={cx('size-2 shrink-0 rounded-full', t.tone === 'error' ? 'bg-bad' : t.tone === 'info' ? 'bg-primary' : 'bg-ok')} aria-hidden />
          <span className="flex-1">{t.text}</span>
          {t.action && (
            <button
              type="button"
              className="min-h-9 rounded-full px-3 font-semibold text-primary hover:bg-surface-2"
              onClick={() => {
                t.action!.run()
                dismissToast(t.id)
              }}
            >
              {t.action.label}
            </button>
          )}
          <button type="button" aria-label="Chiudi notifica" className="-mr-1 rounded-lg p-1.5 text-muted hover:text-fg" onClick={() => dismissToast(t.id)}>
            <X className="size-4" aria-hidden />
          </button>
        </div>
      ))}
    </div>
  )
}

export default function App() {
  return (
    <AppProvider>
      <LockGate>
        <Shell />
      </LockGate>
    </AppProvider>
  )
}
