import { BLUE, CYAN, GREEN, MAGENTA, ORANGE, PINK, RED, VIOLET, WARM, WHITE, YELLOW, css, hsv, noise, paletteAt, sine } from "./effect-math.ts";
import type { EffectDefinition, EffectFrame, Rgb } from "./effect-types.ts";

const rainbow = (id: string, name: string, speed: number, spreadOut: number): EffectDefinition => ({
  id,
  name,
  category: "colori",
  swatch: css(hsv(0.55)),
  frame: ({ t, index, count }): EffectFrame => ({ level: 1, color: hsv(t * speed + (index / Math.max(1, count)) * spreadOut) }),
});

const blend = (id: string, name: string, palette: readonly Rgb[], seconds: number): EffectDefinition => ({
  id,
  name,
  category: "colori",
  swatch: css(palette[0] ?? WHITE),
  frame: ({ t, index }): EffectFrame => ({ level: 1, color: paletteAt(palette, t / seconds + index * 0.15, true) }),
});

const stepped = (id: string, name: string, palette: readonly Rgb[], seconds: number): EffectDefinition => ({
  id,
  name,
  category: "colori",
  swatch: css(palette[1] ?? WHITE),
  frame: ({ t }): EffectFrame => ({ level: 1, color: paletteAt(palette, Math.floor(t / seconds), false) }),
});

const flicker = (id: string, name: string, palette: readonly Rgb[]): EffectDefinition => ({
  id,
  name,
  category: "colori",
  swatch: css(palette[0] ?? WHITE),
  frame: ({ t, index }): EffectFrame => {
    const pick = noise(Math.floor(t * 9) * 5 + index * 3);
    return { level: 0.55 + 0.45 * noise(Math.floor(t * 18) + index * 101), color: paletteAt(palette, pick * palette.length, true) };
  },
});

export const COLORI: readonly EffectDefinition[] = [
  rainbow("arcobaleno-lento", "Arcobaleno lento", 0.04, 0),
  rainbow("arcobaleno", "Arcobaleno", 0.1, 0),
  rainbow("arcobaleno-veloce", "Arcobaleno veloce", 0.35, 0),
  rainbow("arcobaleno-onda", "Onda arcobaleno", 0.1, 1),
  rainbow("arcobaleno-onda-veloce", "Onda arcobaleno veloce", 0.3, 1),
  blend("colori-caldi", "Colori caldi", [RED, ORANGE, YELLOW, WARM], 3),
  blend("colori-freddi", "Colori freddi", [BLUE, CYAN, VIOLET, [60, 120, 255]], 3),
  blend("colori-fuoco", "Fuoco", [RED, ORANGE, [255, 40, 0], YELLOW], 1.2),
  blend("colori-ghiaccio", "Ghiaccio", [WHITE, CYAN, [120, 190, 255], BLUE], 4),
  blend("colori-tramonto", "Tramonto", [YELLOW, ORANGE, PINK, VIOLET], 5),
  blend("colori-oceano", "Oceano", [BLUE, CYAN, [0, 120, 200], [0, 200, 150]], 4),
  blend("colori-aurora", "Aurora", [GREEN, CYAN, VIOLET, [0, 255, 160]], 5),
  blend("colori-foresta", "Foresta", [GREEN, [20, 140, 40], YELLOW, [120, 255, 0]], 5),
  blend("colori-neon", "Neon", [MAGENTA, CYAN, GREEN, YELLOW], 2),
  blend("colori-pastello", "Pastello", [[255, 170, 200], [170, 210, 255], [200, 255, 200], [255, 240, 170]], 4),
  blend("colori-rosso-blu", "Rosso e blu", [RED, BLUE], 2.5),
  blend("colori-ciano-magenta", "Ciano e magenta", [CYAN, MAGENTA], 2.5),
  blend("colori-verde-viola", "Verde e viola", [GREEN, VIOLET], 2.5),
  blend("colori-giallo-blu", "Giallo e blu", [YELLOW, BLUE], 2.5),
  stepped("colori-scatti", "Colori a scatti", [RED, GREEN, BLUE, YELLOW, MAGENTA, CYAN], 0.5),
  stepped("colori-primari", "Colori primari", [RED, GREEN, BLUE], 1),
  stepped("colori-rgb-veloce", "RGB veloce", [RED, GREEN, BLUE], 0.2),
  flicker("colori-casuali", "Colori casuali", [RED, ORANGE, YELLOW, GREEN, CYAN, BLUE, VIOLET, MAGENTA]),
  flicker("colori-candela", "Candela", [ORANGE, WARM, [255, 150, 40]]),
  {
    id: "colori-respiro-colore",
    name: "Respiro di colore",
    category: "colori",
    swatch: css(MAGENTA),
    frame: ({ t }): EffectFrame => ({ level: 0.2 + 0.8 * sine(t * 0.25), color: hsv(t * 0.03) }),
  },
];
