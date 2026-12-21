import { AppError } from "../../core/errors/app-error.ts";
import { apiFetch, apiJson } from "../../core/ipc/http-bridge.ts";
import { MEDIA_ENTRY, type PlaylistEntry } from "../animations/show/model.ts";
import { listNodes } from "../nodes/nodes.service.ts";

export const ZONES_SOURCE_ID = "zones";
export const MEDIA_SOURCE_PREFIX = "media:";
export const LIVE_MIXER_KEY = "live-mixer";
export const LOCAL_NODE_ID = "local";
export const ALL_NODES_ID = "all";
export const ALL_DEVICES_ID = "all";

export const isMediaSource = (id: string): boolean => id.startsWith(MEDIA_SOURCE_PREFIX);
export const mediaSourceId = (name: string): string => `${MEDIA_SOURCE_PREFIX}${name}`;
export const mediaSourceName = (id: string): string => id.slice(MEDIA_SOURCE_PREFIX.length);

export const toPlaylistEntries = (id: string): readonly PlaylistEntry[] => {
  if (!id || id === ZONES_SOURCE_ID) return [];
  if (isMediaSource(id)) {
    const name = mediaSourceName(id);
    return name ? [{ animation: MEDIA_ENTRY, media: name, repeatMedia: true, seconds: 3600 }] : [];
  }
  return [{ animation: id, seconds: 3600 }];
};

export interface LiveMixerState {
  readonly programId: string;
  readonly previewId: string;
  readonly fromId: string;
  readonly transitionMs: number;
  readonly takeAt: number;
  readonly blackout: boolean;
  readonly targetDeviceId?: string;
  readonly mixRatio?: number;
  readonly dimmer?: number;
  readonly freeze?: boolean;
  readonly flash?: boolean;
}

export interface MixerTargetDevice {
  readonly id: string;
  readonly label: string;
}

export interface MixerTargetNode {
  readonly id: string;
  readonly name: string;
}

export const DEFAULT_MIXER_STATE: LiveMixerState = {
  programId: ZONES_SOURCE_ID,
  previewId: ZONES_SOURCE_ID,
  fromId: ZONES_SOURCE_ID,
  transitionMs: 500,
  takeAt: 0,
  blackout: false,
  targetDeviceId: ALL_DEVICES_ID,
  mixRatio: 0,
  dimmer: 1,
  freeze: false,
  flash: false,
};

const isString = (value: unknown): value is string => typeof value === "string" && value.length > 0;
const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

export const sanitizeMixerState = (value: unknown): LiveMixerState => {
  if (!value || typeof value !== "object") return DEFAULT_MIXER_STATE;
  const raw = value as Record<string, unknown>;
  const transitionMs = isNumber(raw["transitionMs"]) ? Math.max(0, Math.min(10000, Math.round(raw["transitionMs"]))) : 500;
  const mixRatio = isNumber(raw["mixRatio"]) ? Math.max(0, Math.min(1, raw["mixRatio"])) : 0;
  const dimmer = isNumber(raw["dimmer"]) ? Math.max(0, Math.min(1, raw["dimmer"])) : 1;
  return {
    programId: isString(raw["programId"]) ? raw["programId"] : ZONES_SOURCE_ID,
    previewId: isString(raw["previewId"]) ? raw["previewId"] : ZONES_SOURCE_ID,
    fromId: isString(raw["fromId"]) ? raw["fromId"] : ZONES_SOURCE_ID,
    transitionMs,
    takeAt: isNumber(raw["takeAt"]) ? raw["takeAt"] : 0,
    blackout: raw["blackout"] === true,
    targetDeviceId: isString(raw["targetDeviceId"]) ? raw["targetDeviceId"] : ALL_DEVICES_ID,
    mixRatio,
    dimmer,
    freeze: raw["freeze"] === true,
    flash: raw["flash"] === true,
  };
};

const nodePath = (nodeId: string, suffix: string): string =>
  nodeId === LOCAL_NODE_ID ? suffix : `/nodes/${encodeURIComponent(nodeId)}/proxy${suffix}`;

export const listMixerNodes = async (): Promise<MixerTargetNode[]> => {
  const nodes: MixerTargetNode[] = [
    { id: LOCAL_NODE_ID, name: "Questo nodo" },
    { id: ALL_NODES_ID, name: "Tutti i nodi (sync)" },
  ];
  try {
    const remotes = await listNodes();
    for (const remote of remotes) {
      nodes.push({ id: remote.id, name: remote.name });
    }
  } catch {
    return nodes;
  }
  return nodes;
};

interface RawDisplay {
  readonly id?: unknown;
  readonly name?: unknown;
  readonly connector?: unknown;
  readonly width?: unknown;
  readonly height?: unknown;
}

interface RawDevice {
  readonly id?: unknown;
  readonly name?: unknown;
  readonly kind?: unknown;
}

export const listMixerDevices = async (nodeId: string): Promise<MixerTargetDevice[]> => {
  const list: MixerTargetDevice[] = [{ id: ALL_DEVICES_ID, label: "Tutte le uscite del nodo" }];
  if (nodeId === ALL_NODES_ID) return list;
  try {
    const displays = await apiJson<RawDisplay[]>(nodePath(nodeId, "/displays"));
    for (const item of displays) {
      const id = isString(item.id) ? item.id : isString(item.connector) ? item.connector : "";
      if (!id) continue;
      const base = isString(item.name) ? item.name : id;
      const res = isNumber(item.width) && isNumber(item.height) ? ` · ${item.width}×${item.height}` : "";
      list.push({ id: `display:${id}`, label: `Schermo ${base}${res}` });
    }
  } catch {
    void 0;
  }
  try {
    const devices = await apiJson<RawDevice[]>(nodePath(nodeId, "/devices"));
    for (const dev of devices) {
      if (!isString(dev.id) || dev.kind === "node") continue;
      const label = isString(dev.name) ? dev.name : dev.id;
      list.push({ id: `device:${dev.id}`, label: `${label}${isString(dev.kind) ? ` (${dev.kind})` : ""}` });
    }
  } catch {
    void 0;
  }
  return list;
};

export const loadLiveMixer = async (nodeId = LOCAL_NODE_ID): Promise<LiveMixerState> => {
  const target = nodeId === ALL_NODES_ID ? LOCAL_NODE_ID : nodeId;
  try {
    const raw = await apiJson<unknown>(nodePath(target, `/settings/${LIVE_MIXER_KEY}`));
    return sanitizeMixerState(raw);
  } catch (cause) {
    if (AppError.from(cause).code === "not_found") return DEFAULT_MIXER_STATE;
    throw cause;
  }
};

export const saveLiveMixer = async (state: LiveMixerState, nodeId = LOCAL_NODE_ID): Promise<LiveMixerState> => {
  const body = JSON.stringify(state);
  if (nodeId === ALL_NODES_ID) {
    const nodes = await listMixerNodes();
    const targets = nodes.filter((n) => n.id !== ALL_NODES_ID);
    await Promise.allSettled(
      targets.map((target) => apiFetch(nodePath(target.id, `/settings/${LIVE_MIXER_KEY}`), { method: "PUT", body })),
    );
    return state;
  }
  await apiFetch(nodePath(nodeId, `/settings/${LIVE_MIXER_KEY}`), { method: "PUT", body });
  return state;
};
