import { AppError } from "../../core/errors/app-error.ts";
import { apiFetch, apiJson } from "../../core/ipc/http-bridge.ts";

export const ZONES_SOURCE_ID = "zones";
export const LIVE_MIXER_KEY = "live-mixer";

export interface LiveMixerState {
  readonly programId: string;
  readonly previewId: string;
  readonly fromId: string;
  readonly transitionMs: number;
  readonly takeAt: number;
  readonly blackout: boolean;
}

export const DEFAULT_MIXER_STATE: LiveMixerState = {
  programId: ZONES_SOURCE_ID,
  previewId: ZONES_SOURCE_ID,
  fromId: ZONES_SOURCE_ID,
  transitionMs: 500,
  takeAt: 0,
  blackout: false,
};

const isString = (value: unknown): value is string => typeof value === "string" && value.length > 0;
const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

export const sanitizeMixerState = (value: unknown): LiveMixerState => {
  if (!value || typeof value !== "object") return DEFAULT_MIXER_STATE;
  const raw = value as Record<string, unknown>;
  const transitionMs = isNumber(raw["transitionMs"]) ? Math.max(0, Math.min(10000, Math.round(raw["transitionMs"]))) : 500;
  return {
    programId: isString(raw["programId"]) ? raw["programId"] : ZONES_SOURCE_ID,
    previewId: isString(raw["previewId"]) ? raw["previewId"] : ZONES_SOURCE_ID,
    fromId: isString(raw["fromId"]) ? raw["fromId"] : ZONES_SOURCE_ID,
    transitionMs,
    takeAt: isNumber(raw["takeAt"]) ? raw["takeAt"] : 0,
    blackout: raw["blackout"] === true,
  };
};

export const loadLiveMixer = async (): Promise<LiveMixerState> => {
  try {
    const raw = await apiJson<unknown>(`/settings/${LIVE_MIXER_KEY}`);
    return sanitizeMixerState(raw);
  } catch (cause) {
    if (AppError.from(cause).code === "not_found") return DEFAULT_MIXER_STATE;
    throw cause;
  }
};

export const saveLiveMixer = async (state: LiveMixerState): Promise<LiveMixerState> => {
  await apiFetch(`/settings/${LIVE_MIXER_KEY}`, {
    method: "PUT",
    body: JSON.stringify(state),
  });
  return state;
};
