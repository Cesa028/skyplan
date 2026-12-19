import { useEffect, useState } from 'react'
import { Cloud, CloudOff, Fingerprint, KeyRound, LogIn, LogOut, RefreshCw, ShieldCheck } from 'lucide-react'
import { useApp } from '../hooks/useApp'
import { disableLock, enableLock, lockAvailability, type LockAvailability } from '../lib/appLock'
import { platform } from '../lib/platform'
import { formatStamp } from '../lib/time'
import { Banner, Button, Card, SectionTitle, Sheet, Toggle } from './ui'


export function AccountCard() {
  const { sync, signIn, cancelSignIn, signOut, syncNow, toast } = useApp()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmOut, setConfirmOut] = useState(false)
  const [deleteRemote, setDeleteRemote] = useState(false)

  const doSignIn = async () => {
    setBusy(true)
    setError(null)
    try {
      await signIn()
      toast('Accesso effettuato: dati sincronizzati')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const doSignOut = async () => {
    setBusy(true)
    try {
      await signOut(deleteRemote)
      setConfirmOut(false)
      toast(deleteRemote ? 'Uscito. Copia su Google Drive cancellata.' : 'Uscito dall\'account. I dati restano su questo dispositivo.', { tone: 'info' })
    } catch (e) {
      toast((e as Error).message, { tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card aria-labelledby="acc-title">
      <SectionTitle icon={Cloud}>
        <span id="acc-title">Account e sincronizzazione</span>
      </SectionTitle>

      {sync.status === 'unavailable' ? (
        <Banner tone="info">La sincronizzazione con Google è disponibile nelle app Windows e Android.</Banner>
      ) : !sync.account ? (
        <>
          <p className="text-sm text-muted">
            Accedi con Google per avere gli stessi voli, luoghi, promemoria e soglie sul telefono e sul PC. Skyplan salva una copia in una{' '}
            <strong className="text-fg">cartella nascosta del tuo Google Drive</strong>, che solo Skyplan può leggere. Non vede gli altri
            tuoi file.
          </p>
          {error && (
            <div className="mt-3">
              <Banner tone="error" role="alert">
                {error}
              </Banner>
            </div>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button variant="primary" icon={LogIn} onClick={doSignIn} loading={busy}>
              Accedi con Google
            </Button>
            {busy && cancelSignIn && (
              <Button variant="ghost" onClick={cancelSignIn}>
                Annulla
              </Button>
            )}
          </div>
          {busy && cancelSignIn && (
            <p className="mt-2 text-sm text-muted" aria-live="polite">
              Completa l'accesso nella pagina di Google aperta nel browser, poi torna qui.
            </p>
          )}
        </>
      ) : (
        <>
          <div className="flex items-center gap-3 rounded-xl bg-surface-2 px-3 py-2.5">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary font-semibold" aria-hidden>
              {(sync.account.name || sync.account.email).slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0">
              {sync.account.name && <p className="truncate font-medium">{sync.account.name}</p>}
              <p className="truncate text-sm text-muted">{sync.account.email}</p>
            </div>
          </div>

          <p className="mt-3 flex items-center gap-2 text-sm text-muted" aria-live="polite">
            {sync.status === 'syncing' ? (
              <>
                <RefreshCw className="size-4 animate-spin text-primary" aria-hidden /> Sincronizzazione in corso…
              </>
            ) : sync.lastSyncAt ? (
              <>
                <Cloud className="size-4 text-ok" aria-hidden /> Ultima sincronizzazione il {formatStamp(sync.lastSyncAt)}
              </>
            ) : (
              <>
                <CloudOff className="size-4" aria-hidden /> Non ancora sincronizzato
              </>
            )}
          </p>

          {sync.status === 'auth-required' && (
            <div className="mt-3">
              <Banner
                tone="warn"
                title="Serve un nuovo accesso"
                action={
                  <Button size="sm" variant="primary" icon={LogIn} onClick={doSignIn} loading={busy}>
                    Accedi di nuovo
                  </Button>
                }
              >
                {sync.error} I dati sul dispositivo sono al sicuro.
              </Banner>
            </div>
          )}
          {sync.status === 'error' && (
            <div className="mt-3">
              <Banner tone="error" role="alert" title="Sincronizzazione non riuscita">
                {sync.error} Riproverò alla prossima modifica, oppure tocca "Sincronizza ora".
              </Banner>
            </div>
          )}

          <div className="mt-3 flex flex-wrap gap-2">
            <Button icon={RefreshCw} onClick={() => void syncNow()} disabled={sync.status === 'syncing'}>
              Sincronizza ora
            </Button>
            <Button variant="ghost" icon={LogOut} onClick={() => setConfirmOut(true)}>
              Esci
            </Button>
          </div>
        </>
      )}

      <Sheet
        open={confirmOut}
        onClose={() => setConfirmOut(false)}
        title="Uscire dall'account Google?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmOut(false)} autoFocus>
              Annulla
            </Button>
            <Button variant={deleteRemote ? 'danger' : 'primary'} icon={LogOut} onClick={doSignOut} loading={busy}>
              {deleteRemote ? 'Esci e cancella da Drive' : 'Esci'}
            </Button>
          </>
        }
      >
        <p className="text-[15px]">I dati restano su questo dispositivo. La sincronizzazione si ferma finché non accedi di nuovo.</p>
        <div className="mt-3 rounded-xl border border-line px-3 py-1">
          <Toggle
            checked={deleteRemote}
            onChange={setDeleteRemote}
            label="Cancella anche la copia su Google Drive"
            description="Gli altri dispositivi non la troveranno più. Non si può annullare."
          />
        </div>
      </Sheet>
    </Card>
  )
}

export function SecurityCard() {
  const { settings, updateSettings, toast } = useApp()
  const [lock, setLock] = useState<LockAvailability | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => void lockAvailability().then(setLock), [])

  const toggleLock = async (on: boolean) => {
    if (!on) {
      disableLock()
      await updateSettings({ appLock: false })
      return toast('Blocco disattivato', { tone: 'info' })
    }
    // Prima di attivarlo, l'utente deve dimostrare di riuscire a sbloccare
    setBusy(true)
    try {
      await enableLock()
      await updateSettings({ appLock: true })
      toast(platform === 'windows' ? 'Blocco attivato: all\'apertura servirà la tua passkey' : 'Blocco attivato: all\'apertura serviranno impronta, volto o PIN')
    } catch (e) {
      toast((e as Error).message, { tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card aria-labelledby="sec-title">
      <SectionTitle icon={ShieldCheck}>
        <span id="sec-title">Sicurezza</span>
      </SectionTitle>

      <div>
        <div className="flex gap-3">
          {platform === 'windows' ? <KeyRound className="mt-2.5 size-5 shrink-0 text-primary" aria-hidden /> : <Fingerprint className="mt-2.5 size-5 shrink-0 text-primary" aria-hidden />}
          <div className="flex-1">
            {lock?.available ? (
              <Toggle
                checked={settings.appLock}
                onChange={(v) => void toggleLock(v)}
                label={platform === 'windows' ? "Blocca l'app con passkey" : "Blocca l'app con impronta o volto"}
                description={
                  busy
                    ? platform === 'windows' ? 'Conferma con Windows Hello…' : 'Conferma sul telefono…'
                    : platform === 'windows'
                      ? "All'apertura e dopo 30 secondi in background. Usa Windows Hello: PIN, impronta o volto."
                      : "All'apertura e dopo 30 secondi in background. Se il sensore non va, puoi usare il PIN del telefono."
                }
              />
            ) : (
              <>
                <p className="pt-2 font-medium">{platform === 'windows' ? 'Blocco con passkey' : 'Blocco con impronta o volto'}</p>
                <p className="text-sm text-muted">{lock?.reason ?? 'Controllo in corso…'}</p>
              </>
            )}
          </div>
        </div>
        <p className="mt-2 text-[13px] text-muted">
          Il blocco impedisce di aprire l'app a chi usa il tuo dispositivo. I dati salvati sul dispositivo non vengono cifrati da Skyplan.
        </p>
      </div>
    </Card>
  )
}
