/** Componenti di base dell'interfaccia, tutti basati sui token di index.css. */
import { useEffect, useId, useRef, type ButtonHTMLAttributes, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { AlertTriangle, CheckCircle2, Info, Loader2, X, XCircle, type LucideIcon } from 'lucide-react'
import { pushBack } from '../lib/backStack'
import type { Status } from '../lib/types'

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')
export { cx }

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-primary text-on-primary hover:bg-primary-strong shadow-card',
  secondary: 'bg-surface-2 text-fg hover:bg-surface-3',
  ghost: 'text-fg hover:bg-surface-2',
  danger: 'bg-bad-bg text-bad hover:bg-bad hover:text-white',
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  icon?: LucideIcon
  loading?: boolean
  size?: 'md' | 'sm'
}

export function Button({ variant = 'secondary', icon: Icon, loading, size = 'md', className, children, disabled, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-full font-semibold transition duration-200 ease-out select-none',
        'active:scale-[0.96] disabled:opacity-45 disabled:cursor-not-allowed disabled:active:scale-100',
        size === 'md' ? 'min-h-11 px-5 text-[15px]' : 'min-h-9 px-3.5 text-sm',
        VARIANTS[variant],
        className,
      )}
    >
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : Icon && <Icon className="size-4 shrink-0" aria-hidden />}
      {children}
    </button>
  )
}

export function IconButton({ icon: Icon, label, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...rest}
      className={cx(
        'inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted transition duration-200 hover:bg-surface-2 hover:text-fg active:scale-90',
        className,
      )}
    >
      <Icon className="size-5" aria-hidden />
    </button>
  )
}

export function Card({ className, children, as: Tag = 'section', ...rest }: { className?: string; children: ReactNode; as?: 'section' | 'div' | 'article' } & Record<string, unknown>) {
  return (
    <Tag {...rest} className={cx('rounded-3xl border border-line bg-surface p-5 shadow-card', className)}>
      {children}
    </Tag>
  )
}

export function SectionTitle({ icon: Icon, children, action }: { icon?: LucideIcon; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <h2 className="flex min-w-0 items-center gap-2 text-[17px] font-semibold tracking-tight">
        {Icon && <Icon className="size-[18px] shrink-0 text-primary" aria-hidden />}
        {children}
      </h2>
      {action}
    </div>
  )
}

// ---------- Stato verde/giallo/rosso: sempre icona + testo, mai solo colore ----------

export const STATUS_META: Record<Status, { label: string; icon: LucideIcon; text: string; bg: string; dot: string }> = {
  green: { label: 'Meteo ok', icon: CheckCircle2, text: 'text-ok', bg: 'bg-ok-bg', dot: 'bg-ok' },
  yellow: { label: 'Attenzione', icon: AlertTriangle, text: 'text-warn', bg: 'bg-warn-bg', dot: 'bg-warn' },
  red: { label: 'Fuori limiti', icon: XCircle, text: 'text-bad', bg: 'bg-bad-bg', dot: 'bg-bad' },
}

export function StatusPill({ status, compact, label }: { status: Status; compact?: boolean; label?: string }) {
  const m = STATUS_META[status]
  const text = label ?? m.label
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap', m.bg, m.text)}>
      <m.icon className="size-3.5" aria-hidden />
      {compact ? <span className="sr-only">{text}</span> : text}
    </span>
  )
}

// ---------- Avvisi ----------

type Tone = 'info' | 'warn' | 'error' | 'success'
const TONES: Record<Tone, { icon: LucideIcon; cls: string }> = {
  info: { icon: Info, cls: 'bg-info-bg border-primary/20 text-fg' },
  warn: { icon: AlertTriangle, cls: 'bg-warn-bg border-warn/25 text-fg' },
  error: { icon: XCircle, cls: 'bg-bad-bg border-bad/25 text-fg' },
  success: { icon: CheckCircle2, cls: 'bg-ok-bg border-ok/25 text-fg' },
}

