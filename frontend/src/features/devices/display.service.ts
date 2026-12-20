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
  const response = await apiFetch(`/settings/${encodeURIComponent(settingKey(deviceId))}`).catch(() => undefined);
  if (!response?.ok) return undefined;
  const value: unknown = await response.json();
  return typeof value === "string" ? value : undefined;
};

export const saveSelectedDisplay = async (deviceId: string, displayId: string): Promise<void> => {
  await apiFetch(`/settings/${encodeURIComponent(settingKey(deviceId))}`, {
    method: "PUT",
    body: JSON.stringify(displayId),
  });
};
