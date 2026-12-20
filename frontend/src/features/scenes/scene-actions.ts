import { type ChannelRole, findProfile, roleIndex } from "../lights/fixture-profiles.ts";
import type { Fixture } from "../lights/fixtures.service.ts";
import { hasColor } from "../lights/light-actions.ts";
import { hasPosition } from "../lights/position.ts";
import { dmxUniverse } from "../lights/universe.ts";
import { type BuiltinColor, type BuiltinPosition, colorRoles, positionRoles, withRoles } from "./builtin-scenes.ts";
import { runScene } from "./scene-runner.ts";
import { type RoleValues, SCENE_ROLES, type Scene, type SceneKind } from "./scenes.service.ts";

const capable = (kind: SceneKind, fixture: Fixture): boolean =>
  kind === "color" ? hasColor(fixture) : hasPosition(findProfile(fixture.profile));

export const runBuiltinColor = (scene: BuiltinColor, fixtures: readonly Fixture[], fadeMs: number): void => {
  const targets = fixtures.filter((fixture) => capable("color", fixture));
  runScene(new Map(targets.map((fixture) => [fixture, withRoles(fixture, colorRoles(scene, fixture))] as const)), fadeMs);
};

export const runBuiltinPosition = (scene: BuiltinPosition, fixtures: readonly Fixture[], fadeMs: number): void => {
  const targets = fixtures.filter((fixture) => capable("position", fixture));
  runScene(new Map(targets.map((fixture) => [fixture, withRoles(fixture, positionRoles(scene))] as const)), fadeMs);
};

export const runSaved = (scene: Scene, fixtures: readonly Fixture[], fadeMs: number): void => {
  const targets = new Map<Fixture, readonly number[]>();
  fixtures.forEach((fixture) => {
    const roles = scene.values[fixture.id];
    if (roles) targets.set(fixture, withRoles(fixture, roles));
  });
  runScene(targets, fadeMs);
};

export const captureValues = (kind: SceneKind, fixtures: readonly Fixture[]): Record<string, RoleValues> => {
  const result: Record<string, RoleValues> = {};
  fixtures.forEach((fixture) => {
    if (!capable(kind, fixture)) return;
    const profile = findProfile(fixture.profile);
    const roles: Partial<Record<ChannelRole, number>> = {};
    SCENE_ROLES[kind].forEach((role) => {
      const index = roleIndex(profile, role);
      if (index >= 0) roles[role] = dmxUniverse.level(fixture.output, fixture.address + index);
    });
    result[fixture.id] = roles;
  });
  return result;
};

export const hasCapable = (kind: SceneKind, fixtures: readonly Fixture[]): boolean => fixtures.some((fixture) => capable(kind, fixture));
