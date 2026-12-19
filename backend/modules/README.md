# Moduli

Ogni dispositivo e ogni protocollo vive in una propria crate isolata in questa cartella e implementa il contratto `vj_kernel::Module`.

```
modules/
  dmx-enttec-pro/
  dmx-open-ftdi/
  midi-apc-mini/
  net-artnet/
  net-sacn/
  video-ndi/
  video-chromecast/
```

Regole:

- un modulo non dipende mai da un altro modulo, solo da `vj-kernel`;
- ogni modulo dichiara un `ModuleManifest` con la propria matrice e riceve un `ModuleContext` dedicato all'avvio;
- un errore in un modulo lo porta nello stato `faulted` senza fermare gli altri;
- ogni input esterno (seriale, MIDI, rete) viene validato prima di raggiungere il kernel.
