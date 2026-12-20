import { errorChannel } from "../../core/errors/error-channel.ts";
import { DMX_SLOTS } from "./fixtures.service.ts";
import { sendFrame } from "./lights.service.ts";

const SEND_DELAY_MS = 30;
const MIN_SLOTS = 24;

interface UniverseState {
  readonly slots: Uint8Array;
  length: number;
  timer: number | undefined;
}

type Listener = (output: string) => void;

const universes = new Map<string, UniverseState>();
const listeners = new Set<Listener>();

const universe = (output: string): UniverseState => {
  const existing = universes.get(output);
  if (existing) return existing;
  const created: UniverseState = { slots: new Uint8Array(DMX_SLOTS), length: MIN_SLOTS, timer: undefined };
  universes.set(output, created);
  return created;
};

const clampLevel = (value: number): number => Math.min(255, Math.max(0, Math.round(value)));

const flush = (output: string): void => {
  const state = universe(output);
  state.timer = undefined;
  sendFrame(output, Array.from(state.slots.subarray(0, state.length))).catch((cause: unknown) => errorChannel.report(cause));
};

const schedule = (output: string): void => {
  const state = universe(output);
  if (state.timer !== undefined) return;
  state.timer = window.setTimeout(() => flush(output), SEND_DELAY_MS);
};

export const dmxUniverse = {
  level(output: string, address: number): number {
    return universe(output).slots[address - 1] ?? 0;
  },
  write(output: string, address: number, values: readonly number[]): void {
    const state = universe(output);
    values.forEach((value, offset) => {
      const index = address - 1 + offset;
      if (index >= 0 && index < DMX_SLOTS) state.slots[index] = clampLevel(value);
    });
    state.length = Math.min(DMX_SLOTS, Math.max(state.length, address - 1 + values.length));
    schedule(output);
    listeners.forEach((listener) => listener(output));
  },
  receive(output: string, address: number, values: readonly number[]): void {
    const state = universe(output);
    if (state.timer !== undefined) return;
    state.slots.set(values.slice(0, DMX_SLOTS - address + 1), address - 1);
    state.length = Math.min(DMX_SLOTS, Math.max(state.length, address - 1 + values.length));
    listeners.forEach((listener) => listener(output));
  },
  blackout(outputs: readonly string[]): void {
    outputs.forEach((output) => {
      universe(output).slots.fill(0);
      schedule(output);
      listeners.forEach((listener) => listener(output));
    });
  },
  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};
