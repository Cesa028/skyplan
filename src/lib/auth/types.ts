export interface GoogleAccount {
  email: string
  name: string
}

/** Accesso con Google: ogni app (Android, Windows) ha la sua implementazione. */
export interface AuthProvider {
  /** Apre l'accesso con Google (scelta dell'account e consenso al permesso Drive dell'app). */
  signIn(): Promise<GoogleAccount>
  /** Token di accesso valido per Drive; lancia AuthRequiredError se serve accedere di nuovo. */
  accessToken(): Promise<string>
  signOut(): Promise<void>
  /** interrompe un accesso in corso (Windows: l'utente non completa l'accesso nel browser) */
  cancelSignIn?(): void
}

export class AuthRequiredError extends Error {
  constructor(message = 'Accesso a Google scaduto: accedi di nuovo.') {
    super(message)
  }
}

/** Unico permesso richiesto: la cartella nascosta dell'app su Google Drive. */
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata'
