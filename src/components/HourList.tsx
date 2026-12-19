import { useState, type ReactNode } from 'react'
import { ArrowDown, ChevronDown, Moon } from 'lucide-react'
import type { PlannedHour } from '../hooks/usePlanData'
import { formatTime } from '../lib/time'
import type { SpeedUnit } from '../lib/types'
import { compass, formatDecimal, formatVisibility, speedNumber, unitLabel } from '../lib/units'
import { STATUS_META, StatusPill, cx } from './ui'

const dash = '—'

function WindArrow({ deg }: { deg: number | null }) {
  if (deg === null) return null
  // La freccia indica verso dove soffia il vento (la direzione meteo è da dove proviene)
  return <ArrowDown className="size-3.5 shrink-0 text-muted" style={{ transform: `rotate(${deg}deg)` }} aria-hidden />
}

export function HourList({ hours, unit, timeZone }: { hours: PlannedHour[]; unit: SpeedUnit; timeZone: string }) {
  const [open, setOpen] = useState<number | null>(null)
  const now = Date.now()
  const u = unitLabel(unit)
  return (
    <div>
      <div className="grid grid-cols-[3.5rem_2.75rem_1fr_1fr_1fr_1rem] items-end gap-2 px-3 pb-2 text-[11px] font-medium uppercase tracking-wide text-muted" aria-hidden>
        <span>Ora</span>
        <span>Stato</span>
        <span className="text-right" title="Vento più forte tra 10, 80 e 120 m">Vento</span>
        <span className="text-right">Raffiche</span>
        <span className="text-right">Pioggia</span>
        <span />
      </div>
      <ul className="-mx-1 flex flex-col">
        {hours.map((h) => {
          const w = h.weather
          const e = h.evaluation
          const past = w.time + 3_600_000 <= now
          const isOpen = open === w.time
          const maxWind = Math.max(w.wind10 ?? 0, w.wind80 ?? 0, w.wind120 ?? 0)
          const meta = STATUS_META[e.status]
          const detailsId = `hour-${w.time}`
          return (
            <li key={w.time} className={cx('rounded-2xl border-b border-line-soft transition duration-300 last:border-b-0', past && 'opacity-50', isOpen && 'bg-surface-2')}>
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={detailsId}
                onClick={() => setOpen(isOpen ? null : w.time)}
                className="w-full rounded-2xl px-3 py-3 text-left transition duration-200 hover:bg-surface-2 active:bg-surface-3"
              >
                <span className="grid grid-cols-[3.5rem_2.75rem_1fr_1fr_1fr_1rem] items-center gap-2">
                  <span className="flex items-center gap-1 text-[15px] font-semibold tabular">
                    {formatTime(w.time, timeZone)}
                    {h.isNight && <Moon className="size-3.5 text-muted" aria-label="notte" />}
                  </span>
                  <span>
                    <StatusPill status={e.status} compact />
                  </span>
                  <span className="text-right text-[15px] tabular">
                    {speedNumber(maxWind, unit)}
                    <span className="sr-only"> {u} vento massimo</span>
                  </span>
                  <span className={cx('text-right text-[15px] tabular', w.gusts10 !== null && w.gusts10 > 0 ? '' : 'text-muted')}>
                    {w.gusts10 === null ? dash : speedNumber(w.gusts10, unit)}
                    <span className="sr-only"> {u} raffiche</span>
                  </span>
                  <span className="text-right text-[15px] tabular">{w.precipitationProbability === null ? dash : `${w.precipitationProbability}%`}</span>
                  <ChevronDown className={cx('size-4 text-muted transition duration-200', isOpen && 'rotate-180')} aria-hidden />
                </span>
                {e.reasons.length > 0 && !isOpen && (
                  <span className={cx('mt-1 block text-[13px] leading-snug', meta.text)}>
                    {e.reasons[0].text}
                    {e.reasons.length > 1 && <span className="text-muted"> · +{e.reasons.length - 1}</span>}
                  </span>
                )}
              </button>
              {isOpen && <HourDetails id={detailsId} h={h} unit={unit} />}
            </li>
          )
        })}
      </ul>
      <p className="mt-2 px-1 text-[12px] text-muted">Velocità in {u}. Tocca un'ora per vedere tutti i dati e i motivi.</p>
    </div>
  )
}

function HourDetails({ id, h, unit }: { id: string; h: PlannedHour; unit: SpeedUnit }) {
  const w = h.weather
  const wind = (v: number | null, dir: number | null) =>
    v === null ? (
      dash
    ) : (
      <span className="inline-flex items-center gap-1">
        {speedNumber(v, unit)} {unitLabel(unit)}
        {dir !== null && (
          <>
            <WindArrow deg={dir} />
            <span className="text-muted">da {compass(dir)}</span>
          </>
        )}
      </span>
    )
  const rows: [string, ReactNode][] = [
    ['Vento a 10 m', wind(w.wind10, w.windDir10)],
    ['Vento a 80 m', wind(w.wind80, w.windDir80)],
    ['Vento a 120 m', wind(w.wind120, w.windDir120)],
    ['Raffiche a 10 m', w.gusts10 === null ? dash : `${speedNumber(w.gusts10, unit)} ${unitLabel(unit)}`],
    ['Pioggia', `${w.precipitationProbability ?? dash}% · ${w.precipitation === null ? dash : formatDecimal(w.precipitation, 1)} mm`],
    ['Temperatura', w.temperature === null ? dash : `${formatDecimal(w.temperature, 1)} °C`],
    ['Visibilità', w.visibility === null ? dash : formatVisibility(w.visibility)],
    ['Nuvole', w.cloudCover === null ? dash : `${w.cloudCover}%`],
    ['Indice Kp', h.kp === null ? 'non disponibile' : formatDecimal(h.kp, 1)],
  ]
  return (
    <div id={id} className="fade-in border-t border-line-soft px-3.5 pt-3 pb-4">
      {h.evaluation.reasons.length > 0 ? (
        <ul className="mb-3 flex flex-col gap-1.5" aria-label="Motivi">
          {h.evaluation.reasons.map((r) => {
            const m = STATUS_META[r.status]
            return (
              <li key={r.text} className={cx('flex items-start gap-2 rounded-xl px-3 py-2 text-sm', m.bg)}>
                <m.icon className={cx('mt-0.5 size-4 shrink-0', m.text)} aria-hidden />
                <span>{r.text}</span>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="mb-3 flex items-center gap-2 rounded-xl bg-ok-bg px-3 py-2 text-sm">
          <STATUS_META.green.icon className="size-4 text-ok" aria-hidden /> Tutti i valori meteo sono entro i tuoi limiti.
        </p>
      )}
      <dl className="grid grid-cols-1 gap-x-4 gap-y-1.5 text-sm min-[420px]:grid-cols-2">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3 border-b border-line-soft pb-1.5">
            <dt className="text-muted">{k}</dt>
            <dd className="text-right font-medium tabular">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
