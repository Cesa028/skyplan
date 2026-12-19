// Genera tutte le icone (sito, Android, Windows) da scripts/icon-source.png con ImageMagick (comando "magick").
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'

const SRC = 'scripts/icon-source.png'
const BG = '#303132' // colore medio dei bordi dell'immagine
const magick = (...args) => execFileSync('magick', args, { stdio: 'inherit' })

/** Quadrato con angoli arrotondati (raggio 22%), come le icone di iOS/HyperOS. */
const rounded = (out, size) => {
  const r = Math.round(size * 0.22)
  magick(SRC, '-resize', `${size}x${size}`,
    '(', '-size', `${size}x${size}`, 'xc:none', '-fill', 'white', '-draw', `roundrectangle 0,0 ${size - 1},${size - 1} ${r},${r}`, ')',
    '-alpha', 'off', '-compose', 'CopyOpacity', '-composite', out)
}
/** Cerchio pieno. */
const round = (out, size) => {
  const h = size / 2
  magick(SRC, '-resize', `${size}x${size}`,
    '(', '-size', `${size}x${size}`, 'xc:none', '-fill', 'white', '-draw', `circle ${h},${h} ${h},0`, ')',
    '-alpha', 'off', '-compose', 'CopyOpacity', '-composite', out)
}
/** Primo piano dell'icona adattiva Android: immagine sfumata ai bordi su fondo uniforme, con margine per la maschera. */
const adaptive = (out, size) => {
  const inner = Math.round(size / 1.32)
  magick('-size', `${size}x${size}`, `xc:${BG}`,
    '(', SRC, '-resize', `${inner}x${inner}`, '(', '-size', `${inner}x${inner}`, 'radial-gradient:white-black', '-level', '0%,55%', ')',
    '-alpha', 'off', '-compose', 'CopyOpacity', '-composite', ')',
    '-gravity', 'center', '-compose', 'over', '-composite', out)
}

rounded('public/icon-192.png', 192)
rounded('public/icon-512.png', 512)
rounded('public/favicon.png', 64)

const RES = 'android/app/src/main/res'
for (const [d, f] of Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
  const dir = `${RES}/mipmap-${d}`
  mkdirSync(dir, { recursive: true })
  rounded(`${dir}/ic_launcher.png`, 48 * f)
  round(`${dir}/ic_launcher_round.png`, 48 * f)
  adaptive(`${dir}/ic_launcher_foreground.png`, 108 * f)
}
rounded(`${RES}/drawable/splash_icon.png`, 288)

mkdirSync('src-tauri/icons', { recursive: true })
rounded('src-tauri/icons/icon.png', 512)
rounded('src-tauri/icons/32x32.png', 32)
rounded('src-tauri/icons/128x128.png', 128)
magick('src-tauri/icons/icon.png', '-define', 'icon:auto-resize=256,128,64,48,32,24,16', 'src-tauri/icons/icon.ico')
console.log('Icone generate: public/, android/app/src/main/res/, src-tauri/icons/')
