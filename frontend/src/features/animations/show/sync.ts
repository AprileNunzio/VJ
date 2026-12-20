import { errorChannel } from "../../../core/errors/error-channel.ts";
import { onKernelEvent } from "../../../core/ipc/bridge.ts";
import type { ZoneCommand } from "../../../core/ipc/contracts.ts";
import { apiFetch, apiJson } from "../../../core/ipc/http-bridge.ts";
import type { ShowState, ZoneConfig } from "./model.ts";
import { sanitizeShow } from "./sanitize.ts";
import { showStore } from "./store.ts";

export const ZONE_COMMAND_EVENT = "vj:zone-command";

export interface ZoneCommandDetail {
  readonly zone: string;
  readonly command: ZoneCommand;
}

interface RemoteZone {
  readonly id: string;
  readonly name: string;
  readonly loopMode: ZoneConfig["loop"];
  readonly audio: boolean;
  readonly entries: ZoneConfig["entries"];
  readonly mapping?: ZoneConfig["mapping"] | null;
}

const toRemote = (zone: ZoneConfig): RemoteZone => ({
  id: zone.id,
  name: zone.name,
  loopMode: zone.loop,
  audio: zone.audio,
  entries: zone.entries,
  mapping: zone.mapping ?? null,
});

const fromRemote = (zones: readonly RemoteZone[]): ShowState | undefined =>
  sanitizeShow({
    version: 1,
    zones: zones.map((zone) => ({
      id: zone.id,
      name: zone.name,
      loop: zone.loopMode,
      audio: zone.audio,
      entries: zone.entries,
      mapping: zone.mapping,
    })),
  });

const PUSH_DELAY_MS = 400;

export const startShowSync = async (): Promise<() => void> => {
  let applyingRemote = false;
  let timer: number | undefined;

  const pull = async (): Promise<void> => {
    const remote = fromRemote(await apiJson<RemoteZone[]>("/zones"));
    if (!remote) return;
    applyingRemote = true;
    showStore.update(() => remote);
    applyingRemote = false;
  };

  const push = async (state: ShowState): Promise<void> => {
    await apiFetch("/zones", { method: "PUT", body: JSON.stringify(state.zones.map(toRemote)) });
  };

  const guarded = (task: Promise<void>): void => {
    task.catch((cause: unknown) => errorChannel.report(cause));
  };

  const initial = await apiJson<RemoteZone[]>("/zones");
  if (initial.length === 0) guarded(push(showStore.state));
  else await pull();

  const unsubscribe = showStore.subscribe((state) => {
    if (applyingRemote) return;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => guarded(push(state)), PUSH_DELAY_MS);
  });

  const stopEvents = await onKernelEvent((event) => {
    if (event.type === "zonesChanged") guarded(pull());
    if (event.type === "zoneCommand") {
      window.dispatchEvent(
        new CustomEvent<ZoneCommandDetail>(ZONE_COMMAND_EVENT, { detail: { zone: event.zone, command: event.command } }),
      );
    }
  });

  return () => {
    window.clearTimeout(timer);
    unsubscribe();
    stopEvents();
  };
};
