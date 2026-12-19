import type { AudioBus } from "./audio-bus.ts";

export type AnimationCategory = "christmas" | "newYear" | "modern";

export interface AnimationContext {
  readonly width: number;
  readonly height: number;
  readonly audio: AudioBus;
  readonly random: () => number;
}

export interface AnimationInstance {
  update(dt: number): void;
  render(g: CanvasRenderingContext2D): void;
  resize(width: number, height: number): void;
  dispose(): void;
}

export interface AnimationDefinition {
  readonly id: string;
  readonly name: string;
  readonly category: AnimationCategory;
  readonly description: string;
  readonly accent: string;
  readonly create: (context: AnimationContext) => AnimationInstance;
}

export const CATEGORY_LABELS: Readonly<Record<AnimationCategory, string>> = {
  christmas: "Natale",
  newYear: "Capodanno",
  modern: "Moderne",
};
