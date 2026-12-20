import { type ChannelRole, findProfile, roleIndex } from "../lights/fixture-profiles.ts";
import type { Fixture } from "../lights/fixtures.service.ts";
import { dmxUniverse } from "../lights/universe.ts";

const FRAME_MS = 25;
const PAIRS: readonly (readonly [ChannelRole, ChannelRole])[] = [
  ["pan", "pan-fine"],
  ["tilt", "tilt-fine"],
];

interface Track {
  readonly fixture: Fixture;
  readonly from: readonly number[];
  readonly to: readonly number[];
  readonly pairs: readonly (readonly [number, number])[];
}

let timer: number | undefined;

const current = (fixture: Fixture, length: number): number[] =>
  Array.from({ length }, (_, index) => dmxUniverse.level(fixture.output, fixture.address + index));

const blend = (track: Track, t: number): number[] => {
  const values = track.from.map((start, index) => Math.round(start + ((track.to[index] ?? start) - start) * t));
  track.pairs.forEach(([coarse, fine]) => {
    const start = (track.from[coarse] ?? 0) * 256 + (track.from[fine] ?? 0);
    const end = (track.to[coarse] ?? 0) * 256 + (track.to[fine] ?? 0);
    const raw = Math.round(start + (end - start) * t);
    values[coarse] = raw >> 8;
    values[fine] = raw & 0xff;
  });
  return values;
};

const ease = (t: number): number => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

export const runScene = (targets: ReadonlyMap<Fixture, readonly number[]>, durationMs: number): void => {
  window.clearInterval(timer);
  timer = undefined;
  const tracks: Track[] = [...targets].map(([fixture, to]) => {
    const profile = findProfile(fixture.profile);
    const length = Math.min(profile.channels.length, to.length);
    const pairs = PAIRS.map(([coarse, fine]) => [roleIndex(profile, coarse), roleIndex(profile, fine)] as const).filter(
      ([coarse, fine]) => coarse >= 0 && fine >= 0,
    );
    return { fixture, from: current(fixture, length), to: to.slice(0, length), pairs };
  });
  const apply = (t: number): void =>
    tracks.forEach((track) => dmxUniverse.write(track.fixture.output, track.fixture.address, blend(track, t)));
  if (durationMs <= 0) {
    apply(1);
    return;
  }
  const started = performance.now();
  timer = window.setInterval(() => {
    const progress = Math.min(1, (performance.now() - started) / durationMs);
    apply(ease(progress));
    if (progress >= 1) {
      window.clearInterval(timer);
      timer = undefined;
    }
  }, FRAME_MS);
};

export const snapshot = (fixtures: readonly Fixture[]): Record<string, number[]> =>
  Object.fromEntries(fixtures.map((fixture) => [fixture.id, current(fixture, findProfile(fixture.profile).channels.length)]));
