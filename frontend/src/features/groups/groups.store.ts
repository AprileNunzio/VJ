import { type LightGroup, loadGroups, saveGroups } from "./groups.service.ts";

export interface GroupsState {
  readonly groups: readonly LightGroup[];
  readonly loaded: boolean;
}

type Listener = (state: GroupsState) => void;

let state: GroupsState = { groups: [], loaded: false };
const listeners = new Set<Listener>();

const publish = (next: GroupsState): void => {
  state = next;
  listeners.forEach((listener) => listener(state));
};

export const groupsStore = {
  get state(): GroupsState {
    return state;
  },
  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    listener(state);
    return () => listeners.delete(listener);
  },
  async refresh(): Promise<void> {
    publish({ groups: await loadGroups(), loaded: true });
  },
  async upsert(group: LightGroup): Promise<void> {
    const exists = state.groups.some((candidate) => candidate.id === group.id);
    const groups = exists ? state.groups.map((candidate) => (candidate.id === group.id ? group : candidate)) : [...state.groups, group];
    await saveGroups(groups);
    publish({ ...state, groups });
  },
  async remove(id: string): Promise<void> {
    const groups = state.groups.filter((candidate) => candidate.id !== id);
    await saveGroups(groups);
    publish({ ...state, groups });
  },
  group(id: string): LightGroup | undefined {
    return state.groups.find((candidate) => candidate.id === id);
  },
};
