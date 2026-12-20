import { type DisplayInfo, listDisplays, loadSelectedDisplay } from "../devices/display.service.ts";
import { type RemoteNodeView, listNodes } from "../nodes/nodes.service.ts";

export const LOCAL_PROJECTOR = "local";

export interface ProjectorView {
  readonly id: string;
  readonly name: string;
  readonly detail: string;
  readonly remote: boolean;
  readonly url?: string;
  readonly display?: DisplayInfo;
}

export interface ProjectorsState {
  readonly projectors: readonly ProjectorView[];
  readonly loaded: boolean;
}

type Listener = (state: ProjectorsState) => void;

let state: ProjectorsState = { projectors: [], loaded: false };
const listeners = new Set<Listener>();

const localProjector = (displays: readonly DisplayInfo[], selected: string | undefined): ProjectorView => {
  const display = displays.find((candidate) => candidate.id === selected) ?? displays.find((candidate) => candidate.primary) ?? displays[0];
  const detail = display ? `${display.name} · ${display.width}×${display.height}` : "Nessuno schermo rilevato";
  return display
    ? { id: LOCAL_PROJECTOR, name: "Questo computer", detail, remote: false, display }
    : { id: LOCAL_PROJECTOR, name: "Questo computer", detail, remote: false };
};

const remoteProjector = (node: RemoteNodeView): ProjectorView => ({
  id: node.id,
  name: node.name,
  detail: "Proiettore remoto",
  remote: true,
  url: node.url,
});

export const projectorsStore = {
  get state(): ProjectorsState {
    return state;
  },
  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    listener(state);
    return () => listeners.delete(listener);
  },
  async refresh(): Promise<void> {
    const [displays, selected, nodes] = await Promise.all([listDisplays(), loadSelectedDisplay(LOCAL_PROJECTOR), listNodes()]);
    state = { projectors: [localProjector(displays, selected), ...nodes.map(remoteProjector)], loaded: true };
    listeners.forEach((listener) => listener(state));
  },
  projector(id: string): ProjectorView | undefined {
    return state.projectors.find((candidate) => candidate.id === id);
  },
};
