import { findProfile, fullLevel, roleIndex } from "../lights/fixture-profiles.ts";
import type { Fixture } from "../lights/fixtures.service.ts";
import { dmxUniverse } from "../lights/universe.ts";

export interface BuiltinScene {
  readonly id: string;
  readonly name: string;
  readonly swatch: string;
  readonly rgb: readonly [number, number, number];
  readonly white: number;
  readonly dimmer: number;
}

export const BUILTIN_SCENES: readonly BuiltinScene[] = [
  { id: "bianco", name: "Bianco pieno", swatch: "#ffffff", rgb: [255, 255, 255], white: 255, dimmer: 255 },
  { id: "ambra", name: "Ambra caldo", swatch: "#ffa630", rgb: [255, 120, 20], white: 0, dimmer: 255 },
  { id: "rosso", name: "Rosso", swatch: "#ff2a2a", rgb: [255, 0, 0], white: 0, dimmer: 255 },
  { id: "magenta", name: "Magenta", swatch: "#ff2ad4", rgb: [255, 0, 200], white: 0, dimmer: 255 },
  { id: "viola", name: "Viola", swatch: "#9b4dff", rgb: [150, 0, 255], white: 0, dimmer: 255 },
  { id: "blu", name: "Blu notte", swatch: "#2a5bff", rgb: [0, 40, 255], white: 0, dimmer: 255 },
  { id: "ciano", name: "Ciano", swatch: "#22e3ff", rgb: [0, 230, 255], white: 0, dimmer: 255 },
  { id: "verde", name: "Verde", swatch: "#2aff6a", rgb: [0, 255, 60], white: 0, dimmer: 255 },
  { id: "spento", name: "Tutto spento", swatch: "#000000", rgb: [0, 0, 0], white: 0, dimmer: 0 },
];

export const builtinTarget = (scene: BuiltinScene, fixture: Fixture): number[] => {
  const profile = findProfile(fixture.profile);
  const values = profile.channels.map((_, index) => dmxUniverse.level(fixture.output, fixture.address + index));
  const assign = (role: Parameters<typeof roleIndex>[1], value: number): void => {
    const index = roleIndex(profile, role);
    if (index >= 0) values[index] = value;
  };
  assign("red", scene.rgb[0]);
  assign("green", scene.rgb[1]);
  assign("blue", scene.rgb[2]);
  assign("white", scene.white);
  assign("dimmer", Math.round((scene.dimmer / 255) * fullLevel(profile, "dimmer")));
  assign("strobe", 0);
  return values;
};
