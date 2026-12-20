import { WHITE, css, noise, triangle } from "./effect-math.ts";
import type { EffectContext, EffectDefinition, EffectFrame, Rgb } from "./effect-types.ts";

type Motion = (context: EffectContext) => readonly [number, number];

const move = (id: string, name: string, motion: Motion, color: Rgb = WHITE): EffectDefinition => ({
  id,
  name,
  category: "movimento",
  swatch: css(color),
  frame: (context): EffectFrame => {
    const [pan, tilt] = motion(context);
    return { level: 1, color, pan, tilt };
  },
});

const spreadOf = ({ index, count }: EffectContext): number => (count > 1 ? index / (count - 1) - 0.5 : 0);

export const MOVIMENTO: readonly EffectDefinition[] = [
  move("moto-cerchio", "Cerchio", ({ t }) => [0.5 + 0.12 * Math.cos(t * 1.5), 0.5 + 0.1 * Math.sin(t * 1.5)]),
  move("moto-cerchio-ampio", "Cerchio ampio", ({ t }) => [0.5 + 0.28 * Math.cos(t), 0.5 + 0.2 * Math.sin(t)]),
  move("moto-cerchio-veloce", "Cerchio veloce", ({ t }) => [0.5 + 0.15 * Math.cos(t * 4), 0.5 + 0.12 * Math.sin(t * 4)]),
  move("moto-otto", "Otto", ({ t }) => [0.5 + 0.25 * Math.sin(t), 0.5 + 0.12 * Math.sin(t * 2)]),
  move("moto-ventaglio", "Ventaglio", ({ t, ...rest }) => [0.5 + spreadOf({ t, ...rest }) * (0.5 + 0.5 * Math.sin(t * 0.8)), 0.45]),
  move("moto-ventaglio-alto", "Ventaglio verso l'alto", (context) => [0.5 + spreadOf(context) * 0.8, 0.3 + 0.1 * Math.sin(context.t)]),
  move("moto-pan", "Spazzata laterale", ({ t }) => [0.15 + 0.7 * triangle(t * 0.2), 0.5]),
  move("moto-pan-veloce", "Spazzata laterale veloce", ({ t }) => [0.15 + 0.7 * triangle(t * 0.6), 0.5]),
  move("moto-tilt", "Spazzata verticale", ({ t }) => [0.5, 0.2 + 0.6 * triangle(t * 0.25)]),
  move("moto-onda", "Onda", ({ t, index }) => [0.5 + 0.25 * Math.sin(t + index), 0.5 + 0.12 * Math.sin(t * 2 + index)]),
  move("moto-scansione", "Scansione", ({ t }) => {
    const row = Math.floor(t * 0.15) % 3;
    return [0.15 + 0.7 * triangle(t * 0.45), 0.35 + row * 0.12];
  }),
  move("moto-casuale", "Posizioni casuali", ({ t, index }) => {
    const step = Math.floor(t * 0.7);
    return [0.2 + 0.6 * noise(step * 7 + index * 3), 0.3 + 0.4 * noise(step * 11 + index * 5)];
  }),
  move("moto-scatti", "Scatti rapidi", ({ t, index }) => {
    const step = Math.floor(t * 3);
    return [0.2 + 0.6 * noise(step * 13 + index), 0.3 + 0.4 * noise(step * 17 + index * 2)];
  }),
  move("moto-tremolo", "Tremolo", ({ t }) => [0.5 + 0.02 * Math.sin(t * 30), 0.5]),
  move("moto-cenno", "Cenno", ({ t }) => [0.5, 0.45 + 0.15 * Math.sin(t * 3)]),
  move("moto-diamante", "Diamante", ({ t }) => [0.5 + 0.2 * (2 * triangle(t * 0.25) - 1), 0.5 + 0.2 * (2 * triangle(t * 0.25 + 0.25) - 1)]),
  move("moto-spirale", "Spirale", ({ t }) => {
    const radius = 0.05 + 0.2 * triangle(t * 0.08);
    return [0.5 + radius * Math.cos(t * 2), 0.5 + radius * 0.8 * Math.sin(t * 2)];
  }),
  move("moto-specchio", "Specchio", ({ t, index }) => [0.5 + (index % 2 ? -1 : 1) * 0.25 * Math.sin(t * 0.8), 0.5]),
  move("moto-incrocio", "Incrocio dei raggi", ({ t, index }) => [0.5 + (index % 2 ? -1 : 1) * 0.3 * triangle(t * 0.25), 0.5]),
];
