import type { NavigationItem } from "../../design-system/components/navigation/navigation-item.ts";

export type RouteId = "devices" | "nodes" | "controllers" | "gallery" | "show" | "lights" | "video" | "library" | "mixer";

export interface RouteDefinition extends NavigationItem {
  readonly id: RouteId;
  readonly upcoming?: string;
}

const DEVICES_ROUTE: RouteDefinition = { id: "devices", label: "Dispositivi", glyph: "◆" };

export const ROUTES: readonly RouteDefinition[] = [
  DEVICES_ROUTE,
  { id: "nodes", label: "Proiettori", glyph: "⌁" },
  { id: "gallery", label: "Galleria", glyph: "✧" },
  { id: "show", label: "Scaletta", glyph: "☰" },
  { id: "lights", label: "Luci", glyph: "✦" },
  { id: "controllers", label: "Controller", glyph: "▦" },
  { id: "video", label: "Video", glyph: "▶" },
  { id: "mixer", label: "Mixer", glyph: "⧉" },
  { id: "library", label: "Catalogo", glyph: "❖" },
];

export const resolveRoute = (hash: string): RouteDefinition => {
  const id = hash.replace(/^#\/?/, "");
  return ROUTES.find((route) => route.id === id) ?? DEVICES_ROUTE;
};
