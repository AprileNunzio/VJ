import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { AppError } from "../errors/app-error.ts";
import { KERNEL_EVENT_CHANNEL, type CommandMap, type KernelEvent } from "./contracts.ts";
import { httpCall, httpEvents } from "./http-bridge.ts";

export const call = async <K extends keyof CommandMap>(
  command: K,
  args: CommandMap[K]["args"],
): Promise<CommandMap[K]["result"]> => {
  if (!isTauri()) return httpCall(command, args);
  try {
    return await invoke<CommandMap[K]["result"]>(command, args);
  } catch (cause) {
    throw AppError.from(cause);
  }
};

export const onKernelEvent = async (handler: (event: KernelEvent) => void): Promise<() => void> => {
  if (!isTauri()) return httpEvents(handler);
  return listen<KernelEvent>(KERNEL_EVENT_CHANNEL, ({ payload }) => handler(payload));
};
