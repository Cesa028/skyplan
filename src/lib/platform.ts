/** Su quale app sta girando il codice: Android (Capacitor), Windows (Tauri) o browser (solo sviluppo). */
import { Capacitor } from '@capacitor/core'

export type Platform = 'android' | 'windows' | 'web'

export const platform: Platform =
  Capacitor.getPlatform() === 'android'
    ? 'android'
    : typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
      ? 'windows'
      : 'web'

export const isNative = platform !== 'web'
