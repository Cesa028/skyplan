/**
 * Aggiornamenti delle app (Windows e Android), come in Cassaforte: a ogni apertura legge l'ultima release
 * su GitHub, avvisa con una notifica (una volta per versione) e con il pulsante "Aggiorna".
 * Il download e la verifica (indirizzo esatto, dimensione, impronta SHA-256) li fa il codice nativo,
 * che ricostruisce da sé l'indirizzo del file: qui si decide solo se c'è una versione più nuova.
 * La richiesta a GitHub non contiene dati dell'utente.
 */
import { useSyncExternalStore } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { registerPlugin } from '@capacitor/core'
import { platform } from './platform'
import { APP_VERSION } from './version'

export const UPDATE_REPOS = { windows: 'Cesa028/skyplan', android: 'Cesa028/skyplan-android' } as const
type AppPlatform = keyof typeof UPDATE_REPOS

export interface AppUpdate {
  version: string
  size: number
  sha256: string
  notesUrl: string
}

const VERSION = /^v?(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/
const DIGEST = /^sha256:([0-9a-f]{64})$/
const MAX_SIZE = 300 * 1024 * 1024

export const parseVersion = (v: unknown): number[] | null => {
  const m = VERSION.exec(String(v ?? '').trim())
  return m ? m.slice(1).map(Number) : null
}
const newer = (a: number[], b: number[]) => {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i]
  return false
}
export const assetName = (p: AppPlatform, v: string) => (p === 'windows' ? `Skyplan-Setup-${v}.exe` : `Skyplan-${v}.apk`)

/** Dal JSON della release ricava l'aggiornamento, oppure null se non è più nuova. Modulo puro. */
export function pickUpdate(doc: unknown, current: string, p: AppPlatform): AppUpdate | null {
  if (!doc || typeof doc !== 'object') throw new Error('Risposta di GitHub non valida.')
  const d = doc as Record<string, unknown>
  if (d.draft || d.prerelease) return null
  const tag = String(d.tag_name ?? '')
  const nv = parseVersion(tag)
  const cv = parseVersion(current)
  if (!nv || !cv) throw new Error('Numero di versione non riconosciuto.')
  if (!newer(nv, cv)) return null
  const version = nv.join('.')
  const name = assetName(p, version)
  const expected = `https://github.com/${UPDATE_REPOS[p]}/releases/download/${tag}/${name}`
  const assets = Array.isArray(d.assets) ? (d.assets as Record<string, unknown>[]) : []
  const a = assets.find((x) => x && x.name === name)
  if (!a) throw new Error('La nuova versione non ha ancora il file per questo dispositivo.')
  const m = DIGEST.exec(String(a.digest ?? ''))
  const size = a.size
  if (a.browser_download_url !== expected || tag !== `v${version}` || typeof size !== 'number' || size <= 0 || size > MAX_SIZE || !m)
    throw new Error('La release non contiene un file verificabile: scaricalo dalla pagina del progetto.')
  const html = typeof d.html_url === 'string' && d.html_url.startsWith(`https://github.com/${UPDATE_REPOS[p]}/`) ? d.html_url : `https://github.com/${UPDATE_REPOS[p]}/releases/latest`
  return { version, size, sha256: m[1], notesUrl: html }
}

// ---------- Stato condiviso (controllo all'avvio, pulsante in Impostazioni e avviso in Pianifica) ----------

export type UpdateState =
  | { kind: 'idle' | 'checking' | 'none' }
  | { kind: 'available'; update: AppUpdate }
  | { kind: 'installing'; update: AppUpdate }
  | { kind: 'error'; message: string; update?: AppUpdate }

let state: UpdateState = { kind: 'idle' }
const listeners = new Set<() => void>()
const set = (s: UpdateState) => {
  state = s
  listeners.forEach((l) => l())
}
export const useUpdateState = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )

export const updatesSupported = platform === 'windows' || platform === 'android'

