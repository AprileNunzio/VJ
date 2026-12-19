import type { NavigationItem } from "../../design-system/components/navigation/navigation-item.ts";

export type RouteId = "devices" | "lights" | "video" | "mapping" | "remote";

export interface RouteDefinition extends NavigationItem {
  readonly id: RouteId;
  readonly upcoming?: string;
}

const DEVICES_ROUTE: RouteDefinition = { id: "devices", label: "Dispositivi", glyph: "◆" };

export const ROUTES: readonly RouteDefinition[] = [
  DEVICES_ROUTE,
  { id: "lights", label: "Luci", glyph: "✦", upcoming: "Universi DMX, fixture, scene e cue." },
  { id: "video", label: "Video", glyph: "▶", upcoming: "Mixer con preview, program e transizioni." },
  { id: "mapping", label: "Mapping", glyph: "▦", upcoming: "Deformazione a griglia, maschere ed edge blending." },
  { id: "remote", label: "Remoto", glyph: "◎", upcoming: "Controllo da telefono e tablet con abbinamento sicuro." },
];

export const resolveRoute = (hash: string): RouteDefinition => {
  const id = hash.replace(/^#\/?/, "");
  return ROUTES.find((route) => route.id === id) ?? DEVICES_ROUTE;
};
