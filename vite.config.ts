/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { createHash } from 'node:crypto'

// Lo stesso codice web viene impacchettato da Capacitor (Android) e da Tauri (Windows).
const webCsp = (inlineHashes: string[]) => [
  "default-src 'self'",
  `script-src 'self' ${inlineHashes.join(' ')}`.trim(),
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "connect-src 'self' https://api.open-meteo.com https://geocoding-api.open-meteo.com https://photon.komoot.io https://services.swpc.noaa.gov",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ')

/** Hash degli script in linea dell'HTML (es. il tema impostato prima del caricamento), ammessi dalla CSP. */
const inlineScriptHashes = (html: string) =>
  [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`)

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    tailwindcss(),
    // Sito su GitHub Pages: politica di sicurezza dei contenuti nel <head> (le app hanno la loro)
    {
      name: 'skyplan-web-csp',
      // "post": l'hash va calcolato sull'HTML finale, dopo le modifiche di Vite
      transformIndexHtml: {
        order: 'post',
        // A capo sempre LF: il browser calcola l'hash dello script dopo aver normalizzato i CRLF
        handler: (raw: string) => {
          const html = raw.replace(/\r\n/g, '\n')
          return mode === 'pages'
            ? html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${webCsp(inlineScriptHashes(html))}" />\n    <meta name="referrer" content="no-referrer" />`)
            : raw
        },
      },
    },
  ],
  clearScreen: false,
  server: { port: 5173, strictPort: true },
  build: { target: 'es2022' },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
}))
