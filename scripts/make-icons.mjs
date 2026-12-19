// Genera le icone (favicon, Android, Windows .ico) senza dipendenze: disegno vettoriale via SDF + encoder PNG con zlib.
import { mkdirSync, writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const BG = [11, 18, 32]
const FG = [56, 189, 248]

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc32 = (buf) => {
  let c = 0xffffffff
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}
const encodePng = (size, rgba) => {
  const raw = Buffer.alloc((size * 4 + 1) * size)
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ])
}

// Distanze con segno nello spazio 0..64 (come favicon.svg)
const sdRoundRect = (x, y, cx, cy, hw, hh, r) => {
  const qx = Math.abs(x - cx) - hw + r, qy = Math.abs(y - cy) - hh + r
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r
}
const sdSegment = (x, y, ax, ay, bx, by) => {
  const px = x - ax, py = y - ay, dx = bx - ax, dy = by - ay
  const h = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy)))
  return Math.hypot(px - dx * h, py - dy * h)
}
const drone = (x, y) => {
  const stroke = 1.75
  let d = Math.min(sdSegment(x, y, 20, 20, 44, 44), sdSegment(x, y, 44, 20, 20, 44)) - stroke
  for (const [cx, cy] of [[18, 18], [46, 18], [18, 46], [46, 46]])
    d = Math.min(d, Math.abs(Math.hypot(x - cx, y - cy) - 8) - stroke)
  return Math.min(d, sdRoundRect(x, y, 32, 32, 7, 7, 4))
}

const render = (size, { rounded, scale, transparent = false }) => {
  const buf = Buffer.alloc(size * size * 4)
  const k = 64 / size
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const x = (px + 0.5) * k, y = (py + 0.5) * k
    const bgD = rounded ? sdRoundRect(x, y, 32, 32, 32, 32, 14) : -1
    const bgA = Math.max(0, Math.min(1, 0.5 - bgD / k))
    const lx = 32 + (x - 32) / scale, ly = 32 + (y - 32) / scale
    const fgA = Math.max(0, Math.min(1, 0.5 - drone(lx, ly) * scale / k))
    const i = (py * size + px) * 4
    for (let c = 0; c < 3; c++) buf[i + c] = Math.round(BG[c] * (1 - fgA) + FG[c] * fgA)
    buf[i + 3] = transparent ? Math.round(255 * fgA) : Math.round(255 * Math.max(bgA, 0))
    if (transparent) for (let c = 0; c < 3; c++) buf[i + c] = FG[c]
  }
  return encodePng(size, buf)
}

const out = (path, size, opts) => writeFileSync(path, render(size, opts))
out('public/icon-192.png', 192, { rounded: true, scale: 1 })
out('public/icon-512.png', 512, { rounded: true, scale: 1 })

// Android: icona classica, rotonda e adattiva (primo piano trasparente su sfondo #0b1220)
const RES = 'android/app/src/main/res'
const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 }
for (const [d, f] of Object.entries(DENSITIES)) {
  const dir = `${RES}/mipmap-${d}`
  mkdirSync(dir, { recursive: true })
  out(`${dir}/ic_launcher.png`, 48 * f, { rounded: true, scale: 0.9 })
  out(`${dir}/ic_launcher_round.png`, 48 * f, { rounded: true, scale: 0.8 })
  out(`${dir}/ic_launcher_foreground.png`, 108 * f, { rounded: false, scale: 0.55, transparent: true })
}
out(`${RES}/drawable/splash_icon.png`, 288, { rounded: true, scale: 1 })

// Windows: .ico con più risoluzioni (immagini PNG dentro il contenitore ICO)
const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256]
const pngs = ICO_SIZES.map((sz) => render(sz, { rounded: true, scale: 1 }))
const header = Buffer.alloc(6 + 16 * pngs.length)
header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(pngs.length, 4)
let offset = header.length
pngs.forEach((png, i) => {
  const e = 6 + 16 * i, sz = ICO_SIZES[i]
  header[e] = sz === 256 ? 0 : sz; header[e + 1] = sz === 256 ? 0 : sz
  header.writeUInt16LE(1, e + 4); header.writeUInt16LE(32, e + 6)
  header.writeUInt32LE(png.length, e + 8); header.writeUInt32LE(offset, e + 12)
  offset += png.length
})
mkdirSync('src-tauri/icons', { recursive: true })
const ico = Buffer.concat([header, ...pngs])
writeFileSync('src-tauri/icons/icon.ico', ico)
out('src-tauri/icons/icon.png', 512, { rounded: true, scale: 1 })
out('src-tauri/icons/32x32.png', 32, { rounded: true, scale: 1 })
out('src-tauri/icons/128x128.png', 128, { rounded: true, scale: 1 })
console.log('Icone generate: public/, android/app/src/main/res/, src-tauri/icons/')
