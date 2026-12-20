# VJ

Piattaforma per Windows e Linux che trasforma un server o un PC con uno o più videoproiettori in una postazione di video mapping e VJ, con controllo di luci DMX e controller MIDI. Si installa sulla macchina collegata ai proiettori e si amministra da browser o da Android. Ogni dispositivo e ogni protocollo è un modulo indipendente, con la propria matrice, raggiungibile anche via API e MCP.

## Cosa stiamo creando

- **Un motore per ogni proiettore (nodo).** Gira su Debian senza interfaccia grafica oppure su Windows, pilota l'uscita video verso il proiettore e tutto l'hardware collegato.
- **Più proiettori remoti, ognuno indipendente.** Ogni nodo funziona anche da solo. Da un'unica interfaccia di amministrazione si aggiungono nodi remoti con abbinamento sicuro e si gestiscono uno per uno.
- **Amministrazione da browser e da Android.** L'interfaccia è servita dal motore stesso, responsive e costruita con Material 3 Expressive in ogni pagina.
- **Tutto modulare.** Dispositivi DMX, controller come AKAI APC mini, uscite video e protocolli di rete sono moduli isolati. Se un modulo si ferma, gli altri continuano.
- **Tutto automatizzabile.** Ogni funzione è esposta da API REST protette e da un endpoint MCP, quindi script, agenti e altri software possono pilotare il sistema.
- **Installazione automatica.** Driver, servizi e impostazioni vengono installati da un solo comando o da un solo installer.

## Schermate

Le immagini sono acquisite dall'interfaccia reale, con il motore avviato e dati di prova.

| Sezione | Schermata |
| --- | --- |
| **Dispositivi**: moduli del motore, con avvio e stop di ciascuno | ![Dispositivi](docs/screenshots/devices.png) |
| **Schermo**: scelta dell'uscita del dispositivo | ![Schermo](docs/screenshots/device-screen.png) |
| **Zone**: mapping intero, 4 angoli o griglia per ogni zona | ![Zone](docs/screenshots/device-zones.png) |
| **Galleria**: animazioni di Natale e Capodanno con anteprima | ![Galleria](docs/screenshots/gallery.png) |
| **Scaletta**: playlist, loop e audio per zona (qui a 4K) | ![Scaletta](docs/screenshots/device-show-4k.png) |
| **Luci**: dispositivi DMX, fader e blackout | ![Luci](docs/screenshots/lights.png) |
| **Controller**: 48 pad con tutte le tonalità, fader e mappature da creare e salvare | ![Controller](docs/screenshots/controllers.png) |
| **Video**: libreria, layer, mapping a 4 angoli e a griglia, edge blending, uscite | ![Video](docs/screenshots/video.png) |
| **Mixer**: ingressi, anteprima, programma, Take con dissolvenza | ![Mixer](docs/screenshots/mixer.png) |
| **Catalogo**: importazione di file liberi con autore e licenza | ![Catalogo](docs/screenshots/library.png) |

Sul telefono la stessa interfaccia si adatta allo schermo e si può installare come app da Chrome:

<img src="docs/screenshots/mobile-mixer.png" alt="Mixer su telefono" width="260">

## Stato del progetto

