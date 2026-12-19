/**
 * Sincronizzazione con Google Drive: scarica la copia remota, la unisce a quella locale
 * (vedi sync.ts), salva il risultato sul dispositivo e su Drive.
 */
import * as drive from './api/drive'
import { AuthRequiredError, type AuthProvider, type GoogleAccount } from './auth/types'
import * as db from './db'
import { emptyDoc, mergeDocs, sameContent } from './sync'

export type SyncStatus = 'unavailable' | 'signed-out' | 'idle' | 'syncing' | 'error' | 'auth-required'

export interface SyncState {
  status: SyncStatus
  account: GoogleAccount | null
  lastSyncAt: number | null
  error: string | null
}

export interface SyncDeps {
  auth: AuthProvider | null
  drive: Pick<typeof drive, 'findSyncFile' | 'downloadSyncDoc' | 'createSyncFile' | 'updateSyncFile' | 'deleteSyncFile'>
  /** chiamata quando la sincronizzazione ha cambiato i dati locali (l'app li ricarica) */
  onLocalDataChanged: () => void
}

const META_ACCOUNT = 'google-account'
const META_LAST = 'last-sync'
const META_FILE = 'drive-file-id'
const DEBOUNCE_MS = 4000

export class SyncService {
  private state: SyncState = { status: 'unavailable', account: null, lastSyncAt: null, error: null }
  private subs = new Set<(s: SyncState) => void>()
  private running: Promise<void> | null = null
  private again = false
  private timer: ReturnType<typeof setTimeout> | null = null
  private deps: SyncDeps

  constructor(deps: SyncDeps) {
    this.deps = deps
  }

  get current(): SyncState {
    return this.state
  }

  subscribe(fn: (s: SyncState) => void): () => void {
    this.subs.add(fn)
    fn(this.state)
    return () => this.subs.delete(fn)
  }

  private set(patch: Partial<SyncState>) {
    this.state = { ...this.state, ...patch }
    this.subs.forEach((fn) => fn(this.state))
  }

  /** Da chiamare all'avvio: ripristina l'account salvato e sincronizza. */
  async start(): Promise<void> {
    if (!this.deps.auth) return this.set({ status: 'unavailable' })
    const account = (await db.getMeta<GoogleAccount>(META_ACCOUNT)) ?? null
    const lastSyncAt = (await db.getMeta<number>(META_LAST)) ?? null
    this.set({ account, lastSyncAt, status: account ? 'idle' : 'signed-out' })
    db.onLocalChange(() => this.schedule())
    if (account) void this.syncNow()
  }

  async signIn(): Promise<void> {
    if (!this.deps.auth) throw new Error('La sincronizzazione è disponibile solo nelle app Windows e Android.')
    const account = await this.deps.auth.signIn()
    await db.setMeta(META_ACCOUNT, account)
    this.set({ account, status: 'idle', error: null })
    await this.syncNow()
    // L'accesso è andato a buon fine, ma se la prima sincronizzazione fallisce lo si dice (niente "dati sincronizzati" falso)
    if (this.state.status === 'auth-required' || this.state.status === 'error') throw new Error(this.state.error ?? 'Sincronizzazione non riuscita.')
  }

  cancelSignIn(): void {
    this.deps.auth?.cancelSignIn?.()
  }

  get canCancelSignIn(): boolean {
    return Boolean(this.deps.auth?.cancelSignIn)
  }

  /** Esce dall'account. Con deleteRemote cancella anche la copia su Google Drive. */
  async signOut(deleteRemote = false): Promise<void> {
    const auth = this.deps.auth
    if (!auth) return
    if (deleteRemote) {
      const token = await auth.accessToken()
      const id = (await db.getMeta<string>(META_FILE)) ?? (await this.deps.drive.findSyncFile(token))
      if (id) await this.deps.drive.deleteSyncFile(token, id).catch((e) => {
        if (!(e instanceof drive.DriveNotFoundError)) throw e
      })
    }
    await auth.signOut()
    await Promise.all([db.deleteMeta(META_ACCOUNT), db.deleteMeta(META_LAST), db.deleteMeta(META_FILE)])
    this.set({ status: 'signed-out', account: null, lastSyncAt: null, error: null })
  }

  /** Sincronizzazione ritardata di qualche secondo: raggruppa più modifiche ravvicinate. */
  schedule(): void {
    if (!this.state.account) return
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => void this.syncNow(), DEBOUNCE_MS)
  }

  /** Sincronizza adesso. Se una sincronizzazione è già in corso, ne accoda un'altra. */
  syncNow(): Promise<void> {
    if (!this.state.account || !this.deps.auth) return Promise.resolve()
    if (this.running) {
      this.again = true
      return this.running
    }
    this.running = this.run().finally(() => {
      this.running = null
      if (this.again) {
        this.again = false
        void this.syncNow()
      }
    })
    return this.running
  }

  private async run(): Promise<void> {
    this.set({ status: 'syncing', error: null })
    try {
      const token = await this.deps.auth!.accessToken()
      await this.exchange(token, true)
      const now = Date.now()
      await db.setMeta(META_LAST, now)
      this.set({ status: 'idle', lastSyncAt: now })
    } catch (e) {
      if (e instanceof AuthRequiredError || e instanceof drive.DriveAuthError)
        return this.set({ status: 'auth-required', error: `Accesso a Google scaduto: accedi di nuovo per sincronizzare.${e.message ? ` (${e.message})` : ''}` })
      this.set({ status: 'error', error: (e as Error).message })
    }
  }

  private async exchange(token: string, retry: boolean): Promise<void> {
    const d = this.deps.drive
    let fileId = (await db.getMeta<string>(META_FILE)) ?? (await d.findSyncFile(token))
    try {
      const remote = fileId ? await d.downloadSyncDoc(token, fileId) : emptyDoc()
      const local = await db.readSyncDoc()
      const merged = mergeDocs(local, remote)
      if (!sameContent(merged, local)) {
        await db.writeSyncDoc(merged)
        this.deps.onLocalDataChanged()
      }
      if (!fileId) fileId = await d.createSyncFile(token, merged)
      else if (!sameContent(merged, remote)) await d.updateSyncFile(token, fileId, merged)
      await db.setMeta(META_FILE, fileId)
    } catch (e) {
      // Il file è stato cancellato da un altro dispositivo: si ricrea una volta
      if (e instanceof drive.DriveNotFoundError && retry) {
        await db.deleteMeta(META_FILE)
        return this.exchange(token, false)
      }
      throw e
    }
  }
}
