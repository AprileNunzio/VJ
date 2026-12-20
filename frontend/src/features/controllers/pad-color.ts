import type { EngineFixture, Levels, Pad } from "./controllers.service.ts";

export const DEFAULT_COLOR = "#ffffff";

const PARTS = ["red", "green", "blue"] as const;

export const colorLevels = (fixture: EngineFixture, color: string): Levels => {
  const functions = new Set(fixture.profile.channels.map((channel) => channel.function));
  const rgb = [1, 3, 5].map((start) => Number.parseInt(color.slice(start, start + 2), 16));
  const white = functions.has("white") ? Math.min(...rgb) : 0;
  const mix: [string, number][] = [
    ...PARTS.map((part, index): [string, number] => [part, (rgb[index] ?? 0) - white]),
    ["white", white],
  ];
  return Object.fromEntries(mix.filter(([name]) => functions.has(name)));
};

export const levelsColor = (levels: Levels): string | undefined => {
  if (PARTS.every((part) => levels[part] === undefined)) return undefined;
  const white = levels["white"] ?? 0;
  return `#${PARTS.map((part) => Math.min(255, (levels[part] ?? 0) + white).toString(16).padStart(2, "0")).join("")}`;
};

export const recolor = (fixture: EngineFixture, pad: Pad, color: string): Pad => {
  const tinted = levelsColor(pad.levels) !== undefined;
  return { ...pad, color, levels: tinted ? { ...pad.levels, ...colorLevels(fixture, color) } : pad.levels };
};

export const colorPad = (fixture: EngineFixture, color: string): Pick<Pad, "label" | "color" | "levels"> => {
  const dimmer = fixture.profile.channels.some((channel) => channel.function === "dimmer");
  return { label: "Colore", color, levels: { ...colorLevels(fixture, color), ...(dimmer ? { dimmer: 255 } : {}) } };
};
