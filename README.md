# Skyplan

> **Skyplan ha tre repository, con lo stesso codice dell'interfaccia:**
> [skyplan](https://github.com/Cesa028/skyplan) (app per Windows, questa) · [skyplan-android](https://github.com/Cesa028/skyplan-android) (app per Android) · [skyplan-web](https://github.com/Cesa028/skyplan-web) (sito con funzioni limitate, [apri](https://cesa028.github.io/skyplan-web/)).
> Installer pronto: sezione [Releases](https://github.com/Cesa028/skyplan/releases/latest).

Pianificatore di voli con drone, pensato per un pilota di DJI Mini 5 Pro in zona Rimini (funziona per qualsiasi luogo).
Scegli luogo e giorno: Skyplan mostra **ora per ora** se il meteo è entro i tuoi limiti (verde, giallo, rosso) e **spiega il motivo**.
Dopo il volo lo registri nel logbook. È un'**app per Windows e per Android**, gratuita e open source, senza server propri:
i dati stanno sul dispositivo e, se accedi con Google, una copia si sincronizza nel **tuo** Google Drive.

> **Skyplan valuta solo il meteo. Non dice mai "puoi volare qui".**
> Prima di ogni volo controlla le zone geografiche UAS sulla mappa ufficiale [D-Flight](https://www.d-flight.it/) e rispetta le regole ENAC.

## Cosa fa

- **Pianifica**: ricerca del luogo (OpenStreetMap: città, frazioni, cime e locali), "Usa la mia posizione", luoghi preferiti, selettore dei prossimi 7 giorni,
  elenco orario colorato con i motivi in italiano, riepilogo delle **ore migliori**, indice **Kp** (affidabilità del GPS),
  **alba, tramonto e ora d'oro** calcolati sul dispositivo, avviso fisso sullo spazio aereo con pulsante per aprire D-Flight
  e una **nota modificabile per ogni luogo** (es. "zona vicina all'aeroporto: serve autorizzazione").
- **Logbook**: data, ora, luogo (scelto tra i Visitati e i Da visitare; un luogo da visitare passa tra i visitati), drone usato, durata, distanza percorsa e quota massima in metri, note, eventuale problema.
  Aggiunta e modifica in una finestra, eliminazione con "Annulla", **esportazione e importazione CSV** (separatore `;`, si apre in Excel).
- **Luoghi**: due liste personali, "Da visitare" e "Visitati", sincronizzate con Google Drive. Ogni luogo ha una scheda modificabile
  (nome, data della visita, appunti, nota sullo spazio aereo) e le liste si possono cercare. Si aggiungono dalla
  sezione Luoghi o con la bandierina accanto al nome del luogo in Pianifica.
- **Droni**: i tuoi droni (nome, modello, numero di serie, classe C0–C4, peso) ognuno con la sua assicurazione RC e la sua
  scadenza. I dati sono collegati come in un database: ogni volo punta a un drone e a un luogo, ogni luogo sa quali droni
  ci sono stati (dai voli o segnati a mano), e la scheda di un drone mostra i suoi voli, il tempo totale, i luoghi e il
  contachilometri (distanze percorse più quote dei voli).
  Il logbook si può filtrare per drone.
- **Scadenze** (nella schermata Droni): assicurazione di ogni drone, registrazione operatore D-Flight e attestato. L'app avvisa al suo interno
  (banner in Pianifica e pallino sulla scheda) quando mancano 30 giorni o meno e, nelle app, con una **notifica di sistema
  il giorno prima alle 9**, anche ad app chiusa (`src/lib/reminderNotify.ts`).
- **Impostazioni**: account Google e sincronizzazione, sicurezza (blocco con impronta o volto su Android, con passkey su Windows),
  soglie, unità del vento (km/h o m/s), tema (scuro, chiaro, sistema), preferiti, backup JSON, cancellazione di tutti i dati,
  informazioni e crediti.
- **Offline**: logbook, promemoria e impostazioni funzionano senza rete; le ultime previsioni scaricate restano consultabili,
  con l'ora del download. La sincronizzazione riparte da sola quando torni online.

## Accesso con Google, sincronizzazione e sicurezza

- **Sincronizzazione**: dopo l'accesso, voli, luoghi (con le note), droni, promemoria e soglie vengono salvati in un unico file
  nella **cartella nascosta dell'app** su Google Drive (permesso `drive.appdata`: Skyplan non vede gli altri file del Drive,
  e il file non compare nell'elenco dei tuoi documenti). Si sincronizza all'avvio, quando torni all'app, qualche secondo dopo ogni modifica
  e con "Sincronizza ora". Se lo stesso elemento cambia su due dispositivi vince la modifica più recente; le cancellazioni si propagano.
  Logica in [`src/lib/sync.ts`](src/lib/sync.ts) e [`src/lib/syncService.ts`](src/lib/syncService.ts), con test.
- **Passkey (Windows)**: in Impostazioni → Sicurezza. Crea una passkey con Windows Hello (PIN, impronta o volto) e la chiede all'apertura
  e dopo 30 secondi in background. La passkey resta su quel PC; Skyplan salva solo il suo identificativo pubblico.
- **Impronta o volto (Android)**: in Impostazioni → Sicurezza. Blocca l'apertura dell'app e la richiede dopo 30 secondi in background;
  se il sensore non va si può usare il PIN del telefono. Per attivarlo devi prima sbloccare una volta, così non resti chiuso fuori.
  Il blocco protegge l'accesso all'app, ma i dati sul telefono non vengono cifrati da Skyplan.
- **Dove sta l'accesso**: su Android lo gestisce l'account Google del telefono; su Windows il token di rinnovo è salvato in
  **Gestione credenziali di Windows** e non passa mai dal codice dell'interfaccia.
- **Uscire**: Impostazioni → Esci. Puoi scegliere di cancellare anche la copia su Drive.

## Installare le app

Le app si scaricano dalla pagina **Releases** del repository GitHub (quando verranno pubblicate):

- **Windows 10/11**: `Skyplan-Setup-<versione>.exe`. L'installer non è firmato con un certificato a pagamento, quindi Windows
  SmartScreen può mostrare "Windows ha protetto il PC": clicca *Ulteriori informazioni* → *Esegui comunque*.
  Serve Microsoft Edge WebView2 (già presente in Windows 11; l'installer avvisa se manca). Alla disinstallazione ti chiede
  se cancellare anche i dati.
- **Android 8 o successivo**: `Skyplan-<versione>.apk`. Non è sul Play Store (costerebbe 25 $): apri l'APK sul telefono
  e consenti l'installazione da questa fonte. Gli aggiornamenti si installano sopra, senza perdere i dati, perché sono firmati
  sempre con la stessa chiave.
- **Aggiornamenti**: dalla 1.2.0 le app controllano GitHub a ogni apertura; se c'è una versione nuova arriva una notifica e
  in Impostazioni → Aggiornamenti (e in Pianifica) compare "Aggiorna". Il file viene scaricato solo dalla release ufficiale e
  installato solo se dimensione e impronta SHA-256 coincidono con quelle pubblicate da GitHub (`src/lib/updates.ts`,
  `src-tauri/src/updater.rs`, `UpdaterPlugin.java`). Su Windows l'app si chiude e si riapre aggiornata.

## Sviluppo

Servono Node.js 22+, per Windows Rust (stable, MSVC) con Visual Studio Build Tools, per Android JDK 21 e Android SDK.

```powershell
cd C:\progetti\skyplan
npm install
npm run dev        # interfaccia nel browser, http://localhost:5173 (senza accesso Google: c'è solo nelle app)
npm test           # test (Vitest)
npm run build      # controllo dei tipi + build web in dist/
npm run icons      # rigenera tutte le icone da scripts/make-icons.mjs
```

**Windows** (Tauri):

```powershell
npx tauri dev                    # app in sviluppo
npx tauri build --no-bundle      # src-tauri\target\release\skyplan.exe
& "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe" installer\Skyplan.iss   # installer in installer\output
```

**Android** (Capacitor):

```powershell
npm run build; npx cap sync android
cd android; .\gradlew assembleRelease   # android\app\build\outputs\apk\release\app-release.apk
```

La chiave di firma Android sta **fuori dal progetto**, in `%USERPROFILE%\.android-keys\skyplan.jks`, con password in
`skyplan.properties` nella stessa cartella. Non va mai pubblicata e va conservata con un backup: senza, non potrai più
pubblicare aggiornamenti installabili sopra l'app esistente.

Scorciatoie da tastiera: `Alt+1…4` cambiano schermata, `/` apre la ricerca del luogo, `N` aggiunge un volo,
`Ctrl+Invio` salva il volo, `Esc` chiude le finestre, frecce sinistra/destra per cambiare giorno.

## Valutazione del volo

La logica è in [`src/lib/evaluate.ts`](src/lib/evaluate.ts): un modulo puro, senza dipendenze dall'interfaccia, coperto da test.
Per ogni ora riceve i dati meteo, il Kp, la luce del giorno e le soglie, e restituisce stato e motivi, ad esempio
*"Raffiche a 10 m: 38 km/h, oltre il tuo limite di 30"*.

- **Rosso** = oltre il limite. **Giallo** = a meno del 20% dal limite. **Verde** = entro i limiti con margine.
- Il margine del 20% si calcola sul valore del limite, con un minimo assoluto per i limiti vicini a zero
  (2 km/h per il vento, 5% per la pioggia, 200 m per la visibilità, 2 °C per la temperatura).
  Esempio: con minima 0 °C, l'ora è gialla tra 0 e 2 °C; con massima 35 °C, è gialla da 28 °C.
- **Vento**: si controlla il più forte tra 10, 80 e 120 m e il motivo indica la quota. **Raffiche**: Open-Meteo le fornisce solo a 10 m.
- **Pioggia**: probabilità rispetto alla soglia; se sono previsti millimetri di pioggia l'ora è almeno gialla.
- **Kp**: sotto 4 ok, 4–6 attenzione, 7 o più rosso; rosso anche se supera la tua soglia. I valori NOAA sono in terzi
  (es. 3,67 = "4-") e vengono arrotondati alla classe intera.
- **Luce**: con "volo solo di giorno" le ore tra tramonto e alba sono rosse, quelle che contengono alba o tramonto gialle.
- **Dato mancante**: l'ora diventa gialla con il motivo "Dato mancante: …". Il Kp mancante (oltre i 3 giorni di previsione NOAA) non cambia lo stato.

### Soglie iniziali: da verificare

Le soglie predefinite sono **prudenti ma generiche**: vento 25 km/h, raffiche 30 km/h, pioggia 20%, visibilità 3000 m,
temperatura 0–35 °C, Kp 6, volo solo di giorno. **Non sono i limiti del DJI Mini 5 Pro**, che non ho verificato.
Confrontale con i limiti ufficiali del manuale del tuo drone (resistenza al vento, temperatura operativa) e modificale in Impostazioni.

## Fonti dei dati

Tutte gratuite e senza chiavi API. Il 19/12/2026 ho verificato con richieste reali che rispondono dal browser
(`Access-Control-Allow-Origin: *`), quindi **non serve nessun proxy**.

| Dato | Fonte | Note |
| --- | --- | --- |
| Meteo orario | [Open-Meteo Forecast API](https://open-meteo.com/en/docs) | temperatura, pioggia e probabilità, nuvole, visibilità, raffiche a 10 m, vento e direzione a 10/80/120 m. Licenza **CC BY 4.0**, citata nell'app sotto i risultati e in Informazioni |
| Ricerca luoghi | [Photon](https://photon.komoot.io/) su dati © [contributori di OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL); se non risponde, [Open-Meteo Geocoding API](https://open-meteo.com/en/docs/geocoding-api) | trova anche frazioni, cime e locali; accetta la sigla della provincia, es. `Montebello (RN)` |
| Indice Kp | NOAA SWPC: [osservato](https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json) e [previsione a 3 giorni](https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json) | il codice legge sia il formato attuale (oggetti) sia quello storico (righe) |
| Alba, tramonto, ora d'oro | libreria [SunCalc](https://github.com/mourner/suncalc), calcolati sul dispositivo | nessun servizio esterno |

> **Uso non commerciale.** L'API gratuita di Open-Meteo è consentita solo per uso non commerciale.
> Per un uso commerciale serve un piano a pagamento di Open-Meteo.

D-Flight non viene letto né copiato: l'app apre soltanto il sito ufficiale in una nuova scheda.

## Privacy

Impostazioni, luoghi, note, logbook e promemoria sono salvati **sul dispositivo** (IndexedDB nell'app).
**Se accedi con Google**, una copia viene salvata nella cartella nascosta di Skyplan nel **tuo** Google Drive:
nessun altro server (nemmeno dell'autore) riceve i tuoi dati. Senza accesso, niente esce dal dispositivo a parte:

- le **coordinate del luogo scelto** a Open-Meteo, per il meteo;
- il **nome del luogo cercato** al geocoding di Open-Meteo;
- il download dei dati Kp pubblici da NOAA (nessun dato inviato).

La posizione del dispositivo ("Usa la mia posizione") resta sul dispositivo e viene usata solo come coordinate per la richiesta meteo.
Non ci sono analytics, cookie o font esterni (si usano i font di sistema).

## Limiti

- Le previsioni possono sbagliare, soprattutto il vento in quota e le raffiche. La decisione di volare resta del pilota.
- Le raffiche sono disponibili solo a 10 m; il vento a 80 e 120 m è un valore medio.
- La previsione Kp di NOAA copre solo 3 giorni; oltre compare "non disponibile".
- La ricerca luoghi non fa la ricerca inversa: con "Usa la mia posizione" il luogo si chiama "La mia posizione" più le coordinate.
- Il selettore mostra 7 giorni a partire da oggi (data del dispositivo).
- Senza accesso Google, i dati vivono solo sul dispositivo: esporta ogni tanto un backup (Impostazioni → I tuoi dati).
- La sincronizzazione unisce per elemento: se modifichi lo stesso volo su due dispositivi senza rete, resta la modifica più recente.
- Nel browser (`npm run dev`) accesso Google e blocco con impronta non ci sono: esistono solo nelle app.
- **Mappa D-Flight (Windows)**: il pulsante dell'avviso sullo spazio aereo apre D-Flight in una finestra di Skyplan (`src-tauri/src/dflight.rs`). D-Flight tiene il login solo in memoria, quindi chiudere la finestra la nasconde soltanto. In Impostazioni → Accesso D-Flight puoi salvare nome utente e password in Gestione credenziali di Windows (mai in un file, mai sincronizzati): all'apertura Skyplan compila il login, al massimo 2 tentativi per finestra. Lo script con le credenziali viene inserito solo nelle pagine https di `d-flight.it`, mai in altri siti aperti nella stessa finestra. La finestra non ha accesso ai comandi dell'app. Su Android è lo stesso: finestra interna (`DflightActivity`) con lo stesso script di login e credenziali cifrate nel Keystore (`DflightStore`, plugin `DflightPlugin`); la schermata resta in memoria finché l'app è viva. Nel browser si apre il sito.
- **Versione web con funzioni limitate** (`src/lib/webLimits.ts`): solo previsioni di oggi e domani; logbook e promemoria sono bloccati e un pulsante "Installa l'app" porta alla pagina Releases. Le app Windows e Android hanno tutto sbloccato.
- Lo spazio aereo **non** viene valutato in alcun modo.

## Configurare l'accesso Google (gratis, una volta sola)

Le app funzionano anche senza: la sincronizzazione compare solo nelle build che hanno gli ID client.
Tutto quello che segue è gratuito (Google Cloud non chiede pagamenti per l'accesso OAuth e per Drive).

1. Vai su <https://console.cloud.google.com/>, crea un progetto (es. "Skyplan").
2. **API e servizi → Libreria**: abilita **Google Drive API**.
3. **Schermata consenso OAuth** (Google Auth Platform): tipo *Esterno*, nome "Skyplan", email di supporto, logo facoltativo.
   In *Accesso ai dati* aggiungi l'ambito `.../auth/drive.appdata` (insieme a `openid`, `email`, `profile`).
   Poi **pubblica l'app (In produzione)**: in modalità *Test* Google fa scadere l'accesso ogni 7 giorni.
   Finché non chiedi la verifica, all'accesso Google mostra "app non verificata" (si prosegue con *Avanzate*) e c'è un limite di 100 utenti:
   per uso personale va bene.
4. **Client** → crea tre ID client OAuth:
   - **Applicazione web**: copia l'ID in `.env` come `VITE_GOOGLE_WEB_CLIENT_ID` (serve all'app Android).
   - **Android**: nome pacchetto `com.cesa028.skyplan`, impronta **SHA-1** della tua chiave di firma. Si legge con
     `keytool -list -v -keystore %USERPROFILE%\.android-keys\skyplan.jks -alias skyplan`. Per la chiave creata per questo progetto è
     `FE:9E:DE:C4:C2:EA:CA:31:50:E9:94:6B:25:8E:A2:21:A4:D8:5D:F2`.
   - **App desktop**: copia ID e segreto in `.env` come `SKYPLAN_GOOGLE_DESKTOP_CLIENT_ID` e `SKYPLAN_GOOGLE_DESKTOP_CLIENT_SECRET`.
5. Copia `.env.example` in `.env`, compila i valori e ricompila le due app. `.env` è escluso da Git.

## Pubblicazione

Non è stato pubblicato nulla. Il piano previsto: repository `github.com/Cesa028/skyplan` con il codice, e installer `.exe` e `.apk`
allegati a una **Release** di GitHub. Nessun costo: niente firma del codice a pagamento, niente Play Store.

## Struttura

```
src/
  lib/            logica pura e testata: evaluate, sun, kp, csv, reminders, units, time
  lib/api/        client Open-Meteo e NOAA, con cache e gestione degli errori di rete
  lib/db.ts       IndexedDB (idb), con date di modifica e tracce delle cancellazioni per la sincronizzazione
  lib/sync*.ts    unione dei dati e sincronizzazione con Google Drive
  lib/auth/       accesso Google: Android (Credential Manager) e Windows (comandi Rust)
  hooks/          stato dell'app e caricamento dei dati di Pianifica
  components/     componenti dell'interfaccia (avviso spazio aereo, elenco orario, ecc.)
  screens/        Pianifica, Luoghi, Logbook, Droni, Impostazioni
src-tauri/               app Windows (Tauri); src/google.rs = accesso OAuth con PKCE e Gestione credenziali
android/                 app Android (Capacitor); MainActivity inoltra il consenso Google al plugin
installer/Skyplan.iss    installer Inno Setup
scripts/make-icons.mjs   genera le icone (PNG, Android, .ico) senza dipendenze
```

## Licenza

MIT © 2026 Cesa028. Componenti e dati di terze parti: [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

## Sicurezza

- Nessun segreto nel repository: gli ID client Google stanno in `.env` (escluso), la chiave di firma Android fuori dal progetto.
- Accesso Google su Windows con PKCE e server locale solo su 127.0.0.1; il token di rinnovo resta in Gestione credenziali.
- Dati che arrivano da fuori (backup, file su Drive, CSV) controllati campo per campo prima di salvarli; un backup non può cambiare il blocco dell'app.
- Esportazione CSV protetta dalle formule di Excel (celle che iniziano con `=`, `+`, `-`, `@`).
- App Windows con politica di sicurezza dei contenuti (CSP); il sito web ne ha una nel `<head>` (`npm run build:pages`).
- App Android senza traffico in chiaro (`usesCleartextTraffic=false`) e senza backup automatico.

Per segnalare un problema di sicurezza apri una issue senza dettagli sensibili, o scrivi in privato all'autore tramite GitHub.
