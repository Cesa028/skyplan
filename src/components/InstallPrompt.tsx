import { useState } from 'react'
import { Download, Lock, Monitor, Smartphone, type LucideIcon } from 'lucide-react'
import { Banner, Button, Card, LargeTitle, Sheet } from './ui'
import { DOWNLOAD_URLS, visitorDevice } from '../lib/webLimits'
import { openExternal } from '../lib/external'

/**
 * Scarica l'app giusta: da PC Windows l'installer per Windows, da Android l'APK.
 * Da altri dispositivi (Mac, iPhone, Linux) chiede quale versione si vuole.
 */
export function InstallButton({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const [choose, setChoose] = useState(false)
  const download = () => {
    const device = visitorDevice()
    if (device === 'other') setChoose(true)
    else void openExternal(DOWNLOAD_URLS[device])
  }
  const pick = (url: string) => {
    setChoose(false)
    void openExternal(url)
  }
  return (
    <>
      <Button variant="primary" size={size} icon={Download} onClick={download}>
        Installa l'app
      </Button>
      <Sheet open={choose} onClose={() => setChoose(false)} title="Quale app vuoi scaricare?">
        <div className="flex flex-col gap-3">
          <Button variant="secondary" icon={Monitor} onClick={() => pick(DOWNLOAD_URLS.windows)}>
            Windows (PC)
          </Button>
          <Button variant="secondary" icon={Smartphone} onClick={() => pick(DOWNLOAD_URLS.android)}>
            Android (telefono)
          </Button>
          <p className="text-sm text-muted">Per iPhone e Mac l'app non c'è ancora: puoi continuare a usare questo sito.</p>
        </div>
      </Sheet>
    </>
  )
}

/** Avviso nella versione web: elenca cosa si sblocca con l'app. */
export function WebLimitBanner() {
  return (
    <Banner tone="info" title="Stai usando la versione web, con funzioni limitate" action={<InstallButton size="sm" />}>
      Qui vedi oggi e domani. Con l'app per Windows o Android sblocchi 7 giorni di previsioni, logbook dei voli, promemoria delle
      scadenze e sincronizzazione con Google Drive.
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
