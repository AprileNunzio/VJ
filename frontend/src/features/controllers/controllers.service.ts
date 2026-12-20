import { apiFetch, apiJson } from "../../core/ipc/http-bridge.ts";

export const MODULE_ID = "apc-mini";
export const SIZE = 8;
export const FADERS = 8;
export const LABEL_MAX = 24;

export type Pace = "slow" | "fast";

export interface Fader {
  readonly function: string;
  readonly pace: Pace | null;
}

export type Levels = Readonly<Record<string, number>>;

export interface PadPosition {
  readonly row: number;
  readonly column: number;
}

export interface Pad extends PadPosition {
  readonly label: string;
  readonly color: string;
  readonly levels: Levels;
}

export interface Surface {
  readonly faders: readonly Fader[];
  readonly master: Fader | null;
  readonly pads: readonly Pad[];
}

export interface EngineFixture {
  readonly id: string;
  readonly name: string;
  readonly output: string;
  readonly address: number;
  readonly profile: { readonly id: string; readonly name: string; readonly channels: readonly { readonly function: string }[] };
  readonly levels: Levels;
  readonly slots: readonly number[];
}

export interface FixtureList {
  readonly selected: string | null;
  readonly fixtures: readonly EngineFixture[];
}

export interface Mapping {
  readonly id: string;
  readonly name: string;
  readonly surface: Surface;
}

export interface MappingList {
  readonly active: string | null;
  readonly mappings: readonly Mapping[];
}

const FUNCTION_LABELS: Readonly<Record<string, string>> = {
  pan: "Pan",
  panFine: "Pan fine",
  tilt: "Tilt",
  tiltFine: "Tilt fine",
  dimmer: "Intensità",
  red: "Rosso",
  green: "Verde",
  blue: "Blu",
  white: "Bianco",
  strobe: "Strobo",
  speed: "Velocità",
  macro: "Effetti",
  macroSpeed: "Vel. effetti",
  program: "Programma",
  reset: "Reset",
};

export const functionLabel = (name: string): string => FUNCTION_LABELS[name] ?? name.replace(/^channel/, "Canale ");

const MOTION_LABELS: Readonly<Record<string, string>> = { pan: "Orizzontale", tilt: "Verticale" };
const PACE_LABELS: Readonly<Record<Pace, string>> = { slow: "lento", fast: "veloce" };

export const faderLabel = ({ function: name, pace }: Fader): string =>
  pace ? `${MOTION_LABELS[name] ?? functionLabel(name)} ${PACE_LABELS[pace]}` : functionLabel(name);

export const faderChoices = (fixture: EngineFixture): Fader[] => {
  const functions = fixture.profile.channels.map((channel) => channel.function);
  const paces: readonly (Pace | null)[] = functions.includes("speed") ? ["slow", "fast", null] : [null];
  return functions.flatMap((name) => (name in MOTION_LABELS ? paces : [null]).map((pace) => ({ function: name, pace })));
};

export const faderKey = ({ function: name, pace }: Fader): string => `${name}:${pace ?? ""}`;

export const samePad = (a: PadPosition, b: PadPosition): boolean => a.row === b.row && a.column === b.column;

const put = async (path: string, body: unknown): Promise<void> => {
  await apiFetch(path, { method: "PUT", body: JSON.stringify(body) });
};

export const loadFixtureList = (): Promise<FixtureList> => apiJson<FixtureList>("/fixtures");
export const loadSurface = (): Promise<Surface> => apiJson<Surface>("/fixtures/surface");
export const loadMappings = (): Promise<MappingList> => apiJson<MappingList>("/mappings");

export const loadControllers = async (): Promise<string[]> => {
  const { midi } = await apiJson<{ midi: { name: string; module: string | null }[] }>("/hardware");
  return midi.filter((device) => device.module === MODULE_ID && !/^MIDI(IN|OUT)\d/.test(device.name)).map((device) => device.name);
};

export const selectFixture = (fixture: string): Promise<void> => put("/fixtures/selection", { fixture });
export const selectMapping = (mapping: string | null): Promise<void> => put("/mappings/selection", { mapping });
export const saveMapping = (id: string, name: string, surface: Surface): Promise<void> =>
  put(`/mappings/${encodeURIComponent(id)}`, { name, surface });

export const deleteMapping = async (id: string): Promise<void> => {
  await apiFetch(`/mappings/${encodeURIComponent(id)}`, { method: "DELETE" });
};

export const applyLevels = async (fixture: string, levels: Levels): Promise<void> => {
  await apiFetch(`/fixtures/${encodeURIComponent(fixture)}/levels`, { method: "POST", body: JSON.stringify({ levels }) });
};

export const mappingId = (): string => `mappa-${Date.now().toString(36)}-${crypto.getRandomValues(new Uint32Array(1))[0]?.toString(36) ?? "0"}`;
