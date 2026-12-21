/**
 * Vetro liquido: per ogni elemento `.liquid` crea una mappa di rifrazione su misura (forma e angoli
 * dell'elemento) e un filtro SVG che piega lo sfondo solo in una fascia lungo il bordo, come una lente;
 * il centro resta pulito, così il testo si legge. Il filtro entra nel backdrop-filter (solo Chromium:
 * Android WebView, WebView2 di Windows, Chrome, Edge). Altrove resta il vetro sfocato normale.
 * Idea e parametri ispirati a liquid-glass-react di Max Rovensky (MIT).
 */

const BEZEL = 14 // larghezza della fascia che piega la luce, in px
const STRENGTH = 22 // spostamento massimo, in px
const NEUTRAL = 128
const SELECTOR = '.liquid:not(.liquid-flat)'

/** Mappa di spostamento (R = x, B = y) per un rettangolo arrotondato w×h con raggio r. Pura, testabile. */
export function displacementPixels(w: number, h: number, r: number): Uint8ClampedArray<ArrayBuffer> {
  const px = new Uint8ClampedArray(new ArrayBuffer(w * h * 4))
  const hw = w / 2
  const hh = h / 2
  const rad = Math.min(r, hw, hh)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      const dx = x + 0.5 - hw
      const dy = y + 0.5 - hh
      // distanza con segno dal bordo del rettangolo arrotondato (negativa dentro)
      const qx = Math.abs(dx) - (hw - rad)
      const qy = Math.abs(dy) - (hh - rad)
      const ox = Math.max(qx, 0)
      const oy = Math.max(qy, 0)
      const dist = Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - rad
      const depth = -dist
      let vx = 0
      let vy = 0
      if (depth >= 0 && depth < BEZEL) {
        // direzione verso l'esterno: nell'angolo è radiale, sui lati è perpendicolare al lato
        let nx: number
        let ny: number
        if (ox > 0 && oy > 0) {
          const l = Math.hypot(ox, oy)
          nx = (Math.sign(dx) * ox) / l
          ny = (Math.sign(dy) * oy) / l
        } else if (qx > qy) {
          nx = Math.sign(dx)
          ny = 0
        } else {
          nx = 0
          ny = Math.sign(dy)
        }
        const t = 1 - depth / BEZEL // 1 sul bordo, 0 alla fine della fascia
        const m = t * t // curva morbida come una lente convessa
        // si prende il colore più verso l'interno: il bordo ingrandisce e piega lo sfondo
        vx = -nx * m
        vy = -ny * m
      }
      px[i] = NEUTRAL + Math.round(vx * 127)
      px[i + 1] = NEUTRAL
      px[i + 2] = NEUTRAL + Math.round(vy * 127)
      px[i + 3] = 255
    }
  }
  return px
}

const SVG_NS = 'http://www.w3.org/2000/svg'
const cache = new Map<string, string>() // "w×h×r" → id del filtro
let defs: SVGDefsElement | null = null
let counter = 0

function ensureDefs(): SVGDefsElement {
  if (defs) return defs
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('width', '0')
  svg.setAttribute('height', '0')
  svg.setAttribute('aria-hidden', 'true')
  svg.style.position = 'absolute'
  defs = document.createElementNS(SVG_NS, 'defs')
  svg.appendChild(defs)
  document.body.appendChild(svg)
  return defs
}

function filterFor(w: number, h: number, r: number): string | null {
  const key = `${w}x${h}x${r}`
  const known = cache.get(key)
  if (known) return known
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.putImageData(new ImageData(displacementPixels(w, h, r), w, h), 0, 0)
  const id = `liquid-${++counter}`
  const f = document.createElementNS(SVG_NS, 'filter')
  f.setAttribute('id', id)
  f.setAttribute('x', '0')
  f.setAttribute('y', '0')
  f.setAttribute('width', String(w))
  f.setAttribute('height', String(h))
  f.setAttribute('filterUnits', 'userSpaceOnUse')
  f.setAttribute('color-interpolation-filters', 'sRGB')
  const img = document.createElementNS(SVG_NS, 'feImage')
  img.setAttribute('href', canvas.toDataURL('image/png'))
  img.setAttribute('x', '0')
  img.setAttribute('y', '0')
  img.setAttribute('width', String(w))
  img.setAttribute('height', String(h))
  img.setAttribute('result', 'map')
  const d = document.createElementNS(SVG_NS, 'feDisplacementMap')
  d.setAttribute('in', 'SourceGraphic')
  d.setAttribute('in2', 'map')
  d.setAttribute('scale', String(STRENGTH * 2))
  d.setAttribute('xChannelSelector', 'R')
  d.setAttribute('yChannelSelector', 'B')
  f.append(img, d)
  ensureDefs().appendChild(f)
  cache.set(key, id)
  return id
}

function apply(el: HTMLElement) {
  const w = Math.round(el.offsetWidth)
  const h = Math.round(el.offsetHeight)
  if (w < 8 || h < 8 || w * h > 1_500_000) return
  const r = Math.round(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0)
  const id = filterFor(w, h, r)
  if (id) el.style.setProperty('--liquid-filter', `url(#${id})`)
}

/** Avvia il vetro liquido su tutti gli elementi `.liquid` (anche quelli che compaiono dopo). */
export function startLiquidGlass(): void {
  const ua = navigator.userAgent
  const chromium = /Chrome\/|Chromium\//.test(ua) && !/Firefox\//.test(ua)
  if (!chromium || !CSS.supports('backdrop-filter', 'url(#a)')) return
  // Chi ha chiesto meno trasparenza nelle impostazioni del sistema vede il vetro opaco, senza lente
  if (window.matchMedia('(prefers-reduced-transparency: reduce)').matches) return
  document.documentElement.classList.add('liquid-ok')
  const seen = new WeakSet<Element>()
  const ro = new ResizeObserver((entries) => entries.forEach((e) => apply(e.target as HTMLElement)))
  const watch = (el: HTMLElement) => {
    if (seen.has(el)) return
    seen.add(el)
    ro.observe(el)
  }
  const scan = (root: Element | Document) => {
    if (root instanceof HTMLElement && root.matches(SELECTOR)) watch(root)
    root.querySelectorAll<HTMLElement>(SELECTOR).forEach(watch)
  }
  scan(document)
  new MutationObserver((list) => {
    for (const m of list) m.addedNodes.forEach((n) => n instanceof HTMLElement && scan(n))
  }).observe(document.body, { childList: true, subtree: true })
}
