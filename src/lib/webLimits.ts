/** Limiti della versione web: le funzioni complete si sbloccano installando l'app (Windows o Android). */
import { platform } from './platform'

export const isLimited = platform === 'web'

/** Giorni di previsione disponibili nel browser (oggi e domani). */
export const WEB_FORECAST_DAYS = 2

export const DOWNLOAD_URLS = {
  windows: 'https://github.com/Cesa028/skyplan/releases/latest',
  android: 'https://github.com/Cesa028/skyplan-android/releases/latest',
} as const

/** Su quale dispositivo è aperto il sito: decide quale app proporre. 'other' = Mac, iPhone, Linux... */
export function visitorDevice(ua = navigator.userAgent): 'windows' | 'android' | 'other' {
  if (/android/i.test(ua)) return 'android'
  if (/windows/i.test(ua)) return 'windows'
  return 'other'
}

export const LOCKED_MESSAGE = "Disponibile nell'app: installala per sbloccare tutte le funzioni."
