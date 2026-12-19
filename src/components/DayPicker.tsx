import { useEffect, useRef, type KeyboardEvent } from 'react'
import { Lock } from 'lucide-react'
import { FORECAST_DAYS } from '../lib/api/weather'
import { isLimited, WEB_FORECAST_DAYS } from '../lib/webLimits'
import { addDays, formatDayShort, todayYmd } from '../lib/time'
import { cx } from './ui'

export function DayPicker({ value, onChange, onLocked }: { value: string; onChange: (ymd: string) => void; onLocked?: () => void }) {
  const today = todayYmd()
  const days = Array.from({ length: FORECAST_DAYS }, (_, i) => addDays(today, i))
  const isLocked = (i: number) => isLimited && i >= WEB_FORECAST_DAYS
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    ref.current?.querySelector('[aria-checked="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [value])

  const onKey = (e: KeyboardEvent) => {
    const i = days.indexOf(value)
    if (e.key === 'ArrowRight' && i < days.length - 1 && !isLocked(i + 1)) onChange(days[i + 1])
    else if (e.key === 'ArrowLeft' && i > 0) onChange(days[i - 1])
    else return
    e.preventDefault()
    requestAnimationFrame(() => (ref.current?.querySelector('[aria-checked="true"]') as HTMLElement | null)?.focus())
  }

  return (
    <div ref={ref} role="radiogroup" aria-label="Giorno" onKeyDown={onKey} className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 py-1">
      {days.map((d, i) => {
        const [weekday, ...rest] = formatDayShort(d).split(' ')
        const label = i === 0 ? 'Oggi' : i === 1 ? 'Domani' : weekday
        const selected = d === value
        const locked = isLocked(i)
        return (
          <button
            key={d}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => (locked ? onLocked?.() : onChange(d))}
            aria-disabled={locked || undefined}
            title={locked ? "Disponibile nell'app" : undefined}
            className={cx(
              'flex min-h-14 min-w-[4.75rem] shrink-0 flex-col items-center justify-center rounded-[20px] px-3 transition duration-300 active:scale-95',
              selected ? 'bg-primary text-on-primary' : 'border border-line bg-surface text-fg shadow-card hover:bg-surface-2',
              locked && 'opacity-60',
            )}
          >
            <span className="flex items-center gap-1 text-[13px] font-semibold capitalize">
              {label}
              {locked && <Lock className="size-3" aria-hidden />}
            </span>
            <span className={cx('text-xs tabular', selected ? 'opacity-90' : 'text-muted')}>{rest.join(' ')}</span>
          </button>
        )
      })}
    </div>
  )
}
