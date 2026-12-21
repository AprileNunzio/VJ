import { Activity, Archive, Cpu, Download, Info, Lightbulb, Network, Palette, RefreshCw, Usb, Wifi, type IconNode } from "lucide";

export type SystemSection = "updates" | "diagnostics" | "calibration" | "backup" | "hardware" | "dmx" | "network" | "engine" | "nodes" | "info";

export interface SystemCardDef {
  readonly id: SystemSection | "sync";
  readonly title: string;
  readonly description: string;
  readonly icon: IconNode;
  readonly gradient: string;
  readonly externalHash?: string;
}

export const SYSTEM_CARDS: readonly SystemCardDef[] = [
  {
    id: "updates",
    title: "Aggiornamenti",
    description: "Controlla nuove versioni e stato dell'auto-aggiornamento.",
    icon: Download,
    gradient: "linear-gradient(135deg, #2563eb 0%, #06b6d4 100%)",
  },
  {
    id: "diagnostics",
    title: "Diagnostica",
    description: "RAM live, temperatura CPU, nodi LAN e hash del registro.",
    icon: Activity,
    gradient: "linear-gradient(135deg, #10b981 0%, #0ea5e9 100%)",
  },
  {
    id: "calibration",
    title: "Colore & Edge Blend",
    description: "Luminosità, contrasto, gamma, RGB e sfumatura bordi GPU.",
    icon: Palette,
    gradient: "linear-gradient(135deg, #f97316 0%, #ec4899 100%)",
  },
  {
    id: "backup",
    title: "Backup Show",
    description: "Esporta o importa tutto lo show in formato .vjshow.",
    icon: Archive,
    gradient: "linear-gradient(135deg, #6366f1 0%, #14b8a6 100%)",
  },
  {
    id: "hardware",
    title: "Hardware",
    description: "Interfacce USB, seriali e controller collegati ora.",
    icon: Usb,
    gradient: "linear-gradient(135deg, #059669 0%, #14b8a6 100%)",
  },
  {
    id: "dmx",
    title: "Uscite luci",
    description: "Configurazione uscite DMX, Art-Net e sACN.",
    icon: Lightbulb,
    gradient: "linear-gradient(135deg, #d97706 0%, #f59e0b 100%)",
  },
  {
    id: "network",
    title: "Rete",
    description: "Indirizzi di rete locale e connettività del nodo.",
    icon: Wifi,
    gradient: "linear-gradient(135deg, #4f46e5 0%, #8b5cf6 100%)",
  },
  {
    id: "engine",
    title: "Motore e moduli",
    description: "Avvio, stop e stato di ogni modulo isolato.",
    icon: Cpu,
    gradient: "linear-gradient(135deg, #db2777 0%, #f43f5e 100%)",
  },
  {
    id: "sync",
    title: "Sync mesh",
    description: "Scansione LAN automatica, accetta o rifiuta nodi.",
    icon: RefreshCw,
    gradient: "linear-gradient(135deg, #0284c7 0%, #38bdf8 100%)",
    externalHash: "#/sync",
  },
  {
    id: "nodes",
    title: "Nodi remoti",
    description: "Gestione avanzata dei proiettori remoti abbinati.",
    icon: Network,
    gradient: "linear-gradient(135deg, #7c3aed 0%, #c084fc 100%)",
  },
  {
    id: "info",
    title: "Info sistema",
    description: "Versione motore, architettura e piattaforma.",
    icon: Info,
    gradient: "linear-gradient(135deg, #0f766e 0%, #0ea5e9 100%)",
  },
];

export const isSystemSection = (value: string | undefined): value is SystemSection =>
  SYSTEM_CARDS.some((card) => card.id === value && !card.externalHash);
