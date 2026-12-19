import { call, onKernelEvent } from "../../core/ipc/bridge.ts";
import type { KernelEvent, ModuleDescriptor } from "../../core/ipc/contracts.ts";

export const listModules = (): Promise<ModuleDescriptor[]> => call("modules_list", {});

export const startModule = async (id: string): Promise<void> => {
  await call("modules_start", { id });
};

export const stopModule = async (id: string): Promise<void> => {
  await call("modules_stop", { id });
};

const REFRESHING_EVENTS = new Set<KernelEvent["type"]>(["moduleRegistered", "moduleStateChanged", "moduleFault"]);

export const watchModules = (onChange: () => void): Promise<() => void> =>
  onKernelEvent((event) => {
    if (REFRESHING_EVENTS.has(event.type)) onChange();
  });
