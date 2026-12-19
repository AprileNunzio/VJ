import { errorChannel } from "../../../core/errors/error-channel.ts";
import { DEFAULT_SHOW } from "./defaults.ts";
import type { ShowState } from "./model.ts";
import { sanitizeShow } from "./sanitize.ts";

const STORAGE_KEY = "vj.show.v1";

const readStored = (): ShowState | undefined => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? sanitizeShow(JSON.parse(raw)) : undefined;
  } catch (cause) {
    errorChannel.report(cause);
    return undefined;
  }
};

const writeStored = (state: ShowState): void => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (cause) {
    errorChannel.report(cause);
  }
};

type Listener = (state: ShowState) => void;

class ShowStore {
  #state: ShowState = readStored() ?? DEFAULT_SHOW;
  readonly #listeners = new Set<Listener>();

  get state(): ShowState {
    return this.#state;
  }

  update(change: (state: ShowState) => ShowState): void {
    const next = sanitizeShow(change(this.#state));
    if (!next) return;
    this.#state = next;
    writeStored(next);
    this.#listeners.forEach((listener) => listener(next));
  }

  subscribe(listener: Listener): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }
}

export const showStore = new ShowStore();
