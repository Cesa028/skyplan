import { useEffect, useState } from 'react'
import { KeyRound, Map as MapIcon, X } from 'lucide-react'
import { useApp } from '../hooks/useApp'
import { clearDflightCredentials, dflightAutologinSupported, saveDflightCredentials, savedDflightUser } from '../lib/dflightAccount'
import { platform } from '../lib/platform'
import { Banner, Button, Card, Field, SectionTitle } from './ui'

/** Windows: salva l'accesso D-Flight in Gestione credenziali, così la mappa si apre già con il login fatto. */
export function DflightCard() {
  const { toast } = useApp()
  const [saved, setSaved] = useState<string | null>(null)
  const [user, setUser] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(false)

  useEffect(() => {
    if (!dflightAutologinSupported) return
    void savedDflightUser().then(setSaved, () => setSaved(null))
  }, [])

  if (!dflightAutologinSupported) return null

  const save = async () => {
    setBusy(true)
    try {
      await saveDflightCredentials(user, password)
      setSaved(user.trim())
      setUser('')
      setPassword('')
      setEditing(false)
      toast(platform === 'android' ? 'Accesso D-Flight salvato su questo telefono' : 'Accesso D-Flight salvato su questo PC')
    } catch (e) {
      toast((e as Error).message, { tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    setBusy(true)
    try {
      await clearDflightCredentials()
      setSaved(null)
      toast('Accesso D-Flight rimosso', { tone: 'info' })
    } catch (e) {
      toast(String(e), { tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card aria-labelledby="df-title">
      <SectionTitle icon={MapIcon}>
        <span id="df-title">Accesso D-Flight</span>
      </SectionTitle>
      {saved && !editing ? (
        <>
          <p className="text-[15px]">
            Salvato per <strong>{saved}</strong>. Quando apri la mappa, Skyplan compila il login al posto tuo.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" onClick={() => setEditing(true)} disabled={busy}>
              Cambia
            </Button>
            <Button size="sm" variant="danger" onClick={() => void remove()} loading={busy}>
              Rimuovi
            </Button>
          </div>
        </>
      ) : (
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          <Field label="Username o email di D-Flight">
            {(p) => <input {...p} type="text" autoComplete="off" value={user} onChange={(e) => setUser(e.target.value)} />}
          </Field>
          <Field label="Password">
            {(p) => <input {...p} type="password" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} />}
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" type="submit" loading={busy} disabled={!user.trim() || !password}>
              Salva
            </Button>
            {editing && (
              <Button onClick={() => setEditing(false)} disabled={busy}>
                Annulla
              </Button>
            )}
          </div>
        </form>
      )}
      <p className="mt-3 text-[13px] text-muted">
        {platform === 'android'
          ? "La password resta cifrata nell'archivio sicuro di Android (Keystore), solo su questo telefono"
          : 'La password resta cifrata in Gestione credenziali di Windows, solo su questo PC'}
        : non viene sincronizzata né inviata a Skyplan o a terzi. Va solo al sito di D-Flight quando apri la mappa. Se D-Flight cambia la pagina di accesso o chiede un codice, il login
        automatico può non riuscire: in quel caso accedi a mano.
      </p>
    </Card>
  )
}

const HINT_KEY = 'skyplan-dflight-hint-dismissed'

/** Avviso sotto l'avviso sullo spazio aereo: ricorda che si può salvare l'accesso D-Flight per il login automatico. */
export function DflightLoginHint({ navigate }: { navigate: (to: string) => void }) {
  const [saved, setSaved] = useState<string | null | undefined>(undefined)
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(HINT_KEY) === '1')

  useEffect(() => {
    if (!dflightAutologinSupported) return
    void savedDflightUser().then(setSaved, () => setSaved(undefined))
  }, [])

  if (!dflightAutologinSupported || saved !== null || dismissed) return null
  return (
    <Banner
      tone="info"
      title="Entra in D-Flight senza digitare ogni volta"
      action={
        <>
          <Button size="sm" variant="primary" icon={KeyRound} onClick={() => navigate('impostazioni')}>
            Imposta l'accesso
          </Button>
          <Button
            size="sm"
            variant="ghost"
            icon={X}
            onClick={() => {
              localStorage.setItem(HINT_KEY, '1')
              setDismissed(true)
            }}
          >
            Non mostrare più
          </Button>
        </>
      }
    >
      Salva nome utente e password di D-Flight in Impostazioni: quando apri la mappa, Skyplan fa il login al posto tuo. Restano cifrati su
      questo {platform === 'android' ? 'telefono' : 'PC'}.
    </Banner>
  )
}
