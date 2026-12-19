import { isTauri } from "@tauri-apps/api/core";
import { AppError } from "../../core/errors/app-error.ts";
import { call } from "../../core/ipc/bridge.ts";
import type { SystemInfo } from "../../core/ipc/contracts.ts";
import { session } from "../../core/ipc/session.ts";

export type BootOutcome =
  | { readonly online: true; readonly info: SystemInfo }
  | { readonly online: false; readonly needsLogin: boolean };

export const boot = async (): Promise<BootOutcome> => {
  if (!isTauri() && !session.token()) return { online: false, needsLogin: true };
  try {
    return { online: true, info: await call("system_info", {}) };
  } catch (cause) {
    const error = AppError.from(cause);
    return { online: false, needsLogin: error.code === "unauthorized" };
  }
};
