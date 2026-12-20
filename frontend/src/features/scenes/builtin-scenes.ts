import { type ChannelRole, findProfile, fullLevel, roleIndex } from "../lights/fixture-profiles.ts";
import type { Fixture } from "../lights/fixtures.service.ts";
import { dmxUniverse } from "../lights/universe.ts";
import type { RoleValues } from "./scenes.service.ts";

export interface BuiltinColor {
  readonly id: string;
  readonly name: string;
  readonly swatch: string;
  readonly rgb: readonly [number, number, number];
  readonly white: number;
  readonly dimmer: number;
}

export interface BuiltinPosition {
  readonly id: string;
  readonly name: string;
  readonly pan: number;
  readonly tilt: number;
}

export const BUILTIN_COLORS: readonly BuiltinColor[] = [
  { id: "bianco", name: "Bianco pieno", swatch: "#ffffff", rgb: [255, 255, 255], white: 255, dimmer: 255 },
  { id: "ambra", name: "Ambra caldo", swatch: "#ffa630", rgb: [255, 120, 20], white: 0, dimmer: 255 },
  { id: "rosso", name: "Rosso", swatch: "#ff2a2a", rgb: [255, 0, 0], white: 0, dimmer: 255 },
  { id: "magenta", name: "Magenta", swatch: "#ff2ad4", rgb: [255, 0, 200], white: 0, dimmer: 255 },
  { id: "viola", name: "Viola", swatch: "#9b4dff", rgb: [150, 0, 255], white: 0, dimmer: 255 },
  { id: "blu", name: "Blu notte", swatch: "#2a5bff", rgb: [0, 40, 255], white: 0, dimmer: 255 },
  { id: "ciano", name: "Ciano", swatch: "#22e3ff", rgb: [0, 230, 255], white: 0, dimmer: 255 },
  { id: "verde", name: "Verde", swatch: "#2aff6a", rgb: [0, 255, 60], white: 0, dimmer: 255 },
  { id: "spento", name: "Spento", swatch: "#000000", rgb: [0, 0, 0], white: 0, dimmer: 0 },
];

export const BUILTIN_POSITIONS: readonly BuiltinPosition[] = [
  { id: "centro", name: "Centro", pan: 0.5, tilt: 0.5 },
  { id: "sinistra", name: "Sinistra", pan: 0.25, tilt: 0.5 },
  { id: "destra", name: "Destra", pan: 0.75, tilt: 0.5 },
  { id: "alto", name: "Alto", pan: 0.5, tilt: 0.25 },
  { id: "basso", name: "Basso", pan: 0.5, tilt: 0.75 },
  { id: "pubblico", name: "Pubblico", pan: 0.5, tilt: 0.65 },
];

export const currentLevels = (fixture: Fixture): number[] =>
  findProfile(fixture.profile).channels.map((_, index) => dmxUniverse.level(fixture.output, fixture.address + index));

export const withRoles = (fixture: Fixture, roles: RoleValues): number[] => {
  const profile = findProfile(fixture.profile);
  const values = currentLevels(fixture);
  (Object.entries(roles) as [ChannelRole, number][]).forEach(([role, value]) => {
    const index = roleIndex(profile, role);
    if (index >= 0) values[index] = value;
  });
  return values;
};

export const colorRoles = (scene: BuiltinColor, fixture: Fixture): RoleValues => {
  const profile = findProfile(fixture.profile);
  return {
    red: scene.rgb[0],
    green: scene.rgb[1],
    blue: scene.rgb[2],
    white: scene.white,
    dimmer: Math.round((scene.dimmer / 255) * fullLevel(profile, "dimmer")),
  };
};

export const positionRoles = (scene: BuiltinPosition): RoleValues => {
  const pan = Math.round(scene.pan * 65535);
  const tilt = Math.round(scene.tilt * 65535);
  return { pan: pan >> 8, "pan-fine": pan & 0xff, tilt: tilt >> 8, "tilt-fine": tilt & 0xff };
};
