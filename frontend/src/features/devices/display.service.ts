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

export interface OutputResolution {
  readonly width: number;
  readonly height: number;
}

export const DEFAULT_CANVAS = { width: 1920, height: 1080 } as const;

export const RESOLUTION_PRESETS: readonly { readonly id: string; readonly label: string; readonly value: OutputResolution | null }[] = [
  { id: "auto", label: "Auto (nativo)", value: null },
  { id: "720p", label: "1280×720", value: { width: 1280, height: 720 } },
  { id: "1080p", label: "1920×1080", value: { width: 1920, height: 1080 } },
  { id: "1440p", label: "2560×1440 (2K)", value: { width: 2560, height: 1440 } },
  { id: "4k", label: "3840×2160 (4K)", value: { width: 3840, height: 2160 } },
  { id: "xga", label: "1024×768", value: { width: 1024, height: 768 } },
];

const settingKey = (deviceId: string): string => `output-display-${deviceId}`;
const resolutionKey = (deviceId: string): string => `output-resolution-${deviceId}`;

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

export const loadOutputResolution = async (deviceId: string): Promise<OutputResolution | null> => {
  try {
    const value = await apiJson<unknown>(`/settings/${encodeURIComponent(resolutionKey(deviceId))}`);
    if (value && typeof value === "object" && "width" in value && "height" in value) {
      const width = Number((value as { width: unknown }).width);
      const height = Number((value as { height: unknown }).height);
      if (Number.isFinite(width) && Number.isFinite(height) && width >= 320 && height >= 240) {
        return { width: Math.round(width), height: Math.round(height) };
      }
    }
  } catch (cause) {
    if (AppError.from(cause).code === "not_found") return null;
    throw cause;
  }
  return null;
};

export const saveOutputResolution = async (deviceId: string, resolution: OutputResolution | null): Promise<void> => {
  await apiFetch(`/settings/${encodeURIComponent(resolutionKey(deviceId))}`, {
    method: "PUT",
    body: JSON.stringify(resolution),
  });
};
