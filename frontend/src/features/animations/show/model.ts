export type LoopMode = "off" | "entry" | "playlist";

export interface PlaylistEntry {
  readonly animation: string;
  readonly seconds: number;
}

export interface ZoneConfig {
  readonly id: string;
  readonly name: string;
  readonly entries: readonly PlaylistEntry[];
  readonly loop: LoopMode;
  readonly audio: boolean;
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
} as const;

export const LOOP_MODES: readonly LoopMode[] = ["off", "entry", "playlist"];

export const LOOP_LABELS: Readonly<Record<LoopMode, string>> = {
  off: "Una volta",
  entry: "Ripeti brano",
  playlist: "Ripeti scaletta",
};
