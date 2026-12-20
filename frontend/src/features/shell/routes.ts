import type { NavigationItem } from "../../design-system/components/navigation/navigation-item.ts";

export type RouteId = "devices" | "gallery" | "library" | "video" | "mixer" | "lights" | "controllers";

export type DeviceStep = "screen" | "zones" | "show";

export interface RouteDefinition extends NavigationItem {
  readonly id: RouteId;
  readonly upcoming?: string;
}

export interface AppLocation {
  readonly route: RouteDefinition;
  readonly device?: { readonly id: string; readonly step: DeviceStep };
}

const DEVICES_ROUTE: RouteDefinition = { id: "devices", label: "Dispositivi", glyph: "◆" };

export const ROUTES: readonly RouteDefinition[] = [
  DEVICES_ROUTE,
  { id: "gallery", label: "Galleria", glyph: "✧" },
  { id: "library", label: "Catalogo", glyph: "❖" },
  { id: "video", label: "Video", glyph: "▶" },
  { id: "mixer", label: "Mixer", glyph: "⧉" },
  { id: "lights", label: "Luci", glyph: "✦" },
  { id: "controllers", label: "Controller", glyph: "▦" },
];

export const DEVICE_STEPS: readonly { readonly id: DeviceStep; readonly label: string }[] = [
  { id: "screen", label: "Schermo" },
  { id: "zones", label: "Zone" },
  { id: "show", label: "Scaletta" },
];

const DEVICE_ID = /^[a-z0-9-]{1,48}$/;

export const resolveLocation = (hash: string): AppLocation => {
  const path = hash.replace(/^#\/?/, "");
  const [head, id, step] = path.split("/");
  if (head === "device" && id && DEVICE_ID.test(id)) {
    const found = DEVICE_STEPS.find((candidate) => candidate.id === step)?.id ?? "screen";
    return { route: DEVICES_ROUTE, device: { id, step: found } };
  }
  return { route: ROUTES.find((route) => route.id === head) ?? DEVICES_ROUTE };
};