export function Banner({ tone = 'info', title, children, action, role }: { tone?: Tone; title?: ReactNode; children?: ReactNode; action?: ReactNode; role?: string }) {
  const t = TONES[tone]
  const iconColor = tone === 'warn' ? 'text-warn' : tone === 'error' ? 'text-bad' : tone === 'success' ? 'text-ok' : 'text-primary'
  return (
    <div role={role} className={cx('fade-in flex gap-3 rounded-3xl border p-4 text-sm backdrop-blur-xl', t.cls)}>
      <t.icon className={cx('mt-0.5 size-5 shrink-0', iconColor)} aria-hidden />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className="text-muted [&_strong]:text-fg">{children}</div>}
        {action && <div className="mt-2.5 flex flex-wrap gap-2">{action}</div>}
      </div>
    </div>
  )
}

export function EmptyState({ icon: Icon, title, children, action }: { icon: LucideIcon; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="fade-in flex flex-col items-center rounded-3xl border border-line bg-surface px-6 py-12 text-center shadow-card">
      <div className="mb-4 flex size-16 items-center justify-center rounded-[22px] bg-info-bg">
        <Icon className="size-7 text-primary" aria-hidden />
      </div>
      <h3 className="text-base font-semibold">{title}</h3>
      {children && <p className="mt-1 max-w-sm text-sm text-muted">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

// ---------- Campi di modulo ----------

const inputCls =
  'w-full min-h-12 rounded-2xl border border-transparent bg-surface-2 px-4 text-[16px] transition duration-200 placeholder:text-muted/70 hover:bg-surface-3 focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/20 aria-[invalid=true]:border-bad'
export { inputCls }

export function Field({
  label,
  help,
  error,
  suffix,
  children,
}: {
  label: string
  help?: ReactNode
  error?: string
  suffix?: string
  children: (props: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean; className: string }) => ReactNode
}) {
  const id = useId()
  const helpId = `${id}-help`
  const describedBy = error || help ? helpId : undefined
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <div className="relative">
        {children({ id, 'aria-describedby': describedBy, 'aria-invalid': error ? true : undefined, className: cx(inputCls, suffix && 'pr-14') })}
        {suffix && <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted">{suffix}</span>}
      </div>
      {error ? (
        <p id={helpId} role="alert" className="text-sm text-bad">
          {error}
        </p>
      ) : (
        help && (
          <p id={helpId} className="text-[13px] text-muted">
            {help}
          </p>
        )
      )}
    </div>
  )
}

export function Toggle({ checked, onChange, label, description }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string }) {
  const id = useId()
  return (
    <label htmlFor={id} className="flex min-h-11 items-center justify-between gap-4 rounded-xl py-1">
      <span>
        <span className="block text-[15px] font-medium">{label}</span>
        {description && <span className="block text-[13px] text-muted">{description}</span>}
      </span>
      <span className="relative inline-flex shrink-0">
        <input id={id} type="checkbox" role="switch" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span className="h-8 w-[52px] rounded-full bg-surface-3 transition duration-300 peer-checked:bg-primary peer-focus-visible:ring-4 peer-focus-visible:ring-primary/30" />
        <span className="absolute top-1 left-1 size-6 rounded-full bg-white shadow-[0_2px_6px_rgb(0_0_0/0.3)] transition duration-300 [transition-timing-function:var(--spring)] peer-checked:translate-x-5" />
      </span>
    </label>
  )
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-full bg-surface-2 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'min-h-9 rounded-full px-4 text-sm font-semibold transition duration-300',
            value === o.value ? 'bg-glass-strong text-fg shadow-card' : 'text-muted hover:text-fg',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

// ---------- Finestra modale (dialog nativo: focus intrappolato, Esc per chiudere) ----------

export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const drag = useRef<{ y: number; t: number; dy: number } | null>(null)
  const titleId = useId()
  // L'ultima onClose ricevuta, così il gesto indietro chiama sempre quella giusta
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  // Gesto / tasto indietro di Android: chiude questa finestra
  useEffect(() => (open ? pushBack(() => closeRef.current()) : undefined), [open])

  // Trascinare verso il basso dalla lineetta (o dal titolo) chiude la finestra
  const onDragStart = (e: ReactPointerEvent<HTMLDivElement>) => {
    // Solo sul telefono: su schermi larghi la finestra è centrata e si chiude con la X
    if ((e.target as HTMLElement).closest('button') || e.button !== 0 || window.matchMedia('(min-width: 640px)').matches) return
    drag.current = { y: e.clientY, t: performance.now(), dy: 0 }
    e.currentTarget.setPointerCapture(e.pointerId)
    if (panel.current) panel.current.style.transition = 'none'
  }
  const onDragMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = drag.current
    if (!g || !panel.current) return
    g.dy = Math.max(0, e.clientY - g.y)
    panel.current.style.transform = `translateY(${g.dy}px)`
  }
  const onDragEnd = () => {
    const g = drag.current
    const p = panel.current
    drag.current = null
    if (!g || !p) return
    const speed = g.dy / Math.max(1, performance.now() - g.t) // px/ms
    const shouldClose = g.dy > Math.min(140, p.offsetHeight * 0.25) || (g.dy > 30 && speed > 0.6)
    p.style.transition = 'transform 220ms var(--ease-out)'
    if (shouldClose) {
      p.style.transform = `translateY(${p.offsetHeight}px)`
      window.setTimeout(() => {
        p.style.transform = ''
        p.style.transition = ''
        closeRef.current()
      }, 200)
    } else p.style.transform = ''
  }
  const dragProps = { onPointerDown: onDragStart, onPointerMove: onDragMove, onPointerUp: onDragEnd, onPointerCancel: onDragEnd }

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      {open && (
        <div ref={panel} className="sheet-panel glass-strong flex max-h-[92dvh] flex-col rounded-t-[32px] sm:rounded-[32px]">
          <div {...dragProps} className="sheet-grip touch-none sm:touch-auto">
            <div className="mx-auto flex h-5 items-end justify-center sm:hidden" title="Trascina giù per chiudere" aria-hidden>
              <div className="h-1.5 w-10 rounded-full bg-surface-3" />
            </div>
            <div className="flex items-center justify-between gap-2 px-6 pt-4 pb-2">
              <h2 id={titleId} className="text-[22px] font-bold tracking-tight">
                {title}
              </h2>
              <IconButton icon={X} label="Chiudi (Esc)" onClick={onClose} />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto px-6 py-3">{children}</div>
          {footer && <div className="flex flex-wrap justify-end gap-2 px-6 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">{footer}</div>}
        </div>
      )}
    </dialog>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('skeleton', className)} aria-hidden />
}

/** Titolo grande di schermata, con sottotitolo e azione a destra (stile iOS / HyperOS). */
export function LargeTitle({ children, subtitle, action }: { children: ReactNode; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    // Resta fissa in alto mentre si scorre (con il pulsante d'azione sempre a portata), su vetro sfocato.
    // I margini negativi la allargano fino ai bordi e annullano il margine superiore di <main>.
    <header className="sticky-title sticky top-0 z-20 -mx-4 -mt-[max(1rem,env(safe-area-inset-top))] flex items-end justify-between gap-3 px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-4 sm:-mx-6 sm:px-7 lg:-mx-8 lg:-mt-8 lg:px-9 lg:pt-8 lg:pb-5">
      <div className="min-w-0">
        {subtitle && <p className="mb-0.5 text-[13px] font-medium text-muted first-letter:uppercase">{subtitle}</p>}
        <h1 className="text-[34px] leading-[1.1] font-bold tracking-tight">{children}</h1>
      </div>
      {action}
    </header>
  )
}
