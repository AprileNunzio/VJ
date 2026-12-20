import type { LightGroup } from "../groups/groups.service.ts";
import type { Fixture } from "../lights/fixtures.service.ts";
import type { SceneScope } from "./scenes.service.ts";

export const parseScope = (key: string): SceneScope => {
  const [type, id] = key.split(":");
  if (type === "group" && id) return { type: "group", id };
  if (type === "light" && id) return { type: "light", id };
  return { type: "all" };
};

export const resolveScope = (scope: SceneScope, fixtures: readonly Fixture[], groups: readonly LightGroup[]): Fixture[] => {
  if (scope.type === "all") return [...fixtures];
  if (scope.type === "light") return fixtures.filter((fixture) => fixture.id === scope.id);
  const members = new Set(groups.find((group) => group.id === scope.id)?.members ?? []);
  return fixtures.filter((fixture) => members.has(fixture.id));
};
