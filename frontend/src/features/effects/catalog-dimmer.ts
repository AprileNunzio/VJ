import { WARM, WHITE, css, fract, noise, saw, sine, triangle } from "./effect-math.ts";
import type { EffectContext, EffectDefinition, EffectFrame, Rgb } from "./effect-types.ts";

const shape = (id: string, name: string, level: (context: EffectContext) => number, color?: Rgb): EffectDefinition => ({
  id,
  name,
  category: "dimmer",
  swatch: css(color ?? WHITE),
  frame: (context): EffectFrame => (color ? { level: level(context), color } : { level: level(context) }),
});

const offset = ({ index, count }: EffectContext): number => index / Math.max(1, count);

export const DIMMER: readonly EffectDefinition[] = [
  shape("respiro-lento", "Respiro lento", ({ t }) => sine(t * 0.2)),
  shape("respiro", "Respiro", ({ t }) => sine(t * 0.5)),
  shape("respiro-veloce", "Respiro veloce", ({ t }) => sine(t * 1.2)),
  shape("onda-luce", "Onda di luce", (context) => sine(context.t * 0.5 + offset(context))),
  shape("onda-luce-veloce", "Onda di luce veloce", (context) => sine(context.t * 1.5 + offset(context))),
  shape("rampa-su", "Rampa in salita", ({ t }) => saw(t * 0.5)),
  shape("rampa-giu", "Rampa in discesa", ({ t }) => 1 - saw(t * 0.5)),
  shape("triangolo", "Triangolo", ({ t }) => triangle(t * 0.5)),
  shape("tremolo", "Tremolo", ({ t }) => 0.5 + 0.5 * Math.sin(t * 40) * 0.5),
  shape("candela-dimmer", "Candela", ({ t, index }) => 0.6 + 0.4 * noise(Math.floor(t * 14) + index * 97), WARM),
  shape("scintille", "Scintille", ({ t, index }) => (noise(Math.floor(t * 12) * 3 + index * 41) > 0.8 ? 1 : 0.05)),
  shape("dissolvenza-alterna", "Dissolvenza alternata", ({ t, index }) => sine(t * 0.4 + (index % 2) * 0.5)),
  shape("pulsazione-doppia", "Pulsazione doppia", ({ t }) => Math.max(sine(fract(t * 0.8) * 2), 0) * 0.5 + 0.5 * sine(t * 1.6)),
];
