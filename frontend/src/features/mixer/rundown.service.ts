import { AppError } from "../../core/errors/app-error.ts";
import { apiFetch, apiJson } from "../../core/ipc/http-bridge.ts";
import { ALL_NODES_ID, LOCAL_NODE_ID, ZONES_SOURCE_ID } from "./live-mixer.service.ts";

export const RUNDOWN_KEY = "show-rundown";

export type CueTriggerMode = "manual" | "follow" | "clock";

export interface CueItem {
  readonly id: string;
  readonly label: string;
  readonly sourceId: string;
  readonly triggerMode: CueTriggerMode;
  readonly scheduledDate: string;
  readonly scheduledTime: string;
  readonly seconds: number;
  readonly transitionMs: number;
  readonly targetNode: string;
  readonly blackout: boolean;
  readonly audioCue: boolean;
  readonly enabled: boolean;
  readonly notes: string;
}

export interface ShowRundown {
  readonly name: string;
  readonly armed: boolean;
  readonly hold: boolean;
  readonly cues: readonly CueItem[];
}

export const todayIso = (): string => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

export const formatClock = (date: Date): string =>
  [date.getHours(), date.getMinutes(), date.getSeconds()].map((n) => String(n).padStart(2, "0")).join(":");

export const formatCountdown = (diffMs: number): string => {
  const total = Math.max(0, Math.floor(diffMs / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h >= 24) {
    const days = Math.floor(h / 24);
    return `${days}g ${String(h % 24).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return [h, m, s].map((n) => String(n).padStart(2, "0")).join(":");
};

export const cueTargetTimestamp = (cue: CueItem): number | undefined => {
  if (cue.triggerMode !== "clock") return undefined;
  const datePart = cue.scheduledDate || todayIso();
  const timeParts = cue.scheduledTime.split(":");
  const hh = Number(timeParts[0] ?? 0);
  const mm = Number(timeParts[1] ?? 0);
  const ss = Number(timeParts[2] ?? 0);
  if (!Number.isFinite(hh) || !Number.isFinite(mm) || !Number.isFinite(ss)) return undefined;
  const iso = `${datePart}T${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
  const ts = Date.parse(iso);
  return Number.isFinite(ts) ? ts : undefined;
};

export const DEFAULT_RUNDOWN: ShowRundown = {
  name: "Scaletta evento",
  armed: true,
  hold: false,
  cues: [],
};

const isMode = (value: unknown): value is CueTriggerMode => value === "manual" || value === "follow" || value === "clock";

const sanitizeCue = (value: unknown, idx: number): CueItem | undefined => {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Record<string, unknown>;
  const sourceId = typeof raw["sourceId"] === "string" && raw["sourceId"] ? raw["sourceId"] : ZONES_SOURCE_ID;
  const id = typeof raw["id"] === "string" && raw["id"] ? raw["id"] : `cue-${idx + 1}`;
  return {
    id,
    label: typeof raw["label"] === "string" ? raw["label"] : "",
    sourceId,
    triggerMode: isMode(raw["triggerMode"]) ? raw["triggerMode"] : "follow",
    scheduledDate: typeof raw["scheduledDate"] === "string" ? raw["scheduledDate"] : "",
    scheduledTime: typeof raw["scheduledTime"] === "string" ? raw["scheduledTime"] : "00:00:00",
    seconds: typeof raw["seconds"] === "number" && Number.isFinite(raw["seconds"]) ? Math.max(1, Math.min(86400, Math.round(raw["seconds"]))) : 15,
    transitionMs: typeof raw["transitionMs"] === "number" && Number.isFinite(raw["transitionMs"]) ? Math.max(0, Math.min(10000, Math.round(raw["transitionMs"]))) : 1000,
    targetNode: typeof raw["targetNode"] === "string" && raw["targetNode"] ? raw["targetNode"] : ALL_NODES_ID,
    blackout: raw["blackout"] === true,
    audioCue: raw["audioCue"] !== false,
    enabled: raw["enabled"] !== false,
    notes: typeof raw["notes"] === "string" ? raw["notes"] : "",
  };
};

export const sanitizeRundown = (value: unknown): ShowRundown => {
  if (!value || typeof value !== "object") return DEFAULT_RUNDOWN;
  const raw = value as Record<string, unknown>;
  const list = Array.isArray(raw["cues"])
    ? raw["cues"].map((entry, idx) => sanitizeCue(entry, idx)).filter((item): item is CueItem => Boolean(item))
    : [];
  return {
    name: typeof raw["name"] === "string" && raw["name"].trim() ? raw["name"].trim() : "Scaletta evento",
    armed: raw["armed"] !== false,
    hold: raw["hold"] === true,
    cues: list,
  };
};

export const loadRundown = async (): Promise<ShowRundown> => {
  try {
    const raw = await apiJson<unknown>(`/settings/${RUNDOWN_KEY}`);
    return sanitizeRundown(raw);
  } catch (cause) {
    if (AppError.from(cause).code === "not_found") return DEFAULT_RUNDOWN;
    throw cause;
  }
};

export const saveRundown = async (rundown: ShowRundown): Promise<void> => {
  await apiFetch(`/settings/${RUNDOWN_KEY}`, {
    method: "PUT",
    body: JSON.stringify(rundown),
  });
};

export const buildNewYearPreset = (): ShowRundown => {
  const year = new Date().getFullYear();
  const eve = `${year}-12-31`;
  const nextDay = `${year + 1}-01-01`;
  return {
    name: `Speciale Capodanno ${year + 1}`,
    armed: true,
    hold: false,
    cues: [
      {
        id: "ny-1",
        label: "Accoglienza calda",
        sourceId: "christmas-tree",
        triggerMode: "clock",
        scheduledDate: eve,
        scheduledTime: "19:00:00",
        seconds: 3600,
        transitionMs: 2000,
        targetNode: ALL_NODES_ID,
        blackout: false,
        audioCue: true,
        enabled: true,
        notes: "Luci calde al 60%, musica lounge",
      },
      {
        id: "ny-2",
        label: "Atmosfera cena",
        sourceId: "snowfall",
        triggerMode: "clock",
        scheduledDate: eve,
        scheduledTime: "20:30:00",
        seconds: 5400,
        transitionMs: 2000,
        targetNode: ALL_NODES_ID,
        blackout: false,
        audioCue: false,
        enabled: true,
        notes: "Proiezione soft parete principale",
      },
      {
        id: "ny-3",
        label: "Pre-show energia",
        sourceId: "neon-tunnel",
        triggerMode: "clock",
        scheduledDate: eve,
        scheduledTime: "22:30:00",
        seconds: 3600,
        transitionMs: 1000,
        targetNode: ALL_NODES_ID,
        blackout: false,
        audioCue: true,
        enabled: true,
        notes: "Attivare audio reattivo e teste mobili",
      },
      {
        id: "ny-4",
        label: "Attesa mezzanotte",
        sourceId: "golden-glitter",
        triggerMode: "clock",
        scheduledDate: eve,
        scheduledTime: "23:55:00",
        seconds: 290,
        transitionMs: 1500,
        targetNode: ALL_NODES_ID,
        blackout: false,
        audioCue: true,
        enabled: true,
        notes: "Preparare microfono e brindisi",
      },
      {
        id: "ny-5",
        label: "CONTO ALLA ROVESCIA",
        sourceId: "countdown",
        triggerMode: "clock",
        scheduledDate: eve,
        scheduledTime: "23:59:50",
        seconds: 10,
        transitionMs: 0,
        targetNode: ALL_NODES_ID,
        blackout: false,
        audioCue: true,
        enabled: true,
        notes: "Taglio secco 10 secondi prima di mezzanotte!",
      },
      {
        id: "ny-6",
        label: "MEZZANOTTE · FUOCHI",
        sourceId: "fireworks",
        triggerMode: "clock",
        scheduledDate: nextDay,
        scheduledTime: "00:00:00",
        seconds: 90,
        transitionMs: 0,
        targetNode: ALL_NODES_ID,
        blackout: false,
        audioCue: true,
        enabled: true,
        notes: "Strobo + tutte le luci al 100%",
      },
      {
        id: "ny-7",
        label: "Auguri in particelle",
        sourceId: "new-year-text",
        triggerMode: "follow",
        scheduledDate: nextDay,
        scheduledTime: "00:01:30",
        seconds: 45,
        transitionMs: 1000,
        targetNode: ALL_NODES_ID,
        blackout: false,
        audioCue: true,
        enabled: true,
        notes: "Brindisi generale",
      },
      {
        id: "ny-8",
        label: "Bollicine & festa",
        sourceId: "champagne-bubbles",
        triggerMode: "follow",
        scheduledDate: nextDay,
        scheduledTime: "00:02:15",
        seconds: 300,
        transitionMs: 1500,
        targetNode: LOCAL_NODE_ID,
        blackout: false,
        audioCue: true,
        enabled: true,
        notes: "Passaggio fluido post-mezzanotte",
      },
    ],
  };
};
