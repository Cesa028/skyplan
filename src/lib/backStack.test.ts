import { describe, expect, it } from 'vitest'
import { handleBack, pushBack } from './backStack'

// Nei test non c'è il browser: basta un finto location.hash
const loc = { hash: '' }
Object.defineProperty(globalThis, 'location', { value: loc, configurable: true })

describe('indietro di Android', () => {
  it('chiude prima la finestra più recente, poi torna a Pianifica, poi lascia uscire', () => {
    const closed: string[] = []
    pushBack(() => closed.push('volo'))
    const remove = pushBack(() => closed.push('drone'))
    remove() // finestra già chiusa con la X: non va richiusa
    pushBack(() => closed.push('luogo'))
    location.hash = '/logbook'
    expect(handleBack()).toBe(true)
    expect(handleBack()).toBe(true)
    expect(closed).toEqual(['luogo', 'volo'])
    expect(handleBack()).toBe(true)
    expect(loc.hash).toBe('/pianifica')
    expect(handleBack()).toBe(false)
  })
})
