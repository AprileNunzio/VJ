import { type Fixture, loadFixtures, saveFixtures } from "./fixtures.service.ts";
import { type DmxDevice, listDmxDevices } from "./lights.service.ts";

export interface LightsState {
  readonly fixtures: readonly Fixture[];
  readonly outputs: readonly DmxDevice[];
  readonly loaded: boolean;
}

type Listener = (state: LightsState) => void;

let state: LightsState = { fixtures: [], outputs: [], loaded: false };
const listeners = new Set<Listener>();

const publish = (next: LightsState): void => {
  state = next;
  listeners.forEach((listener) => listener(state));
};

export const lightsStore = {
  get state(): LightsState {
    return state;
  },
  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    listener(state);
    return () => listeners.delete(listener);
  },
  async refresh(): Promise<void> {
    const [fixtures, outputs] = await Promise.all([loadFixtures(), listDmxDevices()]);
    publish({ fixtures, outputs, loaded: true });
  },
  async upsert(fixture: Fixture): Promise<void> {
    const exists = state.fixtures.some((candidate) => candidate.id === fixture.id);
    const fixtures = exists
      ? state.fixtures.map((candidate) => (candidate.id === fixture.id ? fixture : candidate))
      : [...state.fixtures, fixture];
    await saveFixtures(fixtures);
    publish({ ...state, fixtures });
  },
  async remove(id: string): Promise<void> {
    const fixtures = state.fixtures.filter((candidate) => candidate.id !== id);
    await saveFixtures(fixtures);
    publish({ ...state, fixtures });
  },
  fixture(id: string): Fixture | undefined {
    return state.fixtures.find((candidate) => candidate.id === id);
  },
  outputName(id: string): string {
    return state.outputs.find((output) => output.id === id)?.name ?? id;
  },
};
