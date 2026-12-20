import { BLUE, CYAN, MAGENTA, ORANGE, RED, WHITE, YELLOW, clamp, css, fract, hsv, noise, triangle } from "./effect-math.ts";
import type { EffectContext, EffectDefinition, EffectFrame, Rgb } from "./effect-types.ts";

type Head = (context: EffectContext, steps: number) => number;
type Tint = Rgb | ((context: EffectContext) => Rgb);

const distance = (index: number, head: number, count: number): number => {
  const direct = Math.abs(index - head);
  return Math.min(direct, count - direct);
};

const chase = (id: string, name: string, color: Tint, head: Head, width = 1, trail = 0): EffectDefinition => ({
  id,
  name,
  category: "chase",
  swatch: css(typeof color === "function" ? hsv(0.3) : color),
  frame: (context): EffectFrame => {
    const position = head(context, context.count);
    const gap = distance(context.index, position, context.count);
    const level = gap < width ? 1 : trail > 0 ? clamp(1 - (gap - width + 1) / (trail + 1)) ** 2 : 0;
    return { level, color: typeof color === "function" ? color(context) : color };
  },
});

const forward = (hz: number): Head => ({ t }, steps) => Math.floor(t * hz) % steps;
const backward = (hz: number): Head => ({ t }, steps) => (steps - 1 - (Math.floor(t * hz) % steps) + steps) % steps;
const bounce = (hz: number): Head => ({ t }, steps) => Math.round(triangle((t * hz) / Math.max(1, 2 * (steps - 1))) * (steps - 1));
const random = (hz: number): Head => ({ t }, steps) => Math.floor(noise(Math.floor(t * hz) * 11) * steps);
const smooth = (hz: number): Head => ({ t }, steps) => fract((t * hz) / steps) * steps;

const parity = (id: string, name: string, hz: number, color: Rgb): EffectDefinition => ({
  id,
  name,
  category: "chase",
  swatch: css(color),
  frame: ({ t, index }): EffectFrame => ({ level: (Math.floor(t * hz) + index) % 2 === 0 ? 1 : 0, color }),
});

const spread = (id: string, name: string, hz: number, outward: boolean, color: Rgb): EffectDefinition => ({
  id,
  name,
  category: "chase",
  swatch: css(color),
  frame: ({ t, index, count }): EffectFrame => {
    const middle = (count - 1) / 2;
    const ring = Math.round(Math.abs(index - middle));
    const rings = Math.floor(middle) + 1;
    const step = Math.floor(t * hz) % rings;
    return { level: ring === (outward ? step : rings - 1 - step) ? 1 : 0, color };
  },
});

const pairs = (id: string, name: string, hz: number, color: Rgb): EffectDefinition => ({
  id,
  name,
  category: "chase",
  swatch: css(color),
  frame: ({ t, index, count }): EffectFrame => {
    const groups = Math.max(1, Math.ceil(count / 2));
    return { level: Math.floor(index / 2) === Math.floor(t * hz) % groups ? 1 : 0, color };
  },
});

export const CHASE: readonly EffectDefinition[] = [
  chase("sequenza-avanti", "Sequenza avanti", WHITE, forward(4)),
  chase("sequenza-indietro", "Sequenza indietro", WHITE, backward(4)),
  chase("sequenza-rimbalzo", "Sequenza rimbalzo", WHITE, bounce(4)),
  chase("sequenza-casuale", "Sequenza casuale", WHITE, random(5)),
  chase("sequenza-veloce", "Sequenza veloce", WHITE, forward(10)),
  chase("sequenza-lenta", "Sequenza lenta", WHITE, forward(1.5)),
  chase("sequenza-cometa", "Cometa", CYAN, smooth(6), 1, 3),
  chase("sequenza-cometa-rossa", "Cometa rossa", RED, smooth(6), 1, 3),
  chase("sequenza-scia-blu", "Scia blu", BLUE, smooth(5), 1, 4),
  chase("sequenza-arcobaleno", "Sequenza arcobaleno", ({ index, count }) => hsv(index / Math.max(1, count)), forward(5)),
  chase("sequenza-colori", "Sequenza a colori", ({ t }) => hsv(Math.floor(t * 0.5) / 8), forward(4)),
  chase("sequenza-doppia", "Doppia sequenza", MAGENTA, forward(4), 2),
  parity("sequenza-pari-dispari", "Pari e dispari", 3, WHITE),
  parity("sequenza-pari-dispari-rapida", "Pari e dispari rapida", 8, YELLOW),
  pairs("sequenza-coppie", "A coppie", 3, ORANGE),
  spread("sequenza-dal-centro", "Dal centro", 4, true, WHITE),
  spread("sequenza-verso-centro", "Verso il centro", 4, false, WHITE),
];
