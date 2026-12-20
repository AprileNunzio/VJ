import { type ChannelRole, findProfile, fullLevel, roleIndex } from "./fixture-profiles.ts";
import type { Fixture } from "./fixtures.service.ts";
import { dmxUniverse } from "./universe.ts";

const writeRole = (fixture: Fixture, role: ChannelRole, value: number): void => {
  const index = roleIndex(findProfile(fixture.profile), role);
  if (index >= 0) dmxUniverse.write(fixture.output, fixture.address + index, [value]);
};

export const hasColor = (fixture: Fixture): boolean => {
  const profile = findProfile(fixture.profile);
  return (["red", "green", "blue"] as const).every((role) => roleIndex(profile, role) >= 0);
};

export const readRole = (fixture: Fixture, role: ChannelRole): number | undefined => {
  const index = roleIndex(findProfile(fixture.profile), role);
  return index < 0 ? undefined : dmxUniverse.level(fixture.output, fixture.address + index);
};

export const applyColor = (fixture: Fixture, rgb: readonly number[], white: number): void => {
  if (!hasColor(fixture)) return;
  writeRole(fixture, "red", rgb[0] ?? 0);
  writeRole(fixture, "green", rgb[1] ?? 0);
  writeRole(fixture, "blue", rgb[2] ?? 0);
  writeRole(fixture, "white", white);
  if ((readRole(fixture, "dimmer") ?? 1) === 0) writeRole(fixture, "dimmer", fullLevel(findProfile(fixture.profile), "dimmer"));
};

export const applyDimmer = (fixture: Fixture, unit: number): void => {
  const profile = findProfile(fixture.profile);
  writeRole(fixture, "dimmer", Math.round(Math.min(1, Math.max(0, unit)) * fullLevel(profile, "dimmer")));
};

export const dimmerUnit = (fixture: Fixture): number | undefined => {
  const level = readRole(fixture, "dimmer");
  if (level === undefined) return undefined;
  return Math.min(1, level / fullLevel(findProfile(fixture.profile), "dimmer"));
};

export const switchOff = (fixture: Fixture): void => {
  const profile = findProfile(fixture.profile);
  const keep: readonly ChannelRole[] = ["pan", "pan-fine", "tilt", "tilt-fine"];
  dmxUniverse.write(
    fixture.output,
    fixture.address,
    profile.channels.map((definition, index) =>
      keep.includes(definition.role) ? dmxUniverse.level(fixture.output, fixture.address + index) : 0,
    ),
  );
};
