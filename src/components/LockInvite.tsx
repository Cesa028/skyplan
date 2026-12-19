import { useEffect, useState } from 'react'
import { Fingerprint, KeyRound } from 'lucide-react'
import { useApp } from '../hooks/useApp'
import { enableLock, lockAvailability } from '../lib/appLock'
import { platform } from '../lib/platform'
import { Button, Sheet } from './ui'

/** Dopo la scelta del luogo (primo avvio) propone di proteggere l'app con passkey (Windows) o biometria (Android). */
export function LockInvite() {
  const { ready, settings, updateSettings, toast } = useApp()
  const [available, setAvailable] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => void lockAvailability().then((a) => setAvailable(a.available)), [])

  const win = platform === 'windows'
  const open = ready && !!settings.placeChosen && !settings.lockOffered && !settings.appLock && available
  const close = () => void updateSettings({ lockOffered: true })

  const activate = async () => {
    setBusy(true)
    try {
      await enableLock()
      await updateSettings({ appLock: true, lockOffered: true })
      toast(win ? "Blocco attivato: all'apertura servirà la tua passkey" : "Blocco attivato: all'apertura serviranno impronta, volto o PIN")
    } catch (e) {
      toast((e as Error).message, { tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      open={open}
      onClose={close}
      title={win ? 'Proteggi Skyplan con la passkey' : 'Proteggi Skyplan con impronta o volto'}
      footer={
        <div className="flex gap-2">
          <Button variant="ghost" onClick={close} className="flex-1">
            Non ora
          </Button>
          <Button variant="primary" onClick={() => void activate()} disabled={busy} className="flex-1">
            Attiva
          </Button>
        </div>
      }
    >
      <div className="flex gap-3.5">
        {win ? <KeyRound className="size-7 shrink-0 text-primary" aria-hidden /> : <Fingerprint className="size-7 shrink-0 text-primary" aria-hidden />}
        <p className="text-[15px] text-muted">
          {win
            ? "All'apertura chiederemo Windows Hello (PIN, impronta o volto) prima di mostrare logbook e luoghi."
            : "All'apertura chiederemo impronta, volto o PIN del telefono prima di mostrare logbook e luoghi."}{' '}
          Puoi cambiare idea quando vuoi in Impostazioni → Sicurezza.
        </p>
      </div>
    </Sheet>
  )
}
