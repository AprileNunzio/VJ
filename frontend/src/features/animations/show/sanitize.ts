import { findAnimation } from "../catalog.ts";
import {
  FIT_MODES,
  LIMITS,
  LOOP_MODES,
  MEDIA_ENTRY,
  type ContentFit,
  type LoopMode,
  type MapPoint,
  type PlaylistEntry,
  type ShowState,
  type ZoneConfig,
  type ZoneMapping,
} from "./model.ts";

const ID_PATTERN = /^[a-z0-9-]{1,32}$/;
const MEDIA_PATTERN = /^(?!\.)(?!.*\.\.)[A-Za-z0-9._-]{1,94}\.[A-Za-z0-9]{2,5}$/;

export const isMediaName = (value: unknown): value is string => typeof value === "string" && MEDIA_PATTERN.test(value);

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
  if (!isRecord(value) || typeof value["animation"] !== "string") return undefined;
  const seconds = clampSeconds(value["seconds"]);
  if (value["animation"] === MEDIA_ENTRY) {
    const media = value["media"];
    return isMediaName(media) ? { animation: MEDIA_ENTRY, seconds, media, repeatMedia: value["repeatMedia"] === true } : undefined;
  }
  return findAnimation(value["animation"]) ? { animation: value["animation"], seconds } : undefined;
};

const sanitizePoints = (value: unknown, count: number): readonly MapPoint[] | undefined => {
  if (!Array.isArray(value) || value.length !== count) return undefined;
  const points = value.map((item): MapPoint | undefined => {
    if (!isRecord(item)) return undefined;
    const { x, y } = item;
    const valid = typeof x === "number" && typeof y === "number" && Number.isFinite(x) && Number.isFinite(y);
    if (!valid || Math.abs(x) > LIMITS.coordinate || Math.abs(y) > LIMITS.coordinate) return undefined;
    return { x: Math.round(x), y: Math.round(y) };
  });
  return points.every((point): point is MapPoint => point !== undefined) ? points : undefined;
};

export const sanitizeMapping = (value: unknown): ZoneMapping | undefined => {
  if (!isRecord(value)) return undefined;
  if (value["kind"] === "rect") return { kind: "rect" };
  if (value["kind"] === "corners") {
    const points = sanitizePoints(value["points"], 4);
    return points ? { kind: "corners", points } : undefined;
  }
  if (value["kind"] !== "mesh") return undefined;
  const { columns, rows } = value;
  const inRange = (cells: unknown): cells is number =>
    typeof cells === "number" && Number.isInteger(cells) && cells >= 1 && cells <= LIMITS.meshCells;
  if (!inRange(columns) || !inRange(rows)) return undefined;
  const points = sanitizePoints(value["points"], (columns + 1) * (rows + 1));
  return points ? { kind: "mesh", columns, rows, points } : undefined;
};

const sanitizeLoop = (value: unknown): LoopMode =>
  LOOP_MODES.find((mode) => mode === value) ?? "playlist";

const sanitizeFit = (value: unknown): ContentFit | undefined =>
  FIT_MODES.find((mode) => mode === value);

const sanitizeZone = (value: unknown, index: number): ZoneConfig | undefined => {
  if (!isRecord(value) || typeof value["id"] !== "string" || !ID_PATTERN.test(value["id"])) return undefined;
  const entries = Array.isArray(value["entries"])
    ? value["entries"].map(sanitizeEntry).filter((entry): entry is PlaylistEntry => entry !== undefined)
    : [];
  const mapping = sanitizeMapping(value["mapping"]);
  const fit = sanitizeFit(value["fit"]);
  return {
    id: value["id"],
    name: cleanName(value["name"], `Zona ${index + 1}`),
    entries: entries.slice(0, LIMITS.entries),
    loop: sanitizeLoop(value["loop"]),
    audio: value["audio"] === true,
    ...(mapping ? { mapping } : {}),
    ...(fit ? { fit } : {}),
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
