import { BLUE, CYAN, MAGENTA, ORANGE, RED, WHITE, YELLOW, css, fract, hsv, noise } from "./effect-math.ts";
import type { EffectContext, EffectDefinition, EffectFrame, Rgb } from "./effect-types.ts";

const decay = (phase: number, speed: number): number => Math.exp(-fract(phase) * speed);

interface Beat {
  readonly id: string;
  readonly name: string;
  readonly bpm: number;
  readonly color: Rgb | ((beat: number, context: EffectContext) => Rgb);
  readonly level: (phase: number, context: EffectContext, beat: number) => number;
}

const make = (beat: Beat): EffectDefinition => ({
  id: beat.id,
  name: beat.name,
  category: "ritmo",
  swatch: css(typeof beat.color === "function" ? hsv(0.85) : beat.color),
  frame: (context): EffectFrame => {
    const phase = (context.t * beat.bpm) / 60;
    const number = Math.floor(phase);
    return {
      level: beat.level(phase, context, number),
      color: typeof beat.color === "function" ? beat.color(number, context) : beat.color,
    };
  },
});

const kick = (id: string, bpm: number, color: Rgb): EffectDefinition =>
  make({ id, name: `Ritmata ${bpm} BPM`, bpm, color, level: (phase) => decay(phase, 5) });

const heart = (phase: number): number => {
  const local = fract(phase);
  return Math.max(decay(local, 9), local > 0.3 ? 0.7 * decay(local - 0.3, 9) : 0);
};

export const RITMO: readonly EffectDefinition[] = [
  kick("ritmata-90", 90, WHITE),
  kick("ritmata-110", 110, WHITE),
  kick("ritmata-120", 120, WHITE),
  kick("ritmata-128", 128, WHITE),
  kick("ritmata-140", 140, WHITE),
  kick("ritmata-150", 150, WHITE),
  kick("ritmata-174", 174, WHITE),
  make({ id: "ritmata-colori", name: "Ritmata a colori", bpm: 128, color: (beat) => hsv(noise(beat * 17)), level: (phase) => decay(phase, 4) }),
  make({ id: "ritmata-rosso-blu", name: "Ritmata rosso e blu", bpm: 120, color: (beat) => (beat % 2 ? BLUE : RED), level: (phase) => decay(phase, 4) }),
  make({ id: "ritmata-ciano-magenta", name: "Ritmata ciano e magenta", bpm: 124, color: (beat) => (beat % 2 ? CYAN : MAGENTA), level: (phase) => decay(phase, 4) }),
  make({ id: "ritmata-alternata", name: "Ritmata alternata", bpm: 120, color: WHITE, level: (phase, { index }, beat) => ((beat + index) % 2 === 0 ? decay(phase, 4) : 0) }),
  make({ id: "ritmata-sequenza", name: "Ritmata in sequenza", bpm: 240, color: ORANGE, level: (phase, { index, count }, beat) => (beat % count === index ? decay(phase, 3) : 0) }),
  make({ id: "ritmata-controtempo", name: "Controtempo", bpm: 128, color: YELLOW, level: (phase) => decay(phase + 0.5, 6) }),
  make({ id: "ritmata-battito", name: "Battito di cuore", bpm: 72, color: RED, level: (phase) => heart(phase) }),
  make({ id: "ritmata-mezzo-tempo", name: "Mezzo tempo", bpm: 64, color: MAGENTA, level: (phase) => decay(phase, 3) }),
  make({ id: "ritmata-doppia", name: "Ritmata doppia", bpm: 256, color: WHITE, level: (phase) => decay(phase, 7) }),
  make({
    id: "ritmata-build-up",
    name: "Build up",
    bpm: 60,
    color: WHITE,
    level: (_phase, { t }) => {
      const cycle = (t % 16) / 16;
      const rate = 1 + cycle * 7;
      return fract(t * rate) < 0.5 ? 0.25 + 0.75 * cycle : 0;
    },
  }),
  make({ id: "ritmata-morbida", name: "Ritmata morbida", bpm: 100, color: (beat) => hsv(beat * 0.07), level: (phase) => 0.5 - 0.5 * Math.cos(2 * Math.PI * phase) }),
];
