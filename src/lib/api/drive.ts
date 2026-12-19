/**
 * Google Drive, cartella nascosta dell'app (appDataFolder, permesso drive.appdata):
 * Skyplan vede solo il proprio file, non il resto del Drive dell'utente.
 */
import { SYNC_FILE_NAME, parseSyncDoc, type SyncDoc } from '../sync'

const FILES = 'https://www.googleapis.com/drive/v3/files'
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files'

export class DriveAuthError extends Error {}
export class DriveNotFoundError extends Error {}

/** Dettagli utili a capire un 401 (nessun segreto: solo permessi e scadenza del token, come li riporta Google). */
async function describeToken(token: string, res: Response): Promise<string> {
  const parts: string[] = []
  try {
    const body = (await res.clone().json()) as { error?: { message?: string; status?: string } }
    if (body.error) parts.push(`${body.error.status ?? ''} ${body.error.message ?? ''}`.trim())
  } catch {
    /* corpo non leggibile */
  }
  try {
    const r = await fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(token)}`)
    const t = (await r.json()) as { scope?: string; expires_in?: string; error_description?: string; aud?: string }
    if (t.error_description) parts.push(`token: ${t.error_description}`)
    else parts.push(`permessi: ${(t.scope ?? '').replace(/https:\/\/www\.googleapis\.com\/auth\//g, '')}; scade tra ${t.expires_in}s; client ${(t.aud ?? '').slice(0, 12)}`)
  } catch {
    /* tokeninfo non raggiungibile */
  }
  return parts.join(' | ')
}

async function call(token: string, url: string, init: RequestInit = {}): Promise<Response> {
  let res: Response
  try {
    res = await fetch(url, { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}` } })
  } catch {
    throw new Error('Impossibile raggiungere Google Drive. Controlla la connessione.')
  }
  if (res.status === 401) throw new DriveAuthError(`Google Drive ha rifiutato il token (401). ${await describeToken(token, res)}`.trim())
  if (res.status === 404) throw new DriveNotFoundError('File di sincronizzazione non trovato su Drive.')
  if (res.status === 403) throw new Error('Google Drive ha rifiutato la richiesta (permesso mancante o limite raggiunto).')
  if (!res.ok) throw new Error(`Google Drive ha risposto con un errore (codice ${res.status}).`)
  return res
}

export async function findSyncFile(token: string): Promise<string | null> {
  const q = new URLSearchParams({
    spaces: 'appDataFolder',
    q: `name = '${SYNC_FILE_NAME}' and trashed = false`,
    fields: 'files(id,modifiedTime)',
    orderBy: 'modifiedTime desc',
    pageSize: '1',
  })
  const json = (await (await call(token, `${FILES}?${q}`)).json()) as { files?: { id: string }[] }
  return json.files?.[0]?.id ?? null
}

export async function downloadSyncDoc(token: string, fileId: string): Promise<SyncDoc> {
  const res = await call(token, `${FILES}/${encodeURIComponent(fileId)}?alt=media`)
  return parseSyncDoc(await res.json())
}

export async function createSyncFile(token: string, doc: SyncDoc): Promise<string> {
  const boundary = `skyplan${Date.now()}`
  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
    JSON.stringify({ name: SYNC_FILE_NAME, parents: ['appDataFolder'], mimeType: 'application/json' }) +
    `\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n` +
    JSON.stringify(doc) +
    `\r\n--${boundary}--`
  const res = await call(token, `${UPLOAD}?uploadType=multipart&fields=id`, {
    method: 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body,
  })
  return ((await res.json()) as { id: string }).id
}

export async function updateSyncFile(token: string, fileId: string, doc: SyncDoc): Promise<void> {
  await call(token, `${UPLOAD}/${encodeURIComponent(fileId)}?uploadType=media`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(doc),
  })
}

export async function deleteSyncFile(token: string, fileId: string): Promise<void> {
  await call(token, `${FILES}/${encodeURIComponent(fileId)}`, { method: 'DELETE' })
}
