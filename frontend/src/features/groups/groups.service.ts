import { AppError } from "../../core/errors/app-error.ts";
import { apiFetch, apiJson } from "../../core/ipc/http-bridge.ts";

export interface LightGroup {
  readonly id: string;
  readonly name: string;
  readonly members: readonly string[];
}

export const GROUP_NAME_MAX = 40;
export const MAX_GROUPS = 32;
const SETTING = "/settings/light-groups";
const ID = /^[a-z0-9-]{1,48}$/;
const MAX_MEMBERS = 256;

const sanitize = (raw: unknown): LightGroup | undefined => {
  if (typeof raw !== "object" || raw === null) return undefined;
  const record = raw as Record<string, unknown>;
  const id = record["id"];
  const name = record["name"];
  const members = record["members"];
  if (typeof id !== "string" || !ID.test(id)) return undefined;
  if (typeof name !== "string" || !name.trim() || name.length > GROUP_NAME_MAX) return undefined;
  if (!Array.isArray(members)) return undefined;
  const valid = members.slice(0, MAX_MEMBERS).filter((member): member is string => typeof member === "string" && ID.test(member));
  return { id, name: name.trim(), members: [...new Set(valid)] };
};

export const loadGroups = async (): Promise<LightGroup[]> => {
  let value: unknown;
  try {
    value = await apiJson<unknown>(SETTING);
  } catch (cause) {
    if (AppError.from(cause).code === "not_found") return [];
    throw cause;
  }
  if (!Array.isArray(value)) return [];
  return value
    .slice(0, MAX_GROUPS)
    .map(sanitize)
    .filter((group): group is LightGroup => group !== undefined);
};

export const saveGroups = async (groups: readonly LightGroup[]): Promise<void> => {
  await apiFetch(SETTING, { method: "PUT", body: JSON.stringify(groups.slice(0, MAX_GROUPS)) });
};

export const groupId = (name: string, taken: readonly LightGroup[]): string => {
  const base =
    name
      .normalize("NFKD")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "gruppo";
  const ids = new Set(taken.map((group) => group.id));
  if (!ids.has(base)) return base;
  let index = 2;
  while (ids.has(`${base}-${index}`)) index += 1;
  return `${base}-${index}`;
};
