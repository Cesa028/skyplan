/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** ID client OAuth di tipo "Applicazione web" (serve all'accesso Google su Android) */
  readonly VITE_GOOGLE_WEB_CLIENT_ID?: string
}
