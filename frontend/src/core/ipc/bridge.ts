import { httpCall, httpEvents } from "./http-bridge.ts";
import type { CommandMap, KernelEvent } from "./contracts.ts";

export const call = <K extends keyof CommandMap>(
  command: K,
  args: CommandMap[K]["args"],
): Promise<CommandMap[K]["result"]> => httpCall(command, args);

export const onKernelEvent = (handler: (event: KernelEvent) => void): Promise<() => void> =>
  Promise.resolve(httpEvents(handler));
