import { Download, Lock, type LucideIcon } from 'lucide-react'
import { Banner, Button, Card, LargeTitle } from './ui'
import { DOWNLOAD_URL } from '../lib/webLimits'
import { openExternal } from '../lib/external'

export function InstallButton({ size = 'md' }: { size?: 'sm' | 'md' }) {
  return (
    <Button variant="primary" size={size} icon={Download} onClick={() => void openExternal(DOWNLOAD_URL)}>
      Installa l'app
    </Button>
  )
}

/** Avviso nella versione web: elenca cosa si sblocca con l'app. */
export function WebLimitBanner() {
  return (
    <Banner tone="info" title="Stai usando la versione web, con funzioni limitate" action={<InstallButton size="sm" />}>
      Qui vedi oggi e domani. Con l'app per Windows sblocchi 7 giorni di previsioni, logbook dei voli, promemoria delle scadenze e
      sincronizzazione con Google Drive.
    </Banner>
  )
}

/** Schermata al posto di una sezione riservata all'app. */
export function LockedScreen({ title, icon: Icon, children }: { title: string; icon: LucideIcon; children: string }) {
  return (
    <div className="flex flex-col gap-4">
      <LargeTitle>{title}</LargeTitle>
      <Card className="flex flex-col items-center gap-3 py-10 text-center">
        <div className="relative flex size-16 items-center justify-center rounded-[22px] bg-info-bg">
          <Icon className="size-7 text-primary" aria-hidden />
          <Lock className="absolute -right-1.5 -bottom-1.5 size-5 rounded-full bg-surface p-0.5 text-muted" aria-hidden />
        </div>
        <p className="max-w-sm text-[15px] text-muted">{children}</p>
        <InstallButton />
      </Card>
    </div>
  )
}
