import type { Fixture } from "../lights/fixtures.service.ts";
import { applyFrame, restore, snapshot } from "./effect-apply.ts";
import type { EffectDefinition } from "./effect-types.ts";

const TICK_MS = 20;
export const MIN_SPEED = 0.25;
export const MAX_SPEED = 4;

export interface EngineState {
  readonly effect: EffectDefinition | undefined;
  readonly speed: number;
  readonly lights: number;
}

type Listener = (state: EngineState) => void;

interface Run {
  readonly effect: EffectDefinition;
  readonly fixtures: readonly Fixture[];
  readonly saved: ReadonlyMap<Fixture, readonly number[]>;
  elapsed: number;
  last: number;
}

let run: Run | undefined;
let timer: number | undefined;
let speed = 1;
const listeners = new Set<Listener>();

const current = (): EngineState => ({ effect: run?.effect, speed, lights: run?.fixtures.length ?? 0 });

const publish = (): void => {
  const state = current();
  listeners.forEach((listener) => listener(state));
};

const tick = (): void => {
  if (!run) return;
  const now = performance.now();
  run.elapsed += ((now - run.last) / 1000) * speed;
  run.last = now;
  const { effect, fixtures, saved, elapsed } = run;
  fixtures.forEach((fixture, index) => {
    applyFrame(fixture, effect.frame({ t: elapsed, index, count: fixtures.length }), saved.get(fixture) ?? []);
  });
};

const clear = (): void => {
  window.clearInterval(timer);
  timer = undefined;
};

export const effectEngine = {
  get state(): EngineState {
    return current();
  },
  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    listener(current());
    return () => listeners.delete(listener);
  },
  start(effect: EffectDefinition, fixtures: readonly Fixture[]): void {
    const previous = run?.saved;
    clear();
    const saved = new Map(fixtures.map((fixture) => [fixture, previous?.get(fixture) ?? snapshot(fixture)] as const));
    run?.fixtures.filter((fixture) => !saved.has(fixture)).forEach((fixture) => restore(fixture, previous?.get(fixture) ?? []));
    run = { effect, fixtures, saved, elapsed: 0, last: performance.now() };
    tick();
    timer = window.setInterval(tick, TICK_MS);
    publish();
  },
  setSpeed(value: number): void {
    speed = Math.min(MAX_SPEED, Math.max(MIN_SPEED, value));
    publish();
  },
  stop(): void {
    clear();
    run?.fixtures.forEach((fixture) => restore(fixture, run?.saved.get(fixture) ?? []));
    run = undefined;
    publish();
  },
  halt(): void {
    clear();
    run = undefined;
    publish();
  },
};
