export type LoopMode = "off" | "entry" | "playlist";

export type ContentFit = "contain" | "cover" | "stretch";

export const MEDIA_ENTRY = "media";

export interface PlaylistEntry {
  readonly animation: string;
  readonly seconds: number;
  readonly media?: string;
  readonly repeatMedia?: boolean;
}

export interface MapPoint {
  readonly x: number;
  readonly y: number;
}

export type ZoneMapping =
  | { readonly kind: "rect" }
  | { readonly kind: "corners"; readonly points: readonly MapPoint[] }
  | { readonly kind: "mesh"; readonly columns: number; readonly rows: number; readonly points: readonly MapPoint[] };

export interface ZoneConfig {
  readonly id: string;
  readonly name: string;
  readonly entries: readonly PlaylistEntry[];
  readonly loop: LoopMode;
  readonly audio: boolean;
  readonly mapping?: ZoneMapping;
  readonly fit?: ContentFit;
}

export interface ShowState {
  readonly version: 1;
  readonly zones: readonly ZoneConfig[];
}

export const LIMITS = {
  zones: 16,
  entries: 64,
  minSeconds: 3,
  maxSeconds: 3600,
  defaultSeconds: 30,
  nameLength: 40,
  meshCells: 16,
  coordinate: 30720,
} as const;

export const LOOP_MODES: readonly LoopMode[] = ["off", "entry", "playlist"];

export const LOOP_LABELS: Readonly<Record<LoopMode, string>> = {
  off: "Una volta",
  entry: "Ripeti brano",
  playlist: "Ripeti playlist",
};

export const FIT_MODES: readonly ContentFit[] = ["contain", "cover", "stretch"];

export const FIT_LABELS: Readonly<Record<ContentFit, string>> = {
  contain: "Adatta (no distorsioni)",
  cover: "Riempi (taglia)",
  stretch: "Stira",
};
