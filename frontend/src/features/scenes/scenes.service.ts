import { AppError } from "../../core/errors/app-error.ts";
import { apiFetch, apiJson } from "../../core/ipc/http-bridge.ts";
import type { ChannelRole } from "../lights/fixture-profiles.ts";

export type SceneKind = "color" | "position";

export type SceneScope =
  | { readonly type: "all" }
  | { readonly type: "group"; readonly id: string }
  | { readonly type: "light"; readonly id: string };

export type RoleValues = Readonly<Partial<Record<ChannelRole, number>>>;

export interface Scene {
  readonly id: string;
  readonly name: string;
  readonly kind: SceneKind;
  readonly scope: SceneScope;
  readonly values: Readonly<Record<string, RoleValues>>;
}

export const SCENE_NAME_MAX = 24;
export const MAX_SCENES = 96;
export const SCENE_ROLES: Readonly<Record<SceneKind, readonly ChannelRole[]>> = {
  color: ["red", "green", "blue", "white", "dimmer"],
  position: ["pan", "pan-fine", "tilt", "tilt-fine"],
};

const SETTING = "/settings/light-scenes";
const ID = /^[a-z0-9-]{1,48}$/;
const MAX_FIXTURES = 256;

const isLevel = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 255;

const sanitizeScope = (raw: unknown): SceneScope | undefined => {
  if (typeof raw !== "object" || raw === null) return undefined;
  const record = raw as Record<string, unknown>;
  if (record["type"] === "all") return { type: "all" };
  const id = record["id"];
  if (typeof id !== "string" || !ID.test(id)) return undefined;
  if (record["type"] === "group") return { type: "group", id };
  if (record["type"] === "light") return { type: "light", id };
  return undefined;
};

const sanitizeValues = (raw: unknown, kind: SceneKind): Record<string, RoleValues> | undefined => {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return undefined;
  const allowed = SCENE_ROLES[kind];
  const result: Record<string, RoleValues> = {};
  for (const [fixture, roles] of Object.entries(raw as Record<string, unknown>).slice(0, MAX_FIXTURES)) {
    if (!ID.test(fixture) || typeof roles !== "object" || roles === null) continue;
    const clean = Object.fromEntries(Object.entries(roles as Record<string, unknown>).filter((entry) => allowed.includes(entry[0] as ChannelRole) && isLevel(entry[1])));
    if (Object.keys(clean).length) result[fixture] = clean as RoleValues;
  }
  return result;
};

const sanitize = (raw: unknown): Scene | undefined => {
  if (typeof raw !== "object" || raw === null) return undefined;
  const record = raw as Record<string, unknown>;
  const { id, name, kind } = record;
  if (typeof id !== "string" || !ID.test(id) || typeof name !== "string") return undefined;
  if (kind !== "color" && kind !== "position") return undefined;
  const trimmed = name.trim();
  const scope = sanitizeScope(record["scope"]);
  const values = sanitizeValues(record["values"], kind);
  if (!trimmed || trimmed.length > SCENE_NAME_MAX || !scope || !values) return undefined;
  return { id, name: trimmed, kind, scope, values };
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