| Area | Stato |
| --- | --- |
| Kernel dei moduli: registro, ciclo di vita, matrici indipendenti, eventi, validazione | Pronto |
| Vault cifrato per dati sensibili (XChaCha20-Poly1305, Argon2id) | Pronto |
| Server di controllo HTTPS: API REST, token con permessi, MCP, flusso eventi | Pronto |
| Motore senza interfaccia per Debian, servizio systemd isolato, installazione con un comando | Pronto |
| Installer Windows con motore incorporato (HTTPS su 8443, regola firewall di rete privata) e release automatiche a ogni push su `main` | Pronto, non provato su Windows reale |
| Galleria di 15 animazioni, scaletta, loop, audio e zone indipendenti (interfaccia) | Pronto, salvataggio locale nel browser |
| Database interno SQLite: impostazioni, zone, pianificazioni, dispositivi, registro audit, segreti cifrati | Pronto |
| Pianificatore automatico per orario, giorni, settimane, intervalli e periodi, con fusi orari | Pronto |
| Controllo dispositivi Matter (accensione e spegnimento proiettori) tramite server Matter locale | Pronto, da provare su hardware reale |
| Interfaccia di amministrazione servita dal motore (HTTPS, accesso con token) per browser e Android | Pronto sul motore Debian, incluso nella release |
| API e MCP delle zone (`/zones`, comandi play/pausa/audio) e azioni di zona nelle pianificazioni | Pronto, interfaccia sincronizzata col motore |
| Nodi remoti: registrazione con certificato fissato (SHA-256), token cifrato, proxy delle API (`/nodes`) | Pronto lato motore, testato con TLS locale; pagina «Proiettori» nell'interfaccia web |
| Luci e controller: codifica Art-Net, sACN, Enttec DMX USB Pro e APC mini mk1/mk2 (moduli `backend/modules/dmx`, `backend/modules/apcmini`, testati sui pacchetti) | Art-Net e sACN inviabili da API (`POST /api/v1/dmx/{id}/frame`, solo reti private); adattatori USB su porta seriale (`ttyUSB`, `COM`), Enttec DMX USB Pro o Open DMX riconosciuti da soli; controller APC mini mk1/mk2 collegato via MIDI come modulo `apc-mini` (pad → eventi, LED RGB nel colore della mappatura); pagina Controller (colore di ogni pad, fader lenti e veloci, mappature salvabili) e ponte pad → DMX nel motore, provato con test su pacchetti Art-Net e dal vivo con APC mini mk2 e adattatore Open DMX |
| Video con GStreamer: libreria media (upload via API), uscita a schermo/HDMI, SRT, RTMP, rotazione, specchio e ritaglio per zona (`/api/v1/video/...`) | Pronto, con pagina «Video» nell'interfaccia; pipeline testate come comando ma non eseguite su un proiettore reale |
| Più video sovrapposti sullo stesso proiettore (livelli con posizione, dimensione e opacità) con editor a trascinamento nell'interfaccia; le modifiche si applicano riavviando l'uscita | Pronto, non provato con GStreamer su un proiettore reale |
| Mapping a 4 angoli (omografia, elemento `perspective` di GStreamer, avviato dallo script `vj-gst-run.py` perché `gst-launch` non sa impostare la matrice; solo Linux) con editor a trascinamento; «Applica composizione» riavvia l'uscita con le modifiche | Matematica testata, rendering da provare con GStreamer reale |
| Chromecast: uscita HLS (`hlssink2`) servita in HTTP sulla porta 8090 con nome segreto, e client Cast v2 (`POST /api/v1/cast/play`, `/cast/stop`, solo IP di rete locale) che avvia il Default Media Receiver | Codec e protocollo testati sui messaggi, non su un Chromecast reale; la latenza HLS è di alcuni secondi |
| Mapping a griglia: da 1x1 fino a 16x16 celle, ogni cella è deformata con la propria prospettiva (nessuna GPU necessaria); lo stesso vale per un singolo layer (`mesh` nel layer, via API) per avere più zone indipendenti | Verificato con GStreamer reale su pattern di prova; editor a trascinamento solo per l'uscita intera, per i layer solo via API |
| Catalogo di file liberi: importazione da Wikimedia Commons per categoria (anche sottocategorie), solo licenze CC0, pubblico dominio e CC BY/BY-SA, autore e licenza salvati per ogni file; immagini PNG, SVG, JPEG, WebP e video WebM/Ogg usabili come sorgenti e layer (`/api/v1/library/*`, pagina Catalogo) | Lettura delle risposte testata su campioni; non ho potuto provare il download reale perché Wikimedia limitava le richieste dalla rete di sviluppo |
| Mixer live stile vMix: da 2 a 8 ingressi (file, immagini, pattern), bus anteprima e programma, Take con taglio o dissolvenza, monitor JPEG; comandi anche via API (`POST /api/v1/video/jobs/{id}/mixer`) e pagina Mixer | Provato con GStreamer reale su ingressi di prova (cambi di programma e anteprima, dissolvenza, immagine del monitor); solo Linux, gli ingressi non si cambiano a caldo (serve riavviare) |
| Driver Windows: lo script `install-drivers.ps1` avviato dall'installer cerca adattatori seriali FTDI, CH340 e CP210x senza driver, chiede a Windows Update di installarli e scrive l'esito in `%ProgramData%\VJ\drivers.log` | Non provato su Windows; se Windows Update non trova il driver va installato dal produttore |
| App desktop Windows: la finestra apre l'interfaccia del motore su un indirizzo HTTP riservato a questo computer (`127.0.0.1:8444`, non raggiungibile dalla rete) con il token amministratore già inserito, quindi tutte le pagine funzionano senza login; dalla rete si usa sempre HTTPS con token | Non provato su Windows reale |
| Rilevamento hardware: la pagina Dispositivi mostra solo ciò che è collegato adesso (adattatori USB seriali, controller MIDI come l'APC mini, `GET /api/v1/hardware`) e permette di aggiungere a mano dispositivi di rete (luci Art-Net e sACN, Chromecast) | Elenco provato senza hardware; il riconoscimento di un dispositivo reale non è stato provato |
| Edge blending: sfumatura per lato con maschera PNG generata dal motore e applicata con `gdkpixbufoverlay` | Maschera testata, rendering da provare con GStreamer reale |
| Luci con profilo (teste mobili, PAR, RGB, dimmer): si sceglie tipo e indirizzo, la pagina Palco e l'Akai APC mini si adattano alla luce selezionata (`/fixtures`) | Pronto, testa mobile a 14 canali provata dal vivo |
| Interfacce DMX USB aggiunte in automatico, con riconoscimento Enttec Pro oppure Open DMX e invio continuo del segnale | Open DMX provata su Windows con FTDI reale, Enttec Pro non provata |
| App installabile su Android (manifest web e icone, «Aggiungi a schermata Home» da Chrome) | Richiede HTTPS con certificato accettato dal telefono |
| Mixer stile vMix con preview/program/transizioni dal vivo, edge blending | Da fare |
| Uscite di rete: SRT e RTMP (GStreamer) | Pronto lato motore |
| Uscite di rete: NDI (richiede runtime NDI e plugin `gst-plugin-ndi` installati dall'utente per la licenza) e WebRTC WHIP (plugin `gstreamer1.0-plugins-rs`) | Pipeline generate e validate, non provate con i plugin reali |
| Uscita Chromecast | Da fare |
| Aggiornamenti automatici su Debian: aggiornamenti di sistema (`unattended-upgrades`) e di VJ (timer giornaliero `vj-update`, checksum verificato, riavvio del servizio) | Pronto, non provato su una Debian reale |
| Registro errori leggibile da API e MCP (`/logs`, `read_logs`) e catalogo API per agenti (`api_catalog`, `api_request`) | Pronto |
| Installazione automatica: gruppi utente e regole udev per Enttec/FTDI e APC mini su Debian | Pronto su Linux; driver Windows da fare |

## Installazione

Debian e Ubuntu senza interfaccia grafica, servizio systemd con utente dedicato e permessi ridotti:

```
curl -fsSL https://github.com/AprileNunzio/VJ/releases/latest/download/install.sh | sudo bash
```

Lo script scarica l'ultima release, verifica il checksum SHA-256, installa `vj-headless`, crea l'utente `vj` e avvia il servizio. Alla fine mostra l'indirizzo dell'interfaccia (`https://<host>:8443`) e come leggere il token amministratore iniziale:

```
sudo cat /var/lib/vj/bootstrap-admin-token
```

Windows: scarica `VJ-setup-x64.exe` dall'ultima release.

Ogni push su `main` pubblica una nuova release con installer Windows, archivio Linux, `install.sh` e `SHA256SUMS`.

## Database interno

Il motore ha un proprio database SQLite (`vj.db` nella cartella di stato, permessi 0600, modalità WAL, migrazioni automatiche). Contiene:

- impostazioni di sistema (chiave e valore JSON);
- zone con le loro scalette;
- pianificazioni e data dell'ultima esecuzione;
- dispositivi registrati, con i segreti cifrati campo per campo con XChaCha20-Poly1305;
- registro audit di ogni azione (token, moduli, dispositivi, pianificazioni, impostazioni), limitato agli ultimi 10.000 eventi.

## Pianificazioni automatiche

Ogni pianificazione ha una regola di ripetizione e fino a 16 azioni, ognuna con un ritardo opzionale (massimo 1 ora).

- **Orario** locale con fuso orario IANA (ad esempio `Europe/Rome`), con gestione dell'ora legale.
- **Giorni** della settimana a scelta, oppure tutti i giorni.
- **Settimane**: ogni 1-52 settimane a partire da una data di riferimento.
- **Periodo** facoltativo con data di inizio e di fine.
- **Recupero**: se il motore riparte, le esecuzioni mancate negli ultimi 2 minuti vengono recuperate e ogni esecuzione avviene una sola volta.

Azioni disponibili: accendere o spegnere un dispositivo, avviare o fermare un modulo. Le azioni di zona (avvia, pausa, audio) sono definite ma richiedono il collegamento delle zone con il motore, ancora da fare.

Esempio: accendere il proiettore alle 18:00 dal lunedì al venerdì, avviare il video 2 minuti dopo.

```
PUT /api/v1/schedules/sera
{"id":"sera","name":"Accensione serale","enabled":true,
 "recurrence":{"time":{"hour":18,"minute":0},"days":["monday","tuesday","wednesday","thursday","friday"],
   "everyWeeks":1,"anchor":"2026-01-05","timezone":"Europe/Rome"},
 "actions":[{"action":{"kind":"powerDevice","device":"proiettore-sala","on":true}},
            {"delaySeconds":120,"action":{"kind":"startModule","module":"mixer-video"}}]}
```

## Dispositivi Matter

I proiettori e le prese compatibili con Matter si accendono e si spengono dal motore. Il motore parla con un server Matter locale (python-matter-server) raggiungibile solo da `127.0.0.1`, che l'installer Debian avvia in un container Docker (`VJ_SKIP_MATTER=1` per saltarlo). Per aggiungere un dispositivo si invia il codice di abbinamento una volta sola: il codice non viene salvato, resta solo l'identificativo del nodo.

```
POST /api/v1/devices/matter/commission
{"id":"proiettore-sala","name":"Proiettore sala","code":"MT:..."}

POST /api/v1/devices/proiettore-sala/power
{"on":true}
```

L'indirizzo del server Matter si cambia con `VJ_MATTER_URL`, ma sono accettati solo indirizzi `ws://` di loopback.

## Galleria animazioni

Quindici animazioni generative, ognuna indipendente nella propria cartella, a 60 fps su canvas, con audio sintetizzato opzionale (nessun file audio incluso).

| Categoria | Animazioni |
| --- | --- |
| Natale | Nevicata, Albero di luce, Ghirlande di luci, Aurora boreale, Stelle cadenti, Pioggia di palline |
| Capodanno | Fuochi d'artificio, Conto alla rovescia (10…0 e auguri), Cannoni di coriandoli, Bollicine di spumante, Auguri in particelle («BUON anno successivo»), Pioggia d'oro |
| Moderne | Tunnel al neon, Vortice di particelle, Onde al plasma |

Per aggiungerne una nuova basta creare una cartella in `frontend/src/features/animations/gallery/<categoria>/<nome>/index.ts` che esporta un `AnimationDefinition` e registrarla in `catalog.ts`.

## Scaletta e zone

Il mapper è diviso in **zone**. Ogni zona è completamente indipendente e ha:

- una **scaletta** ordinata di animazioni, ognuna con la propria durata (3 secondi, fino a 1 ora);
- una modalità di **ripetizione**: una volta, ripeti brano, ripeti scaletta;
- un interruttore **audio** proprio, attivo o disattivo;
- controlli di riproduzione: precedente, pausa, successivo, schermo intero;
- dissolvenza automatica tra un'animazione e la successiva.

Limiti: 16 zone, 64 voci per scaletta. Tutti i dati salvati vengono validati e ripuliti al caricamento.

## API di controllo

Il motore espone HTTPS su `0.0.0.0:8443` (configurabile con `VJ_BIND`). Il certificato è generato al primo avvio, la chiave privata è cifrata su disco.

Autenticazione: intestazione `Authorization: Bearer vj_<64 caratteri esadecimali>`. I token sono salvati solo come hash SHA-256 in un archivio cifrato. Tre livelli di permesso:

| Permesso | Consente |
| --- | --- |
| `read` | Leggere moduli, matrici, eventi |
| `control` | Avviare e fermare moduli, modificare le matrici |
| `admin` | Gestire i token |

| Metodo | Percorso | Permesso |
| --- | --- | --- |
| GET | `/api/v1/health` | nessuno |
| GET | `/api/v1/system` | read |
| GET | `/api/v1/modules` | read |
| POST | `/api/v1/modules/{id}/start` | control |
| POST | `/api/v1/modules/{id}/stop` | control |
| GET | `/api/v1/modules/{id}/matrix` | read |
| PUT, DELETE | `/api/v1/modules/{id}/matrix/{row}/{column}` | control |
| GET | `/api/v1/events` (flusso SSE) | read |
| GET | `/api/v1/video/media`, `/api/v1/video/jobs` | read |
| PUT, DELETE | `/api/v1/video/media/{nome}` (file mp4, mkv, mov, webm, avi, m4v, ts) | control |
| PUT, DELETE | `/api/v1/video/jobs/{id}` (avvia o ferma una pipeline) | control |
| POST | `/api/v1/dmx/{id}/frame` | control |
| GET | `/api/v1/logs` (livello, after, limit, contains) | admin |
| GET | `/api/v1/catalog` | read |
| GET | `/api/v1/nodes` | read |
| POST | `/api/v1/nodes/probe` | admin |
| PUT, DELETE | `/api/v1/nodes/{id}` | admin |
| ANY | `/api/v1/nodes/{id}/proxy/{percorso}` | read (GET) o control |
| GET | `/api/v1/devices` | read |
| PUT, DELETE | `/api/v1/devices/{id}` | admin |
| POST | `/api/v1/devices/matter/commission` | admin |
| POST | `/api/v1/devices/{id}/power` | control |
| GET | `/api/v1/schedules` (con ultima e prossima esecuzione) | read |
| PUT, DELETE | `/api/v1/schedules/{id}` | control |
| GET, PUT, DELETE | `/api/v1/settings`, `/api/v1/settings/{chiave}` | admin |
| GET | `/api/v1/audit` | admin |
| GET, POST | `/api/v1/tokens` | admin |
| DELETE | `/api/v1/tokens/{id}` | admin |
| POST | `/mcp` (JSON-RPC 2.0) | secondo lo strumento |

Strumenti MCP: `list_modules`, `start_module`, `stop_module`, `get_matrix`, `bind_cell`, `unbind_cell`, `list_devices`, `set_device_power`, `list_schedules`, `list_zones`, `zone_command`, `read_logs`, `api_catalog`, `api_request`.

### Collegare un agente (Claude) per analizzare e correggere gli errori

1. Emetti un token con i permessi che vuoi dare all'agente (`POST /api/v1/tokens`, permesso `admin` per leggere i log).
2. Aggiungi il server MCP, per esempio con Claude Code: `claude mcp add --transport http vj https://<host>:8443/mcp --header "Authorization: Bearer <token>"`. Il certificato è autofirmato: fai fidare all'agente l'impronta mostrata dal motore, oppure usa un reverse proxy con certificato pubblico.
3. L'agente usa `read_logs` per leggere errori e avvisi recenti (i token sono oscurati), `api_catalog` per scoprire tutte le API e `api_request` per chiamarle con i permessi del suo token.

## Sicurezza

- Zero-trust: ogni richiesta è autenticata, ogni input è validato con tipi che non permettono valori non validi, i campi sconosciuti vengono rifiutati.
- TLS obbligatorio, intestazioni di sicurezza su ogni risposta, limite di 64 KiB sul corpo, blocco temporaneo dopo 10 autenticazioni fallite.
- MCP: controllo dell'origine contro attacchi DNS rebinding.
- Dati sensibili sempre cifrati: chiavi TLS e archivio token con XChaCha20-Poly1305, chiavi derivate con Argon2id, chiavi azzerate dalla memoria.
- Servizio Linux con `NoNewPrivileges`, file system in sola lettura, nessuna capability, accesso ai soli dispositivi seriali e audio.
- App desktop: CSP restrittiva e permessi minimi per ogni comando.
- `unsafe` vietato, `unwrap`, `expect` e `panic` vietati da clippy. Audit di npm e RustSec in CI.

## Struttura del repository

```
backend/                 tutto il Rust, un workspace Cargo indipendente dal frontend
  crates/kernel          contratto dei moduli, registro, matrici, bus eventi, validazione
  crates/vault           cifratura, derivazione chiavi, file sigillati
  crates/control         server HTTPS: autenticazione, API REST, MCP, TLS
  crates/store           database SQLite: impostazioni, zone, pianificazioni, dispositivi, audit
  crates/schedule        regole di ripetizione e pianificatore automatico
  crates/engine          motore completo condiviso da headless e app desktop
  modules/               un modulo isolato per ogni dispositivo o protocollo
  headless/              motore senza interfaccia per Debian
  desktop/               app Windows e desktop Tauri 2 che incorpora il motore
frontend/                interfaccia Lit e TypeScript, design system Material 3 Expressive
  src/features/animations   motore, galleria, scaletta, zone
deploy/linux             unit systemd, regole udev e script di installazione
tools/                   controlli di progetto
```

Backend e frontend comunicano solo tramite l'API HTTPS (REST, SSE, MCP) del motore: il frontend non importa codice Rust e il backend serve i file statici compilati del frontend.

I moduli di dispositivo e protocollo vivono in `backend/modules/<nome>/`, dipendono solo da `vj-kernel` e non dipendono mai l'uno dall'altro.

## Sviluppo

Requisiti: Rust stabile 1.88 o successivo, Node.js 22 o successivo. Su Linux per l'app desktop: `libwebkit2gtk-4.1-dev libgtk-3-dev libsoup-3.0-dev librsvg2-dev libudev-dev libasound2-dev`.

```
npm install
npm run dev --workspace frontend   # solo frontend
npm run dev                        # app desktop completa
(cd backend && cargo test --workspace)
(cd backend && cargo clippy --workspace --all-targets -- -D warnings)
npm run check:lines
```

Per provare il motore senza interfaccia in locale:

```
(cd frontend && npm run build)
cd backend && VJ_STATE_DIR=./vj-state VJ_UI_DIR=../frontend/dist VJ_BIND=127.0.0.1:8443 cargo run -p vj-headless
```

Variabili d'ambiente del motore: `VJ_BIND`, `VJ_STATE_DIR`, `VJ_TLS_NAMES` (nomi aggiuntivi per il certificato, separati da virgola), `VJ_MATTER_URL`, `VJ_LOG`.

## Regole del progetto

- Clean Architecture, cartelle per funzionalità, nessun file oltre 500 righe.
- Nessun commento nel codice.
- Errori gestiti globalmente, `try/catch` solo ai punti di integrazione.
- Interfaccia responsive per mobile e desktop, Material 3 Expressive su ogni componente e pagina.
- Si pubblica solo su `main`, senza altri branch.
