import { Download, ExternalLink, RefreshCw, Sparkles } from 'lucide-react'
import { Banner, Button, Card, SectionTitle } from './ui'
import { openExternal } from '../lib/external'
import { platform } from '../lib/platform'
import { checkForUpdate, installUpdate, updatesSupported, useUpdateState, type UpdateState } from '../lib/updates'
import { APP_VERSION } from '../lib/version'

const installHint = platform === 'windows' ? "Skyplan si chiude, si aggiorna e si riapre da solo. I tuoi dati restano." : 'Android ti chiederà di confermare l\'installazione. I tuoi dati restano.'

function UpdateActions({ s }: { s: UpdateState }) {
  const update = 'update' in s ? s.update : undefined
  if (!update) return null
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="primary" icon={Download} loading={s.kind === 'installing'} onClick={() => void installUpdate(update)}>
        {s.kind === 'installing' ? 'Scarico e verifico…' : `Aggiorna a ${update.version}`}
      </Button>
      <Button icon={ExternalLink} onClick={() => void openExternal(update.notesUrl)}>
        Novità
      </Button>
    </div>
  )
}

/** Impostazioni → Aggiornamenti: versione attuale, controllo manuale e pulsante "Aggiorna". */
export function UpdateCard() {
  const s = useUpdateState()
  if (!updatesSupported) return null
  return (
    <Card aria-labelledby="upd-title">
      <SectionTitle icon={Sparkles}>
        <span id="upd-title">Aggiornamenti</span>
      </SectionTitle>
      <p className="text-sm text-muted">
        Versione installata: <strong className="text-fg">{APP_VERSION}</strong>. Skyplan controlla da solo a ogni apertura.
      </p>
      <div className="mt-3 flex flex-col gap-3">
        {s.kind === 'none' && <p className="text-sm text-ok">Hai già l'ultima versione.</p>}
        {(s.kind === 'available' || s.kind === 'installing') && (
          <p className="text-sm">
            È disponibile <strong>Skyplan {s.update.version}</strong>. {installHint}
          </p>
        )}
        {s.kind === 'error' && <Banner tone="warn" role="alert">{s.message}</Banner>}
        <UpdateActions s={s} />
        {!('update' in s && s.update) && (
          <div>
            <Button icon={RefreshCw} loading={s.kind === 'checking'} onClick={() => void checkForUpdate()}>
              Cerca aggiornamenti
            </Button>
          </div>
        )}
      </div>
    </Card>
  )
}

/** Avviso in Pianifica quando c'è una versione nuova. */
export function UpdateBanner() {
  const s = useUpdateState()
  if (!(s.kind === 'available' || s.kind === 'installing' || (s.kind === 'error' && s.update))) return null
  const update = s.update!
  return (
    <Banner tone="info" title={`È disponibile Skyplan ${update.version}`} action={<UpdateActions s={s} />}>
      {s.kind === 'error' ? s.message : installHint}
    </Banner>
  )
}
