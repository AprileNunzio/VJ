import { Clapperboard, Grid3x3, RefreshCw, Settings, SlidersHorizontal, Sparkles } from "lucide";
import type { NavigationItem } from "../../design-system/components/navigation/navigation-item.ts";

export type RouteId = "stage" | "gallery" | "mixer" | "controllers" | "sync" | "system";

export type ProjectorTab = "screen" | "zones" | "show" | "video";

export type StageSelection =
  | { readonly kind: "projectors" }
  | { readonly kind: "projector"; readonly id: string; readonly tab: ProjectorTab }
  | { readonly kind: "new-projector" }
  | { readonly kind: "lights" }
  | { readonly kind: "light"; readonly id: string; readonly editing: boolean }
  | { readonly kind: "new-light" }
  | { readonly kind: "group"; readonly id: string; readonly editing: boolean }
  | { readonly kind: "new-group" };

export interface RouteDefinition extends NavigationItem {
  readonly id: RouteId;
}

export interface AppLocation {
  readonly output?: true;
  readonly route: RouteDefinition;
  readonly selection?: StageSelection;
  readonly section?: string;
}

const STAGE_ROUTE: RouteDefinition = { id: "stage", label: "Palco", icon: Clapperboard };

export const ROUTES: readonly RouteDefinition[] = [
  STAGE_ROUTE,
  { id: "gallery", label: "Galleria", icon: Sparkles },
  { id: "mixer", label: "Mixer", icon: SlidersHorizontal },
  { id: "controllers", label: "Controller", icon: Grid3x3 },
  { id: "sync", label: "Sync", icon: RefreshCw },
  { id: "system", label: "Sistema", icon: Settings },
];

export const PROJECTOR_TABS: readonly { readonly id: ProjectorTab; readonly label: string; readonly step?: number }[] = [
  { id: "screen", label: "Schermo", step: 1 },
  { id: "zones", label: "Mapping e zone", step: 2 },
  { id: "show", label: "Playlist", step: 3 },
  { id: "video", label: "Avanzate" },
];

const ID = /^[a-z0-9-]{1,48}$/;
const LEGACY_STEPS: Readonly<Record<string, ProjectorTab>> = { screen: "screen", zones: "zones", show: "show" };

const projectorTab = (value: string | undefined): ProjectorTab =>
  PROJECTOR_TABS.find((tab) => tab.id === value)?.id ?? "screen";

const stage = (selection?: StageSelection): AppLocation => (selection ? { route: STAGE_ROUTE, selection } : { route: STAGE_ROUTE });

export const projectorHash = (id: string, tab: ProjectorTab): string => `#/stage/projector/${id}/${tab}`;

export const lightHash = (id: string): string => `#/stage/light/${id}`;

export const groupHash = (id: string): string => `#/stage/group/${id}`;

export const resolveLocation = (hash: string): AppLocation => {
  const [head, kind, id, extra] = hash.replace(/^#\/?/, "").split("/");
  if (head === "output") return { route: STAGE_ROUTE, output: true };
  if (head === "device" && kind && ID.test(kind)) return stage({ kind: "projector", id: kind, tab: LEGACY_STEPS[id ?? ""] ?? "screen" });
  if (head === "video") return stage({ kind: "projector", id: "local", tab: "video" });
  if (head === "stage") {
    if (kind === "projector" && id && ID.test(id)) return stage({ kind: "projector", id, tab: projectorTab(extra) });
    if (kind === "light" && id && ID.test(id)) return stage({ kind: "light", id, editing: extra === "edit" });
    if (kind === "group" && id && ID.test(id)) return stage({ kind: "group", id, editing: extra === "edit" });
    if (kind === "new-light") return stage({ kind: "new-light" });
    if (kind === "new-group") return stage({ kind: "new-group" });
    if (kind === "new-projector") return stage({ kind: "new-projector" });
    if (kind === "projectors") return stage({ kind: "projectors" });
    if (kind === "lights") return stage({ kind: "lights" });
    return stage();
  }
  if (head === "system") {
    const route = ROUTES.find((candidate) => candidate.id === "system") ?? STAGE_ROUTE;
    return kind ? { route, section: kind } : { route };
  }
  const route = ROUTES.find((candidate) => candidate.id === head);
  return route ? { route } : stage();
};
