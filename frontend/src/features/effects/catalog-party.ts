import {
  BLUE,
  CYAN,
  GREEN,
  MAGENTA,
  ORANGE,
  PINK,
  RED,
  VIOLET,
  WARM,
  WHITE,
  YELLOW,
  css,
  fract,
  hsv,
  mix,
  noise,
  paletteAt,
  sine,
  square,
  triangle,
} from "./effect-math.ts";
import type { EffectContext, EffectDefinition, EffectFrame, Rgb } from "./effect-types.ts";

const party = (id: string, name: string, swatch: Rgb, frame: (context: EffectContext) => EffectFrame): EffectDefinition => ({
  id,
  name,
  category: "party",
  swatch: css(swatch),
  frame,
});

const lightning = (context: EffectContext): number => {
  const slot = Math.floor(context.t * 2);
  if (noise(slot * 5 + context.index) < 0.75) return 0;
  const local = fract(context.t * 2);
  return local < 0.08 || (local > 0.16 && local < 0.22) ? 1 : 0;
};

export const PARTY: readonly EffectDefinition[] = [
  party("disco-ball", "Palla da discoteca", MAGENTA, ({ t, index }) => ({
    level: 0.35 + 0.65 * noise(Math.floor(t * 10) + index * 53),
    color: hsv(noise(Math.floor(t * 4) + index * 19)),
    pan: 0.5 + 0.3 * Math.sin(t * 0.7 + index),
    tilt: 0.45 + 0.15 * Math.cos(t * 1.1 + index),
  })),
  party("club", "Club", VIOLET, ({ t, index }) => ({
    level: 0.4 + 0.6 * square(t * 2 + index * 0.25, 0.5),
    color: paletteAt([VIOLET, MAGENTA, BLUE], t * 0.5 + index, true),
    pan: 0.5 + 0.25 * Math.sin(t * 0.8 + index),
    tilt: 0.45 + 0.1 * Math.sin(t * 1.6),
  })),
  party("rave", "Rave", GREEN, ({ t, index }) => ({
    level: square(t * 8 + index * 0.1, 0.35),
    color: hsv(Math.floor(t * 2) / 6 + index * 0.1),
    pan: 0.2 + 0.6 * noise(Math.floor(t * 4) + index * 7),
    tilt: 0.3 + 0.4 * noise(Math.floor(t * 4) + index * 11),
  })),
  party("techno", "Techno", BLUE, ({ t, index }) => ({
    level: Math.exp(-fract(t * 2.2) * 4) * (index % 2 ? 1 : 0.6) + 0.1,
    color: paletteAt([BLUE, CYAN, WHITE], Math.floor(t * 2.2), false),
    pan: 0.5 + 0.2 * Math.sin(t * 0.5 + index),
    tilt: 0.45,
  })),
  party("house", "House", ORANGE, ({ t, index }) => ({
    level: 0.5 + 0.5 * sine(t * 2.1 + index * 0.2),
    color: paletteAt([ORANGE, PINK, YELLOW, MAGENTA], t * 0.4, true),
    pan: 0.5 + 0.2 * Math.sin(t * 0.6 + index * 0.5),
    tilt: 0.5 + 0.1 * Math.sin(t * 1.2),
  })),
  party("polizia", "Polizia", RED, ({ t, index }) => ({
    level: square(t * 6 + (index % 2) * 0.5, 0.4),
    color: index % 2 ? BLUE : RED,
  })),
  party("ambulanza", "Lampeggianti", BLUE, ({ t, index }) => ({
    level: square(t * 3, 0.5) === (index % 2 === 0 ? 1 : 0) ? 1 : 0.05,
    color: index % 2 ? WHITE : BLUE,
  })),
  party("fiamma", "Fiamma", ORANGE, ({ t, index }) => ({
    level: 0.5 + 0.5 * noise(Math.floor(t * 16) + index * 61),
    color: mix(RED, YELLOW, noise(Math.floor(t * 10) + index * 17) * 0.6),
  })),
  party("laser", "Laser", GREEN, ({ t, index }) => ({
    level: 1,
    color: index % 2 ? GREEN : CYAN,
    pan: 0.15 + 0.7 * triangle(t * 0.9 + index * 0.1),
    tilt: 0.35 + 0.2 * triangle(t * 1.7),
  })),
  party("alba", "Alba", YELLOW, ({ t }) => ({ level: 0.1 + 0.9 * triangle(t / 40), color: mix([40, 0, 90], WARM, triangle(t / 40)) })),
  party("tramonto", "Tramonto lento", ORANGE, ({ t }) => ({ level: 0.9 - 0.7 * triangle(t / 40), color: mix(YELLOW, VIOLET, triangle(t / 40)) })),
  party("fulmine", "Fulmini", WHITE, (context) => ({ level: lightning(context), color: [200, 210, 255] })),
  party("temporale", "Temporale", BLUE, (context) => ({
    level: Math.max(lightning(context), 0.15),
    color: lightning(context) > 0 ? [220, 230, 255] : [0, 20, 90],
  })),
  party("anni-80", "Anni 80", MAGENTA, ({ t, index }) => ({
    level: 1,
    color: (Math.floor(t * 0.8) + index) % 2 ? CYAN : MAGENTA,
  })),
  party("matrimonio", "Matrimonio", WARM, ({ t, index }) => ({
    level: 0.55 + 0.35 * sine(t * 0.15 + index * 0.3),
    color: paletteAt([WARM, [255, 150, 90], [255, 210, 160]], t * 0.1 + index * 0.2, true),
  })),
  party("lounge", "Lounge", VIOLET, ({ t, index }) => ({
    level: 0.45 + 0.35 * sine(t * 0.12 + index * 0.4),
    color: paletteAt([VIOLET, BLUE, CYAN], t * 0.08 + index * 0.25, true),
  })),
  party("festa", "Festa", PINK, ({ t, index }) => ({
    level: 0.6 + 0.4 * sine(t * 3 + index),
    color: hsv(t * 0.15 + index * 0.17),
    pan: 0.5 + 0.2 * Math.sin(t + index),
    tilt: 0.5 + 0.1 * Math.cos(t * 1.4 + index),
  })),
  party("karaoke", "Karaoke", YELLOW, ({ t, index }) => ({
    level: 0.5 + 0.5 * sine(t * 0.5),
    color: paletteAt([YELLOW, PINK, CYAN, GREEN], t * 0.3 + index * 0.4, true),
  })),
  party("ghiaccio-blu", "Notte polare", CYAN, ({ t, index }) => ({
    level: 0.3 + 0.7 * sine(t * 0.2 + index * 0.15),
    color: paletteAt([WHITE, CYAN, BLUE], t * 0.15 + index * 0.2, true),
  })),
];