interface UpdaterPlugin {
  install(o: { version: string; size: number; sha256: string }): Promise<void>
}
const androidUpdater = registerPlugin<UpdaterPlugin>('Updater')

const NOTIFIED = 'skyplan-update-notified'

async function notify(version: string) {
  if (localStorage.getItem(NOTIFIED) === version) return
  const title = 'Aggiornamento disponibile'
  const body = `È disponibile Skyplan ${version}: apri le Impostazioni e tocca "Aggiorna".`
  if (platform === 'windows') await invoke('show_notification', { title, body })
  else {
    const { LocalNotifications } = await import('@capacitor/local-notifications')
    if ((await LocalNotifications.checkPermissions()).display !== 'granted') return
    await LocalNotifications.schedule({ notifications: [{ id: 200, title, body, schedule: { at: new Date(Date.now() + 1000) } }] })
  }
  localStorage.setItem(NOTIFIED, version)
}

/** Controlla se c'è una versione nuova. `silent`: all'avvio, senza mostrare errori di rete. */
export async function checkForUpdate(silent = false): Promise<void> {
  if (!updatesSupported || state.kind === 'checking' || state.kind === 'installing') return
  const p = platform as AppPlatform
  set({ kind: 'checking' })
  try {
    const res = await fetch(`https://api.github.com/repos/${UPDATE_REPOS[p]}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      credentials: 'omit',
    })
    if (res.status === 404) return set({ kind: 'none' })
    if (!res.ok) throw new Error(`GitHub ha risposto con un errore (${res.status}). Riprova più tardi.`)
    const update = pickUpdate(await res.json(), APP_VERSION, p)
    set(update ? { kind: 'available', update } : { kind: 'none' })
    if (update) void notify(update.version).catch(() => undefined)
  } catch (e) {
    const message = e instanceof TypeError ? 'Non riesco a contattare GitHub. Controlla la connessione a Internet.' : (e as Error).message
    set(silent ? { kind: 'idle' } : { kind: 'error', message })
  }
}

// ---------- Controlli automatici ----------
// Su Android l'app resta in memoria: riaprirla dalla home non la riavvia, quindi non basta controllare
// all'avvio. Si controlla anche quando torna in primo piano (al massimo ogni 10 minuti) e, se il primo
// controllo fallisce (rete non ancora pronta), si riprova poco dopo.
const RECHECK_MS = 10 * 60 * 1000
const RETRY_MS = 30 * 1000
let lastCheck = 0
let started = false

async function autoCheck() {
  if (state.kind === 'available' || state.kind === 'installing') return
  lastCheck = Date.now()
  await checkForUpdate(true)
}

/** Avvia i controlli automatici (una volta sola, dopo lo sblocco dell'app). */
export function startUpdateChecks(): void {
  if (!updatesSupported || started) return
  started = true
  void autoCheck().then(() => {
    if (state.kind === 'idle') window.setTimeout(() => void autoCheck(), RETRY_MS)
  })
  document.addEventListener('visibilitychange', () => {
    // Se l'ultimo controllo non è riuscito (state idle) si riprova subito, altrimenti ogni 10 minuti
    if (document.visibilityState === 'visible' && (state.kind === 'idle' || Date.now() - lastCheck > RECHECK_MS)) void autoCheck()
  })
}

/** Scarica, verifica e installa. Su Windows l'app si chiude e si riapre aggiornata; su Android parte l'installazione di sistema. */
export async function installUpdate(update: AppUpdate): Promise<void> {
  set({ kind: 'installing', update })
  try {
    const args = { version: update.version, size: update.size, sha256: update.sha256 }
    if (platform === 'windows') await invoke('install_update', args)
    else await androidUpdater.install(args)
    if (platform === 'android') set({ kind: 'available', update })
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    set({ kind: 'error', message: msg || "Aggiornamento non riuscito. Riprova.", update })
  }
}
