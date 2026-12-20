/**
 * Gesto / tasto "indietro" di Android.
 * Le finestre aperte si registrano qui: "indietro" chiude la più recente.
 * Senza finestre aperte si torna a Pianifica; da Pianifica l'app esce (lo decide Android).
 */
const stack: Array<() => void> = []

export function pushBack(close: () => void): () => void {
  stack.push(close)
  return () => {
    const i = stack.lastIndexOf(close)
    if (i >= 0) stack.splice(i, 1)
  }
}

/** Chiamata da MainActivity: true se l'app ha gestito "indietro". */
export function handleBack(): boolean {
  const close = stack.pop()
  if (close) {
    close()
    return true
  }
  const route = location.hash.replace(/^#?\/?/, '')
  if (route && route !== 'pianifica') {
    location.hash = '/pianifica'
    return true
  }
  return false
}

declare global {
  interface Window {
    __skyplanBack?: () => boolean
  }
}
if (typeof window !== 'undefined') window.__skyplanBack = handleBack
