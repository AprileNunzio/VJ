import { AppError } from "../../core/errors/app-error.ts";
import { apiFetch, apiJson } from "../../core/ipc/http-bridge.ts";

export interface DisplayInfo {
  readonly id: string;
  readonly name: string;
  readonly width: number;
  readonly height: number;
  readonly x: number;
  readonly y: number;
  readonly primary: boolean;
}

export const DEFAULT_CANVAS = { width: 1920, height: 1080 } as const;

const settingKey = (deviceId: string): string => `output-display-${deviceId}`;

export const listDisplays = (): Promise<DisplayInfo[]> => apiJson<DisplayInfo[]>("/displays");

export const loadSelectedDisplay = async (deviceId: string): Promise<string | undefined> => {
  let value: unknown;
  try {
    value = await apiJson<unknown>(`/settings/${encodeURIComponent(settingKey(deviceId))}`);
  } catch (cause) {
    if (AppError.from(cause).code === "not_found") return undefined;
    throw cause;
  }
  return typeof value === "string" ? value : undefined;
};

export const saveSelectedDisplay = async (deviceId: string, displayId: string): Promise<void> => {
  await apiFetch(`/settings/${encodeURIComponent(settingKey(deviceId))}`, {
    method: "PUT",
    body: JSON.stringify(displayId),
  });
};
