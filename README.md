# VJ

Software per Windows e Linux per gestire videoproiettori, video mapping, luci DMX via USB seriale e controller MIDI come AKAI APC mini. Ogni dispositivo e ogni protocollo è un modulo indipendente con la propria matrice.

## Struttura

```
crates/kernel   contratto dei moduli, registro, matrici, bus eventi, validazione input
crates/vault    cifratura XChaCha20-Poly1305 con chiavi Argon2id e scrittura atomica
modules/        un modulo isolato per ogni dispositivo o protocollo
headless/       motore senza interfaccia per server Debian
deploy/         unit systemd e script di installazione
app/            shell desktop Tauri 2, comandi divisi per funzionalità
ui/             interfaccia Lit + TypeScript, design system Material 3 Expressive
tools/          controlli di progetto (limite 500 righe per file)
```

## Requisiti

- Rust stabile 1.88 o successivo
- Node.js 22 o successivo
- Linux: `libwebkit2gtk-4.1-dev libgtk-3-dev libsoup-3.0-dev librsvg2-dev libudev-dev libasound2-dev`
- Windows: WebView2 (già presente su Windows 10 e 11)

## Installazione

Debian/Ubuntu senza interfaccia grafica (servizio systemd isolato):

```
curl -fsSL https://github.com/AprileNunzio/VJ/releases/latest/download/install.sh | sudo bash
```

Windows: scarica `VJ-setup-x64.exe` dall'ultima release.

## Comandi

```
npm install
npm run dev
npm run build
cargo test --workspace
npm run check:lines
```

## Regole del progetto

- Clean Architecture, cartelle per funzionalità, nessun file oltre 500 righe
- Nessun commento nel codice
- Zero-trust: ogni input validato, permessi Tauri minimi, CSP restrittiva, dati sensibili cifrati
- Errori gestiti globalmente, `try/catch` solo ai punti di integrazione
- `unsafe` vietato, `unwrap`/`expect`/`panic` vietati da clippy
