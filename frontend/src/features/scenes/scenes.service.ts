import { AppError } from "../../core/errors/app-error.ts";
import { apiFetch, apiJson } from "../../core/ipc/http-bridge.ts";

export interface Scene {
  readonly id: string;
  readonly name: string;
  readonly levels: Readonly<Record<string, readonly number[]>>;
}

export const SCENE_NAME_MAX = 24;
export const MAX_SCENES = 48;
const SETTING = "/settings/light-scenes";
const ID = /^[a-z0-9-]{1,48}$/;
const MAX_CHANNELS = 64;

const isLevel = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 255;

const sanitizeLevels = (raw: unknown): Record<string, number[]> | undefined => {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return undefined;
  const entries = Object.entries(raw as Record<string, unknown>).filter(
    (entry): entry is [string, number[]] =>
      ID.test(entry[0]) && Array.isArray(entry[1]) && entry[1].length <= MAX_CHANNELS && entry[1].every(isLevel),
  );
  return Object.fromEntries(entries);
};

const sanitize = (raw: unknown): Scene | undefined => {
  if (typeof raw !== "object" || raw === null) return undefined;
  const record = raw as Record<string, unknown>;
  const id = record["id"];
  const name = record["name"];
  const levels = sanitizeLevels(record["levels"]);
  if (typeof id !== "string" || !ID.test(id) || typeof name !== "string" || !levels) return undefined;
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > SCENE_NAME_MAX) return undefined;
  return { id, name: trimmed, levels };
};

export const loadScenes = async (): Promise<Scene[]> => {
  let value: unknown;
  try {
    value = await apiJson<unknown>(SETTING);
  } catch (cause) {
    if (AppError.from(cause).code === "not_found") return [];
    throw cause;
  }
  if (!Array.isArray(value)) return [];
  return value
    .slice(0, MAX_SCENES)
    .map(sanitize)
    .filter((scene): scene is Scene => scene !== undefined);
};

export const saveScenes = async (scenes: readonly Scene[]): Promise<void> => {
  await apiFetch(SETTING, { method: "PUT", body: JSON.stringify(scenes.slice(0, MAX_SCENES)) });
};

export const sceneId = (): string => `scena-${Date.now().toString(36)}-${crypto.getRandomValues(new Uint32Array(1))[0]?.toString(36) ?? "0"}`;
