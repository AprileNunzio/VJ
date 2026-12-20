import type { LightGroup } from "../groups/groups.service.ts";
import type { Fixture } from "../lights/fixtures.service.ts";
import type { StageSelection } from "../shell/routes.ts";

export const scopeFromSelection = (selection: StageSelection | undefined): string => {
  if (selection?.kind === "light") return `light:${selection.id}`;
  if (selection?.kind === "group") return `group:${selection.id}`;
  return "all";
};

export const fixturesForScope = (scope: string, fixtures: readonly Fixture[], groups: readonly LightGroup[]): Fixture[] => {
  const [type, id] = scope.split(":");
  if (type === "light") return fixtures.filter((fixture) => fixture.id === id);
  if (type === "group") {
    const members = new Set(groups.find((group) => group.id === id)?.members ?? []);
    return fixtures.filter((fixture) => members.has(fixture.id));
  }
  return [...fixtures];
};
