import { AppError } from "../../core/errors/app-error.ts";
import { apiFetch, apiJson } from "../../core/ipc/http-bridge.ts";

export const OUTPUT_COLOR_KEY = "output-color";

export interface EdgeBlendPrefs {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
  readonly gamma: number;
}

export interface CanvasSlicePrefs {
  readonly cols: number;
  readonly rows: number;
  readonly col: number;
  readonly row: number;
}

export interface OutputColorPrefs {
  readonly brightness: number;
  readonly contrast: number;
  readonly gamma: number;
  readonly red: number;
  readonly green: number;
  readonly blue: number;
  readonly edge: EdgeBlendPrefs;
  readonly slice: CanvasSlicePrefs;
}

export const DEFAULT_OUTPUT_PREFS: OutputColorPrefs = {
  brightness: 0,
  contrast: 1,
  gamma: 1,
  red: 1,
  green: 1,
  blue: 1,
  edge: { left: 0, right: 0, top: 0, bottom: 0, gamma: 2.2 },
  slice: { cols: 1, rows: 1, col: 0, row: 0 },
};

const clamp = (value: unknown, min: number, max: number, fallback: number): number => {
  const n = typeof value === "number" && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, n));
};

export const sanitizeOutputPrefs = (raw: unknown): OutputColorPrefs => {
  if (!raw || typeof raw !== "object") return DEFAULT_OUTPUT_PREFS;
  const obj = raw as Record<string, unknown>;
  const edgeRaw = obj["edge"] && typeof obj["edge"] === "object" ? (obj["edge"] as Record<string, unknown>) : {};
  const sliceRaw = obj["slice"] && typeof obj["slice"] === "object" ? (obj["slice"] as Record<string, unknown>) : {};
  const cols = Math.round(clamp(sliceRaw["cols"], 1, 4, 1));
  const rows = Math.round(clamp(sliceRaw["rows"], 1, 4, 1));
  return {
    brightness: clamp(obj["brightness"], -0.5, 0.5, 0),
    contrast: clamp(obj["contrast"], 0.5, 2.0, 1),
    gamma: clamp(obj["gamma"], 0.4, 2.5, 1),
    red: clamp(obj["red"], 0, 2, 1),
    green: clamp(obj["green"], 0, 2, 1),
    blue: clamp(obj["blue"], 0, 2, 1),
    edge: {
      left: clamp(edgeRaw["left"], 0, 0.45, 0),
      right: clamp(edgeRaw["right"], 0, 0.45, 0),
      top: clamp(edgeRaw["top"], 0, 0.45, 0),
      bottom: clamp(edgeRaw["bottom"], 0, 0.45, 0),
      gamma: clamp(edgeRaw["gamma"], 1, 4, 2.2),
    },
    slice: {
      cols,
      rows,
      col: Math.round(clamp(sliceRaw["col"], 0, cols - 1, 0)),
      row: Math.round(clamp(sliceRaw["row"], 0, rows - 1, 0)),
    },
  };
};

export const loadOutputPrefs = async (): Promise<OutputColorPrefs> => {
  try {
    return sanitizeOutputPrefs(await apiJson<unknown>(`/settings/${OUTPUT_COLOR_KEY}`));
  } catch (cause) {
    if (AppError.from(cause).code === "not_found") return DEFAULT_OUTPUT_PREFS;
    throw cause;
  }
};

export const saveOutputPrefs = async (prefs: OutputColorPrefs): Promise<void> => {
  await apiFetch(`/settings/${OUTPUT_COLOR_KEY}`, {
    method: "PUT",
    body: JSON.stringify(sanitizeOutputPrefs(prefs)),
  });
};
