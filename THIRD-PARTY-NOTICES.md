# Componenti e dati di terze parti

## Librerie incluse nelle app

| Libreria | Versione | Licenza | Uso |
| --- | --- | --- | --- |
| react, react-dom | 19.3.1 | MIT | interfaccia |
| idb | 8.0.4 | ISC | accesso a IndexedDB |
| suncalc | 2.1.4 | BSD-2-Clause (© Volodymyr Agafonkin) | alba, tramonto, ora d'oro |
| lucide-react | 1.94.0 | ISC | icone |
| @capacitor/core, @capacitor/android | 9.2.0 | MIT | app Android |
| @capacitor/filesystem, share, browser | 9.x | MIT | file, condivisione e link su Android |
| @capgo/capacitor-social-login | 9.0.3 | MPL-2.0 | accesso con Google su Android |
| @aparajita/capacitor-biometric-auth | 10.0.0 | MIT | sblocco con impronta o volto su Android |
| @tauri-apps/api, Tauri | 2.13 | MIT o Apache-2.0 | app Windows |
| tauri-plugin-opener, window-state, single-instance | 2.x | MIT o Apache-2.0 | link, posizione finestra, istanza unica |
| reqwest, tokio, serde, url, base64, sha2, getrandom, tiny_http, keyring | varie | MIT o Apache-2.0 | accesso Google su Windows (lato Rust) |

L'effetto vetro liquido (`src/lib/liquid.ts`) è scritto per Skyplan; la tecnica (filtro SVG di spostamento
applicato allo sfondo) si ispira a liquid-glass-react di Max Rovensky (MIT), senza includerne il codice.

`@capgo/capacitor-social-login` è distribuito con licenza Mozilla Public License 2.0 e viene usato senza modifiche;
il suo codice sorgente è disponibile su https://github.com/Cap-go/capacitor-social-login.

Le librerie Android di Google e AndroidX incluse dai plugin sono distribuite con licenza Apache-2.0.

Strumenti usati solo per lo sviluppo (non distribuiti nelle app): Vite, TypeScript, Tailwind CSS, Vitest, fake-indexeddb,
Capacitor CLI, Tauri CLI, Inno Setup.
Il testo completo di ogni licenza si trova in `node_modules/<libreria>/` dopo `npm install` e, per le librerie Rust,
nel registro crates.io (`cargo tree` le elenca tutte).

## Dati e servizi

- **Open-Meteo** (https://open-meteo.com/): previsioni meteo e ricerca luoghi. Dati con licenza
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). L'API gratuita è riservata all'uso **non commerciale**.
- **NOAA Space Weather Prediction Center** (https://www.swpc.noaa.gov/): indice Kp osservato e previsto. Dati pubblici del governo degli Stati Uniti.
- **Google** (accesso e Google Drive): usati solo se l'utente accede, per salvare la copia dei dati nel suo Drive.

Skyplan non è affiliata a Open-Meteo, NOAA, Google, ENAC, D-Flight o DJI.
