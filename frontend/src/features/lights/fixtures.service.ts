import { AppError } from "../../core/errors/app-error.ts";
import { apiFetch, apiJson } from "../../core/ipc/http-bridge.ts";
import { findProfile } from "./fixture-profiles.ts";

export interface FixturePreset {
  readonly name: string;
  readonly values: readonly number[];
}

export interface Fixture {
  readonly id: string;
  readonly name: string;
  readonly output: string;
  readonly address: number;
  readonly profile: string;
  readonly presets: readonly FixturePreset[];
}

export const MAX_PRESETS = 24;
export const PRESET_NAME_MAX = 24;

export const DMX_SLOTS = 512;
const SETTING = "/settings/light-fixtures";
const MAX_FIXTURES = 256;
const ID = /^[a-z0-9-]{1,48}$/;

const text = (value: unknown, max: number): string | undefined =>
  typeof value === "string" && value.trim().length > 0 && value.length <= max ? value.trim() : undefined;

const isLevel = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 255;

const sanitizePresets = (raw: unknown, channels: number): FixturePreset[] => {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MAX_PRESETS).flatMap((item: unknown) => {
    if (typeof item !== "object" || item === null) return [];
    const record = item as Record<string, unknown>;
    const name = text(record["name"], PRESET_NAME_MAX);
    const values = record["values"];
    if (!name || !Array.isArray(values) || values.length !== channels || !values.every(isLevel)) return [];
    return [{ name, values: values as number[] }];
  });
};

const sanitize = (raw: unknown): Fixture | undefined => {
  if (typeof raw !== "object" || raw === null) return undefined;
  const record = raw as Record<string, unknown>;
  const id = text(record["id"], 48);
  const name = text(record["name"], 60);
  const output = text(record["output"], 48);
  const profile = text(record["profile"], 48);
  const address = record["address"];
  if (!id || !ID.test(id) || !name || !output || !ID.test(output) || !profile) return undefined;
  if (typeof address !== "number" || !Number.isInteger(address) || address < 1 || address > DMX_SLOTS) return undefined;
  const channels = findProfile(profile).channels.length;
  return { id, name, output, address, profile, presets: sanitizePresets(record["presets"], channels) };
};

export const fixtureEnd = (fixture: Fixture): number => fixture.address + findProfile(fixture.profile).channels.length - 1;

export const formatAddress = (address: number): string => `d${String(address).padStart(3, "0")}`;

export const loadFixtures = async (): Promise<Fixture[]> => {
  let value: unknown;
  try {
    value = await apiJson<unknown>(SETTING);
  } catch (cause) {
    if (AppError.from(cause).code === "not_found") return [];
    throw cause;
  }
  if (!Array.isArray(value)) return [];
  return value
    .slice(0, MAX_FIXTURES)
    .map(sanitize)
    .filter((fixture): fixture is Fixture => fixture !== undefined);
};

export const saveFixtures = async (fixtures: readonly Fixture[]): Promise<void> => {
  await apiFetch(SETTING, { method: "PUT", body: JSON.stringify(fixtures.slice(0, MAX_FIXTURES)) });
};

export const overlaps = (candidate: Fixture, others: readonly Fixture[]): Fixture | undefined =>
  others.find(
    (other) =>
      other.id !== candidate.id &&
      other.output === candidate.output &&
      candidate.address <= fixtureEnd(other) &&
      other.address <= fixtureEnd(candidate),
  );

export const fixtureId = (name: string, taken: readonly Fixture[]): string => {
  const base =
    name
      .normalize("NFKD")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "luce";
  const ids = new Set(taken.map((fixture) => fixture.id));
  if (!ids.has(base)) return base;
  let index = 2;
  while (ids.has(`${base}-${index}`)) index += 1;
  return `${base}-${index}`;
};
