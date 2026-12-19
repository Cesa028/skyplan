/** Apre un link nel browser di sistema (D-Flight, fonti, licenze), in tutte le app. */
import { platform } from './platform'

export async function openExternal(url: string): Promise<void> {
  if (!/^https:\/\//.test(url)) return
  if (platform === 'android') {
    const { Browser } = await import('@capacitor/browser')
    await Browser.open({ url })
  } else if (platform === 'windows') {
    const { openUrl } = await import('@tauri-apps/plugin-opener')
    await openUrl(url)
  } else window.open(url, '_blank', 'noopener,noreferrer')
}

/** Nelle app native, i link con target="_blank" vengono aperti nel browser di sistema. */
export function routeExternalLinks(): void {
  if (platform === 'web') return
  document.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement | null)?.closest?.('a[target="_blank"]') as HTMLAnchorElement | null
    if (!a) return
    e.preventDefault()
    void openExternal(a.href)
  })
}
