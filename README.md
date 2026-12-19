# VJ

Piattaforma per Windows e Linux che trasforma un server o un PC con uno o più videoproiettori in una postazione di video mapping e VJ, con controllo di luci DMX e controller MIDI. Si installa sulla macchina collegata ai proiettori e si amministra da browser o da Android. Ogni dispositivo e ogni protocollo è un modulo indipendente, con la propria matrice, raggiungibile anche via API e MCP.

## Cosa stiamo creando

- **Un motore per ogni proiettore (nodo).** Gira su Debian senza interfaccia grafica oppure su Windows, pilota l'uscita video verso il proiettore e tutto l'hardware collegato.
- **Più proiettori remoti, ognuno indipendente.** Ogni nodo funziona anche da solo. Da un'unica interfaccia di amministrazione si aggiungono nodi remoti con abbinamento sicuro e si gestiscono uno per uno.
- **Amministrazione da browser e da Android.** L'interfaccia è servita dal motore stesso, responsive e costruita con Material 3 Expressive in ogni pagina.
- **Tutto modulare.** Dispositivi DMX, controller come AKAI APC mini, uscite video e protocolli di rete sono moduli isolati. Se un modulo si ferma, gli altri continuano.
- **Tutto automatizzabile.** Ogni funzione è esposta da API REST protette e da un endpoint MCP, quindi script, agenti e altri software possono pilotare il sistema.
- **Installazione automatica.** Driver, servizi e impostazioni vengono installati da un solo comando o da un solo installer.

## Stato del progetto

| Area | Stato |
| --- | --- |
| Kernel dei moduli: registro, ciclo di vita, matrici indipendenti, eventi, validazione | Pronto |
| Vault cifrato per dati sensibili (XChaCha20-Poly1305, Argon2id) | Pronto |
| Server di controllo HTTPS: API REST, token con permessi, MCP, flusso eventi | Pronto |
| Motore senza interfaccia per Debian, servizio systemd isolato, installazione con un comando | Pronto |
| Installer Windows e release automatiche a ogni push su `main` | Pronto |
| Galleria di 15 animazioni, scaletta, loop, audio e zone indipendenti (interfaccia) | Pronto, salvataggio locale nel browser |
| Interfaccia di amministrazione servita dal motore a browser e Android | Da fare |
| Sincronizzazione di scalette e zone con motore, API e MCP | Da fare |
| Nodi remoti con abbinamento a certificati reciproci | Da fare |
| Luci: DMX USB (Enttec Pro, Open DMX/FTDI), Art-Net, sACN, APC mini mk1 e mk2 | Da fare |
| Video: mixer stile vMix, uscite HDMI multiple, video mapping, edge blending | Da fare |
| Uscite di rete: NDI, SRT, RTMP, WebRTC, Chromecast | Da fare |
| Installazione automatica di driver e impostazioni per ogni modulo | Da fare |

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

## Galleria animazioni

Quindici animazioni generative, ognuna indipendente nella propria cartella, a 60 fps su canvas, con audio sintetizzato opzionale (nessun file audio incluso).

| Categoria | Animazioni |
| --- | --- |
| Natale | Nevicata, Albero di luce, Ghirlande di luci, Aurora boreale, Stelle cadenti, Pioggia di palline |
| Capodanno | Fuochi d'artificio, Conto alla rovescia (10…0 e auguri), Cannoni di coriandoli, Bollicine di spumante, Auguri in particelle («BUON anno successivo»), Pioggia d'oro |
| Moderne | Tunnel al neon, Vortice di particelle, Onde al plasma |

Per aggiungerne una nuova basta creare una cartella in `ui/src/features/animations/gallery/<categoria>/<nome>/index.ts` che esporta un `AnimationDefinition` e registrarla in `catalog.ts`.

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
| GET, POST | `/api/v1/tokens` | admin |
| DELETE | `/api/v1/tokens/{id}` | admin |
| POST | `/mcp` (JSON-RPC 2.0) | secondo lo strumento |

Strumenti MCP: `list_modules`, `start_module`, `stop_module`, `get_matrix`, `bind_cell`, `unbind_cell`.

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
crates/kernel     contratto dei moduli, registro, matrici, bus eventi, validazione
crates/vault      cifratura, derivazione chiavi, file sigillati
crates/control    server HTTPS: autenticazione, API REST, MCP, TLS
headless/         motore senza interfaccia per Debian e Windows
app/              finestra desktop Tauri 2 sulla stessa interfaccia
ui/               interfaccia Lit e TypeScript, design system Material 3 Expressive
  src/features/animations   motore, galleria, scaletta, zone
modules/          un modulo isolato per ogni dispositivo o protocollo
deploy/linux      unit systemd e script di installazione
tools/            controlli di progetto
```

I moduli di dispositivo e protocollo vivono in `modules/<nome>/`, dipendono solo da `vj-kernel` e non dipendono mai l'uno dall'altro.

## Sviluppo

Requisiti: Rust stabile 1.88 o successivo, Node.js 22 o successivo. Su Linux per l'app desktop: `libwebkit2gtk-4.1-dev libgtk-3-dev libsoup-3.0-dev librsvg2-dev libudev-dev libasound2-dev`.

```
npm install
npm run dev
cargo test --workspace
cargo clippy --workspace --all-targets -- -D warnings
npm run check:lines
```

Per provare il motore senza interfaccia in locale:

```
VJ_STATE_DIR=./vj-state VJ_BIND=127.0.0.1:8443 cargo run -p vj-headless
```

Variabili d'ambiente del motore: `VJ_BIND`, `VJ_STATE_DIR`, `VJ_TLS_NAMES` (nomi aggiuntivi per il certificato, separati da virgola), `VJ_LOG`.

## Regole del progetto

- Clean Architecture, cartelle per funzionalità, nessun file oltre 500 righe.
- Nessun commento nel codice.
- Errori gestiti globalmente, `try/catch` solo ai punti di integrazione.
- Interfaccia responsive per mobile e desktop, Material 3 Expressive su ogni componente e pagina.
- Si pubblica solo su `main`, senza altri branch.
