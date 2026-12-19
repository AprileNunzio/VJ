import { call } from "../../core/ipc/bridge.ts";
import type { SystemInfo } from "../../core/ipc/contracts.ts";

export const loadSystemInfo = (): Promise<SystemInfo> => call("system_info", {});
