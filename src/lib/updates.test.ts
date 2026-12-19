import { describe, expect, it } from 'vitest'
import { pickUpdate } from './updates'

const sha = 'a'.repeat(64)
const release = (tag: string, name: string, extra: Record<string, unknown> = {}) => ({
  tag_name: tag,
  html_url: 'https://github.com/Cesa028/skyplan/releases/tag/' + tag,
  assets: [{ name, size: 1000, digest: `sha256:${sha}`, browser_download_url: `https://github.com/Cesa028/skyplan/releases/download/${tag}/${name}`, ...extra }],
})

describe('aggiornamenti', () => {
  it('trova la versione più nuova con il file giusto', () => {
    expect(pickUpdate(release('v1.3.0', 'Skyplan-Setup-1.3.0.exe'), '1.2.0', 'windows')).toMatchObject({ version: '1.3.0', size: 1000, sha256: sha })
  })
  it('niente se la versione è uguale o più vecchia', () => {
    expect(pickUpdate(release('v1.2.0', 'Skyplan-Setup-1.2.0.exe'), '1.2.0', 'windows')).toBeNull()
    expect(pickUpdate(release('v1.1.9', 'Skyplan-Setup-1.1.9.exe'), '1.2.0', 'windows')).toBeNull()
  })
  it('rifiuta file con indirizzo diverso o senza impronta', () => {
    expect(() => pickUpdate(release('v1.3.0', 'Skyplan-Setup-1.3.0.exe', { browser_download_url: 'https://evil.example/x.exe' }), '1.2.0', 'windows')).toThrow()
    expect(() => pickUpdate(release('v1.3.0', 'Skyplan-Setup-1.3.0.exe', { digest: '' }), '1.2.0', 'windows')).toThrow()
  })
  it('Android cerca l\'APK nella sua repo', () => {
    const doc = {
      tag_name: 'v1.3.0',
      assets: [{ name: 'Skyplan-1.3.0.apk', size: 5, digest: `sha256:${sha}`, browser_download_url: 'https://github.com/Cesa028/skyplan-android/releases/download/v1.3.0/Skyplan-1.3.0.apk' }],
    }
    expect(pickUpdate(doc, '1.2.0', 'android')?.version).toBe('1.3.0')
  })
})
