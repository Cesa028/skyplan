/** Limiti della versione web: le funzioni complete si sbloccano installando l'app per Windows. */
import { platform } from './platform'

export const isLimited = platform === 'web'

/** Giorni di previsione disponibili nel browser (oggi e domani). */
export const WEB_FORECAST_DAYS = 2

export const DOWNLOAD_URL = 'https://github.com/Cesa028/skyplan/releases/latest'

export const LOCKED_MESSAGE = "Disponibile nell'app: installala per sbloccare tutte le funzioni."
