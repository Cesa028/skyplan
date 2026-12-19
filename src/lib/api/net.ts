import { readCache, writeCache } from '../db'

/** Errore di rete con un messaggio già comprensibile per l'utente. */
export class NetError extends Error {}

const TIMEOUT_MS = 12_000

export async function fetchJson(url: string, signal?: AbortSignal): Promise<unknown> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false)
    throw new NetError('Sei offline: nessuna connessione a Internet.')
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(new DOMException('timeout', 'TimeoutError')), TIMEOUT_MS)
  signal?.addEventListener('abort', () => ctrl.abort(signal.reason), { once: true })
  try {
    const res = await fetch(url, { signal: ctrl.signal })
    if (!res.ok) throw new NetError(`Il servizio ha risposto con un errore (codice ${res.status}). Riprova tra poco.`)
    return await res.json()
  } catch (e) {
    if (e instanceof NetError) throw e
    if (signal?.aborted) throw e
    if (ctrl.signal.aborted) throw new NetError('Il servizio non ha risposto in tempo. Riprova tra poco.')
    throw new NetError('Impossibile raggiungere il servizio. Controlla la connessione.')
  } finally {
    clearTimeout(timer)
  }
}

export interface Fetched<T> {
  data: T
  /** quando il dato è stato scaricato (ms) */
  savedAt: number
  /** true se la rete non ha risposto e si sta mostrando l'ultimo dato salvato */
  stale: boolean
  /** motivo per cui il dato non è aggiornato */
  error?: string
}

/** Scarica e salva; se la rete fallisce, restituisce l'ultimo dato salvato con la sua ora. */
export async function withCache<T>(key: string, load: () => Promise<T>): Promise<Fetched<T>> {
  try {
    const data = await load()
    const entry = await writeCache(key, data)
    return { data, savedAt: entry.savedAt, stale: false }
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') throw e
    const message = e instanceof NetError ? e.message : 'Risposta del servizio non valida.'
    const cached = await readCache<T>(key)
    if (cached) return { data: cached.data, savedAt: cached.savedAt, stale: true, error: message }
    throw new NetError(message)
  }
}
