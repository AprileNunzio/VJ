import type { ModuleKind, ModuleState } from "../../core/ipc/contracts.ts";

export const KIND_LABELS: Readonly<Record<ModuleKind, string>> = {
  dmxInterface: "Interfaccia DMX",
  controller: "Controller",
  videoOutput: "Uscita video",
  mediaSource: "Sorgente media",
  networkProtocol: "Protocollo di rete",
};

export const STATE_LABELS: Readonly<Record<ModuleState, string>> = {
  registered: "Pronto",
  starting: "Avvio",
  running: "Attivo",
  stopping: "Arresto",
  stopped: "Fermo",
  faulted: "Errore",
};
