import { findAnimation } from "../catalog.ts";
import { LIMITS, LOOP_MODES, type LoopMode, type PlaylistEntry, type ShowState, type ZoneConfig } from "./model.ts";

const ID_PATTERN = /^[a-z0-9-]{1,32}$/;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const cleanName = (value: unknown, fallback: string): string => {
  if (typeof value !== "string") return fallback;
  const cleaned = Array.from(value.normalize("NFKC"))
    .filter((char) => !/\p{C}/u.test(char))
    .join("")
    .trim()
    .slice(0, LIMITS.nameLength);
  return cleaned || fallback;
};

export const clampSeconds = (value: unknown): number => {
  const number = typeof value === "number" && Number.isFinite(value) ? Math.round(value) : LIMITS.defaultSeconds;
  return Math.min(LIMITS.maxSeconds, Math.max(LIMITS.minSeconds, number));
};

const sanitizeEntry = (value: unknown): PlaylistEntry | undefined => {
  if (!isRecord(value) || typeof value["animation"] !== "string" || !findAnimation(value["animation"])) return undefined;
  return { animation: value["animation"], seconds: clampSeconds(value["seconds"]) };
};

const sanitizeLoop = (value: unknown): LoopMode =>
  LOOP_MODES.find((mode) => mode === value) ?? "playlist";

const sanitizeZone = (value: unknown, index: number): ZoneConfig | undefined => {
  if (!isRecord(value) || typeof value["id"] !== "string" || !ID_PATTERN.test(value["id"])) return undefined;
  const entries = Array.isArray(value["entries"])
    ? value["entries"].map(sanitizeEntry).filter((entry): entry is PlaylistEntry => entry !== undefined)
    : [];
  return {
    id: value["id"],
    name: cleanName(value["name"], `Zona ${index + 1}`),
    entries: entries.slice(0, LIMITS.entries),
    loop: sanitizeLoop(value["loop"]),
    audio: value["audio"] === true,
  };
};

export const sanitizeShow = (value: unknown): ShowState | undefined => {
  if (!isRecord(value) || value["version"] !== 1 || !Array.isArray(value["zones"])) return undefined;
  const seen = new Set<string>();
  const zones = value["zones"]
    .slice(0, LIMITS.zones)
    .map(sanitizeZone)
    .filter((zone): zone is ZoneConfig => {
      if (!zone || seen.has(zone.id)) return false;
      seen.add(zone.id);
      return true;
    });
  return zones.length ? { version: 1, zones } : undefined;
};
