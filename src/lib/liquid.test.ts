import { describe, expect, it } from 'vitest'
import { displacementPixels } from './liquid'

const at = (px: Uint8ClampedArray, w: number, x: number, y: number) => [px[(y * w + x) * 4], px[(y * w + x) * 4 + 2]]

describe('mappa di rifrazione del vetro liquido', () => {
  const w = 200
  const h = 60
  const px = displacementPixels(w, h, 30)
  it('al centro non sposta niente: il testo resta pulito', () => expect(at(px, w, 100, 30)).toEqual([128, 128]))
  it('oltre la fascia del bordo non sposta niente', () => expect(at(px, w, 31, 30)[0]).toBe(128))
  it('vicino al bordo alto sposta verso il basso', () => {
    const [r, b] = at(px, w, 100, 1)
    expect(r).toBe(128)
    expect(b).toBeGreaterThan(200)
  })
  it('vicino al bordo destro sposta verso sinistra', () => {
    const [r] = at(px, w, 198, 30)
    expect(r).toBeLessThan(60)
  })
  it('fuori dagli angoli arrotondati è neutro', () => expect(at(px, w, 0, 0)).toEqual([128, 128]))
})
