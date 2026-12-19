import { Clock, Satellite, Sunrise, Sunset, Sparkles } from 'lucide-react'
import type { BestHours } from '../lib/evaluate'
import { kpDescription, kpStatus } from '../lib/kp'
import type { SunInfo } from '../lib/sun'
import { formatTime } from '../lib/time'
import type { Status } from '../lib/types'
import { formatDecimal } from '../lib/units'
import type { PlannedHour } from '../hooks/usePlanData'
import { Card, STATUS_META, SectionTitle, StatusPill, cx } from './ui'

const hoursLabel = (n: number) => (n === 1 ? '1 ora' : `${n} ore`)

export function SummaryCard({ best, hours, timeZone, isToday }: { best: BestHours; hours: PlannedHour[]; timeZone: string; isToday: boolean }) {
  const now = Date.now()
  const upcoming = hours.filter((h) => h.weather.time + 3_600_000 > now)
  const count = (s: Status) => upcoming.filter((h) => h.evaluation.status === s).length
  const top = best.windows.slice(0, 3)
  const status: Status = top[0]?.status ?? 'red'
  const meta = STATUS_META[status]

  const headline =
    upcoming.length === 0
      ? 'Giornata conclusa'
      : status === 'green'
        ? 'Ore con meteo entro i tuoi limiti'
        : status === 'yellow'
          ? 'Nessuna ora pienamente ok: solo con attenzione'
          : 'Nessuna ora entro i tuoi limiti'

  return (
    <Card aria-labelledby="summary-title">
      <div className="flex flex-col items-start gap-3">
        <div className={cx('flex size-12 shrink-0 items-center justify-center rounded-full', meta.bg)}>
          <meta.icon className={cx('size-7', meta.text)} aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <h2 id="summary-title" className="text-[24px] font-bold leading-tight tracking-tight">
            {headline}
          </h2>
          {isToday && upcoming.length < hours.length && upcoming.length > 0 && (
            <p className="text-[13px] text-muted">Contano solo le ore che devono ancora arrivare.</p>
          )}
        </div>
      </div>

      {top.length > 0 && (
        <ul className="mt-4 flex flex-col gap-2">
          {top.map((w) => (
            <li key={w.start} className="flex items-center justify-between gap-3 rounded-2xl bg-surface-2 px-4 py-3">
              <span className="flex items-center gap-2 text-[19px] font-bold tabular">
                <Clock className="size-4 text-muted" aria-hidden />
                {formatTime(w.start, timeZone)}–{formatTime(w.end, timeZone)}
              </span>
              <span className="flex items-center gap-2 text-sm text-muted">
                {hoursLabel(w.hours)}
                <StatusPill status={w.status} compact />
              </span>
            </li>
          ))}
        </ul>
      )}

      {best.best && best.best.status !== 'green' && best.best.reasons.length > 0 && (
        <p className="mt-3 text-sm text-muted">
          Ora migliore {formatTime(best.best.time, timeZone)}: {best.best.reasons[0].text.toLowerCase()}.
        </p>
      )}

      {upcoming.length > 0 && (
        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted tabular" aria-label="Conteggio delle ore">
          <span>
            <span className="font-semibold text-ok">{count('green')}</span> ok
          </span>
          <span>
            <span className="font-semibold text-warn">{count('yellow')}</span> attenzione
          </span>
          <span>
            <span className="font-semibold text-bad">{count('red')}</span> fuori limiti
          </span>
        </p>
      )}
    </Card>
  )
}

export function SunCard({ sun, timeZone }: { sun: SunInfo; timeZone: string }) {
  const t = (ms: number | null | undefined) => (ms == null ? '—' : formatTime(ms, timeZone))
  return (
    <Card aria-labelledby="sun-title">
      <SectionTitle icon={Sunrise}>
        <span id="sun-title">Luce del giorno</span>
      </SectionTitle>
      {sun.alwaysDown ? (
        <p className="text-sm text-muted">Il sole non sorge in questa giornata.</p>
      ) : sun.alwaysUp ? (
        <p className="text-sm text-muted">Il sole non tramonta in questa giornata.</p>
      ) : (
        <dl className="grid grid-cols-2 gap-3">
          <div>
            <dt className="flex items-center gap-1.5 text-[13px] text-muted">
              <Sunrise className="size-4" aria-hidden /> Alba
            </dt>
            <dd className="text-2xl font-bold tabular">{t(sun.sunrise)}</dd>
          </div>
          <div>
            <dt className="flex items-center gap-1.5 text-[13px] text-muted">
              <Sunset className="size-4" aria-hidden /> Tramonto
            </dt>
            <dd className="text-2xl font-bold tabular">{t(sun.sunset)}</dd>
          </div>
          <div className="col-span-2 rounded-2xl bg-surface-2 px-4 py-3">
            <dt className="flex items-center gap-1.5 text-[13px] text-muted">
              <Sparkles className="size-4" aria-hidden /> Ora d'oro · luce calda per foto e video
            </dt>
            <dd className="mt-2 flex flex-col gap-1 text-[15px] tabular">
              <span className="flex justify-between gap-3">
                <span className="text-muted">Mattina</span>
                <span className="font-semibold">
                  {t(sun.goldenMorning?.start)}–{t(sun.goldenMorning?.end)}
                </span>
              </span>
              <span className="flex justify-between gap-3">
                <span className="text-muted">Sera</span>
                <span className="font-semibold">
                  {t(sun.goldenEvening?.start)}–{t(sun.goldenEvening?.end)}
                </span>
              </span>
            </dd>
          </div>
        </dl>
      )}
    </Card>
  )
}

const KP_LABEL: Record<Status, string> = { green: 'Nella norma', yellow: 'Attenzione', red: 'Alto' }

export function KpCard({ kp, loading, error }: { kp: number | null; loading: boolean; error: string | null }) {
  const status = kp === null ? null : kpStatus(kp)
  return (
    <Card aria-labelledby="kp-title">
      <SectionTitle icon={Satellite}>
        <span id="kp-title">GPS e indice Kp</span>
      </SectionTitle>
      {loading && kp === null ? (
        <p className="text-sm text-muted">Caricamento…</p>
      ) : kp === null ? (
        <p className="text-sm text-muted">
          {error ?? 'Previsione Kp non disponibile per questo giorno (NOAA la pubblica solo per i prossimi 3 giorni).'}
        </p>
      ) : (
        <>
          <div className="flex items-center justify-between gap-3">
            <span className="text-5xl leading-none font-bold tracking-tight tabular">{formatDecimal(kp, 1)}</span>
            {status && <StatusPill status={status} label={KP_LABEL[status]} />}
          </div>
          <p className="mt-2 text-[13px] text-muted">Valore più alto previsto nella giornata</p>
          <p className="mt-1 text-sm">{kpDescription(kp)}</p>
        </>
      )}
      <p className="mt-2 text-[12px] text-muted">Sotto 4 ok · 4–6 attenzione · 7 o più rosso</p>
    </Card>
  )
}
