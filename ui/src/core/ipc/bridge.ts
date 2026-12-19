import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { AppError } from "../errors/app-error.ts";
import { KERNEL_EVENT_CHANNEL, type CommandMap, type KernelEvent } from "./contracts.ts";

const ensureRuntime = (): void => {
  if (!isTauri()) {
    throw new AppError("runtime_unavailable", "Il motore VJ non è raggiungibile da questa finestra.");
  }
};

export const call = async <K extends keyof CommandMap>(
  command: K,
  args: CommandMap[K]["args"],
): Promise<CommandMap[K]["result"]> => {
  ensureRuntime();
  try {
    return await invoke<CommandMap[K]["result"]>(command, args);
  } catch (cause) {
    throw AppError.from(cause);
  }
};

export const onKernelEvent = async (
  handler: (event: KernelEvent) => void,
): Promise<UnlistenFn> => {
  ensureRuntime();
  return listen<KernelEvent>(KERNEL_EVENT_CHANNEL, ({ payload }) => handler(payload));
};
