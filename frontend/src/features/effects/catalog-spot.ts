import { BLUE, MAGENTA, ORANGE, RED, WARM, WHITE, css, sine, triangle } from "./effect-math.ts";
import type { EffectDefinition, EffectFrame, Rgb } from "./effect-types.ts";

const spot = (id: string, name: string, color: Rgb, tilt: number, level: (t: number) => number = () => 1): EffectDefinition => ({
  id,
  name,
  category: "spot",
  swatch: css(color),
  frame: ({ t }): EffectFrame => ({ level: level(t), color, pan: 0.5, tilt }),
});

const roaming = (id: string, name: string, color: Rgb, motion: (t: number) => readonly [number, number]): EffectDefinition => ({
  id,
  name,
  category: "spot",
  swatch: css(color),
  frame: ({ t }): EffectFrame => {
    const [pan, tilt] = motion(t);
    return { level: 1, color, pan, tilt };
  },
});

export const SPOT: readonly EffectDefinition[] = [
  spot("occhio-di-bue", "Occhio di bue", WHITE, 0.5),
  spot("occhio-di-bue-caldo", "Occhio di bue caldo", WARM, 0.5),
  spot("occhio-di-bue-pubblico", "Occhio sul pubblico", WHITE, 0.65),
  spot("occhio-di-bue-alto", "Occhio in alto", WHITE, 0.3),
  spot("spot-rosso", "Spot rosso", RED, 0.5),
  spot("spot-blu", "Spot blu", BLUE, 0.5),
  spot("spot-magenta", "Spot magenta", MAGENTA, 0.5),
  spot("spot-ambra", "Spot ambra", ORANGE, 0.5),
  spot("spot-pulsante", "Spot pulsante", WHITE, 0.5, (t) => 0.35 + 0.65 * sine(t * 0.8)),
  spot("spot-respiro", "Spot che respira", WARM, 0.5, (t) => 0.2 + 0.8 * sine(t * 0.3)),
  spot("spot-lampeggio", "Spot lampeggiante", WHITE, 0.5, (t) => (Math.floor(t * 2) % 2 === 0 ? 1 : 0.05)),
  roaming("spot-ricerca", "Spot di ricerca", WHITE, (t) => [0.25 + 0.5 * triangle(t * 0.15), 0.5 + 0.12 * Math.sin(t * 0.9)]),
  roaming("spot-cerchio", "Spot in cerchio", WARM, (t) => [0.5 + 0.18 * Math.cos(t * 0.8), 0.5 + 0.12 * Math.sin(t * 0.8)]),
  roaming("spot-platea", "Spot sulla platea", WHITE, (t) => [0.5 + 0.3 * Math.sin(t * 0.4), 0.62 + 0.05 * Math.sin(t * 1.3)]),
];
