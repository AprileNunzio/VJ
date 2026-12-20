import { type FixtureProfile, roleIndex } from "./fixture-profiles.ts";
import type { Fixture } from "./fixtures.service.ts";
import { dmxUniverse } from "./universe.ts";

export type Axis = "pan" | "tilt";

const FULL = 65535;

const indexes = (profile: FixtureProfile, axis: Axis): readonly [number, number] => [
  roleIndex(profile, axis),
  roleIndex(profile, axis === "pan" ? "pan-fine" : "tilt-fine"),
];

export const hasPosition = (profile: FixtureProfile): boolean => roleIndex(profile, "pan") >= 0 && roleIndex(profile, "tilt") >= 0;

export const axisDegrees = (profile: FixtureProfile, axis: Axis): number | undefined =>
  axis === "pan" ? profile.panDegrees : profile.tiltDegrees;

export const readAxis = (fixture: Fixture, profile: FixtureProfile, axis: Axis): number => {
  const [coarse, fine] = indexes(profile, axis);
  if (coarse < 0) return 0.5;
  const high = dmxUniverse.level(fixture.output, fixture.address + coarse);
  if (fine < 0) return high / 255;
  return (high * 256 + dmxUniverse.level(fixture.output, fixture.address + fine)) / FULL;
};

export const writeAxis = (fixture: Fixture, profile: FixtureProfile, axis: Axis, value: number): void => {
  const [coarse, fine] = indexes(profile, axis);
  if (coarse < 0) return;
  const clamped = Math.min(1, Math.max(0, value));
  if (fine < 0) {
    dmxUniverse.write(fixture.output, fixture.address + coarse, [Math.round(clamped * 255)]);
    return;
  }
  const raw = Math.round(clamped * FULL);
  dmxUniverse.write(fixture.output, fixture.address + coarse, [raw >> 8]);
  dmxUniverse.write(fixture.output, fixture.address + fine, [raw & 0xff]);
};

export const axisResolution = (profile: FixtureProfile, axis: Axis): number => (indexes(profile, axis)[1] >= 0 ? 1 / FULL : 1 / 255);
