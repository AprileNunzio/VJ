import type { NavigationItem } from "../../design-system/components/navigation/navigation-item.ts";

export type RouteId = "devices" | "nodes" | "gallery" | "show" | "lights" | "video";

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
  { id: "lights", label: "Luci", glyph: "✦", upcoming: "Universi DMX, fixture, scene e cue." },
  { id: "video", label: "Video", glyph: "▶", upcoming: "Mixer con preview, program, transizioni e mapping." },
];

export const resolveRoute = (hash: string): RouteDefinition => {
  const id = hash.replace(/^#\/?/, "");
  return ROUTES.find((route) => route.id === id) ?? DEVICES_ROUTE;
};
