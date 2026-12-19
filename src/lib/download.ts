/** Salva un file creato dall'app (CSV, backup). Nessun dato passa da un server. */
import { platform } from './platform'

/**
 * Android: scrive il file e apre la condivisione (Drive, email, File…).
 * Windows e browser: scarica il file nella cartella Download.
 * Restituisce una frase da mostrare all'utente.
 */
export async function saveFile(name: string, content: string, mime: string): Promise<string> {
  if (platform === 'android') {
    const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem')
    const { Share } = await import('@capacitor/share')
    const written = await Filesystem.writeFile({ path: name, data: content, directory: Directory.Cache, encoding: Encoding.UTF8 })
    await Share.share({ title: name, files: [written.uri], dialogTitle: 'Salva o invia il file' }).catch((e: Error) => {
      if (!/cancel/i.test(e.message)) throw e
    })
    return `File pronto: ${name}`
  }
  const url = URL.createObjectURL(new Blob([content], { type: mime }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return `Salvato nella cartella Download: ${name}`
}

/** Apre la scelta di un file e ne restituisce il testo, oppure null se l'utente annulla. */
export function pickTextFile(accept: string): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = accept
    input.onchange = () => {
      const file = input.files?.[0]
      if (!file) return resolve(null)
      if (file.size > 5_000_000) return reject(new Error('File troppo grande (massimo 5 MB).'))
      file.text().then(resolve, () => reject(new Error('Impossibile leggere il file.')))
    }
    input.addEventListener('cancel', () => resolve(null))
    input.click()
  })
}
