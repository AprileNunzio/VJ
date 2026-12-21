import { findAnimation } from "../catalog.ts";
import { randomSeed } from "../engine/random.ts";
import { clampSeconds, cleanName, isMediaName } from "./sanitize.ts";
import { LIMITS, MEDIA_ENTRY, type ContentFit, type LoopMode, type PlaylistEntry, type ShowState, type ZoneConfig, type ZoneMapping } from "./model.ts";

const mapZone = (state: ShowState, zoneId: string, change: (zone: ZoneConfig) => ZoneConfig): ShowState => ({
  ...state,
  zones: state.zones.map((zone) => (zone.id === zoneId ? change(zone) : zone)),
});

export const addZone = (state: ShowState): ShowState => {
  if (state.zones.length >= LIMITS.zones) return state;
  const id = `z-${randomSeed().toString(36)}`;
  const zone: ZoneConfig = { id, name: `Zona ${state.zones.length + 1}`, entries: [], loop: "playlist", audio: false };
  return { ...state, zones: [...state.zones, zone] };
};

export const removeZone = (state: ShowState, zoneId: string): ShowState => ({
  ...state,
  zones: state.zones.filter((zone) => zone.id !== zoneId),
});

export const renameZone = (state: ShowState, zoneId: string, name: string): ShowState =>
  mapZone(state, zoneId, (zone) => ({ ...zone, name: cleanName(name, zone.name) }));

export const addEntry = (state: ShowState, zoneId: string, animation: string, seconds = LIMITS.defaultSeconds): ShowState =>
  findAnimation(animation)
    ? mapZone(state, zoneId, (zone) =>
        zone.entries.length >= LIMITS.entries
          ? zone
          : { ...zone, entries: [...zone.entries, { animation, seconds: clampSeconds(seconds) }] },
      )
    : state;

export const addMediaEntry = (state: ShowState, zoneId: string, media: string, seconds = LIMITS.defaultSeconds): ShowState =>
  isMediaName(media)
    ? mapZone(state, zoneId, (zone) =>
        zone.entries.length >= LIMITS.entries
          ? zone
          : { ...zone, entries: [...zone.entries, { animation: MEDIA_ENTRY, media, repeatMedia: false, seconds: clampSeconds(seconds) }] },
      )
    : state;

export const setEntryRepeat = (state: ShowState, zoneId: string, index: number, repeatMedia: boolean): ShowState =>
  mapZone(state, zoneId, (zone) => ({
    ...zone,
    entries: zone.entries.map((entry, i) => (i === index && entry.media ? { ...entry, repeatMedia } : entry)),
  }));

export const removeEntry = (state: ShowState, zoneId: string, index: number): ShowState =>
  mapZone(state, zoneId, (zone) => ({ ...zone, entries: zone.entries.filter((_, i) => i !== index) }));

export const moveEntry = (state: ShowState, zoneId: string, index: number, offset: -1 | 1): ShowState =>
  mapZone(state, zoneId, (zone) => {
    const target = index + offset;
    const moving = zone.entries[index];
    const swapped = zone.entries[target];
    if (!moving || !swapped) return zone;
    const entries: PlaylistEntry[] = zone.entries.map((entry, i) => (i === index ? swapped : i === target ? moving : entry));
    return { ...zone, entries };
  });

export const setEntrySeconds = (state: ShowState, zoneId: string, index: number, seconds: number): ShowState =>
  mapZone(state, zoneId, (zone) => ({
    ...zone,
    entries: zone.entries.map((entry, i) => (i === index ? { ...entry, seconds: clampSeconds(seconds) } : entry)),
  }));

export const setLoop = (state: ShowState, zoneId: string, loop: LoopMode): ShowState =>
  mapZone(state, zoneId, (zone) => ({ ...zone, loop }));

export const setAudio = (state: ShowState, zoneId: string, audio: boolean): ShowState =>
  mapZone(state, zoneId, (zone) => ({ ...zone, audio }));

export const setMapping = (state: ShowState, zoneId: string, mapping: ZoneMapping): ShowState =>
  mapZone(state, zoneId, (zone) => ({ ...zone, mapping }));

export const setFit = (state: ShowState, zoneId: string, fit: ContentFit): ShowState =>
  mapZone(state, zoneId, (zone) => ({ ...zone, fit }));
