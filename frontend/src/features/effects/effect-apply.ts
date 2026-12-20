import { findProfile, fullLevel, roleIndex } from "../lights/fixture-profiles.ts";
import type { Fixture } from "../lights/fixtures.service.ts";
import { dmxUniverse } from "../lights/universe.ts";
import { clamp } from "./effect-math.ts";
import type { EffectFrame, Rgb } from "./effect-types.ts";

const FULL_AXIS = 65535;

export const snapshot = (fixture: Fixture): number[] =>
  findProfile(fixture.profile).channels.map((_, index) => dmxUniverse.level(fixture.output, fixture.address + index));

export const restore = (fixture: Fixture, values: readonly number[]): void => {
  dmxUniverse.write(fixture.output, fixture.address, values);
};

const baseColor = (fixture: Fixture, saved: readonly number[]): Rgb => {
  const profile = findProfile(fixture.profile);
  const read = (role: "red" | "green" | "blue"): number => saved[roleIndex(profile, role)] ?? 0;
  const rgb: Rgb = [read("red"), read("green"), read("blue")];
  return rgb[0] + rgb[1] + rgb[2] === 0 ? [255, 255, 255] : rgb;
};

const setAxis = (values: number[], coarse: number, fine: number, unit: number): void => {
  const raw = Math.round(clamp(unit) * FULL_AXIS);
  if (coarse >= 0) values[coarse] = fine >= 0 ? raw >> 8 : Math.round(clamp(unit) * 255);
  if (fine >= 0) values[fine] = raw & 0xff;
};

export const applyFrame = (fixture: Fixture, frame: EffectFrame, saved: readonly number[]): void => {
  const profile = findProfile(fixture.profile);
  const index = (role: Parameters<typeof roleIndex>[1]): number => roleIndex(profile, role);
  const [red, green, blue, dimmer, white] = [index("red"), index("green"), index("blue"), index("dimmer"), index("white")];
  const colored = red >= 0 && green >= 0 && blue >= 0;
  if (!colored && dimmer < 0) return;
  const values = profile.channels.map((_, offset) => dmxUniverse.level(fixture.output, fixture.address + offset));
  const level = clamp(frame.level);
  if (dimmer >= 0) values[dimmer] = Math.round(level * fullLevel(profile, "dimmer"));
  if (colored) {
    const color = frame.color ?? baseColor(fixture, saved);
    const scale = dimmer >= 0 ? 1 : level;
    values[red] = Math.round(color[0] * scale);
    values[green] = Math.round(color[1] * scale);
    values[blue] = Math.round(color[2] * scale);
    if (white >= 0) values[white] = Math.round(Math.min(color[0], color[1], color[2]) * scale);
  }
  (["strobe", "effect"] as const).forEach((role) => {
    profile.channels.forEach((definition, offset) => {
      if (definition.role === role) values[offset] = 0;
    });
  });
  if (frame.pan !== undefined && frame.tilt !== undefined && index("pan") >= 0 && index("tilt") >= 0) {
    setAxis(values, index("pan"), index("pan-fine"), frame.pan);
    setAxis(values, index("tilt"), index("tilt-fine"), frame.tilt);
    if (index("speed") >= 0) values[index("speed")] = 0;
  }
  dmxUniverse.write(fixture.output, fixture.address, values);
};
