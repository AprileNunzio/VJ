export type ChannelRole =
  | "pan"
  | "pan-fine"
  | "tilt"
  | "tilt-fine"
  | "speed"
  | "dimmer"
  | "strobe"
  | "red"
  | "green"
  | "blue"
  | "white"
  | "amber"
  | "uv"
  | "color-wheel"
  | "gobo"
  | "effect"
  | "reset"
  | "generic";

export interface ChannelDefinition {
  readonly role: ChannelRole;
  readonly label: string;
  readonly home: number;
  readonly full: number;
}

export interface FixtureProfile {
  readonly id: string;
  readonly name: string;
  readonly channels: readonly ChannelDefinition[];
  readonly panDegrees?: number;
  readonly tiltDegrees?: number;
}

const HOME: Partial<Record<ChannelRole, number>> = { pan: 128, tilt: 128, dimmer: 255, white: 255 };

const channel = (role: ChannelRole, label: string, home = HOME[role] ?? 0, full = 255): ChannelDefinition => ({ role, label, home, full });

const generic = (count: number): readonly ChannelDefinition[] =>
  Array.from({ length: count }, (_, index) => channel("generic", `Canale ${index + 1}`));

export const FIXTURE_PROFILES: readonly FixtureProfile[] = [
  {
    id: "mini-moving-head-14",
    name: "Mini LED moving head · 14 canali",
    panDegrees: 540,
    tiltDegrees: 180,
    channels: [
      channel("pan", "Pan"),
      channel("pan-fine", "Pan fine"),
      channel("tilt", "Tilt"),
      channel("tilt-fine", "Tilt fine"),
      channel("speed", "Velocità"),
      channel("dimmer", "Dimmer (max 134)", 130, 130),
      channel("red", "Rosso"),
      channel("green", "Verde"),
      channel("blue", "Blu"),
      channel("white", "Bianco"),
      channel("strobe", "Strobo"),
      channel("effect", "Effetti"),
      channel("effect", "Velocità effetti"),
      channel("reset", "Reset"),
    ],
  },
  {
    id: "par-rgb-3",
    name: "PAR LED RGB · 3 canali",
    channels: [channel("red", "Rosso", 255), channel("green", "Verde", 255), channel("blue", "Blu", 255)],
  },
  {
    id: "par-drgb-4",
    name: "PAR LED dimmer + RGB · 4 canali",
    channels: [channel("dimmer", "Dimmer"), channel("red", "Rosso"), channel("green", "Verde"), channel("blue", "Blu")],
  },
  {
    id: "par-rgbw-7",
    name: "PAR LED RGBW · 7 canali",
    channels: [
      channel("dimmer", "Dimmer"),
      channel("red", "Rosso"),
      channel("green", "Verde"),
      channel("blue", "Blu"),
      channel("white", "Bianco"),
      channel("strobe", "Strobo"),
      channel("effect", "Programmi"),
    ],
  },
  { id: "dimmer-1", name: "Dimmer · 1 canale", channels: [channel("dimmer", "Dimmer")] },
  { id: "generic-8", name: "Generico · 8 canali", channels: generic(8) },
  { id: "generic-16", name: "Generico · 16 canali", channels: generic(16) },
];

export const DEFAULT_PROFILE_ID = FIXTURE_PROFILES[0]?.id ?? "generic-8";

export const findProfile = (id: string): FixtureProfile =>
  FIXTURE_PROFILES.find((profile) => profile.id === id) ?? { id, name: "Profilo sconosciuto", channels: generic(8) };

export const roleIndex = (profile: FixtureProfile, role: ChannelRole): number =>
  profile.channels.findIndex((definition) => definition.role === role);

export const homeValues = (profile: FixtureProfile): number[] => profile.channels.map((definition) => definition.home);

export const fullLevel = (profile: FixtureProfile, role: ChannelRole): number =>
  profile.channels.find((definition) => definition.role === role)?.full ?? 255;
