import { BLUE, CYAN, MAGENTA, RED, VIOLET, WHITE, css, hsv, noise, square } from "./effect-math.ts";
import type { EffectContext, EffectDefinition, EffectFrame, Rgb } from "./effect-types.ts";

type Phase = (context: EffectContext) => number;

const together: Phase = () => 0;
const alternate: Phase = ({ index }) => (index % 2) * 0.5;
const wave: Phase = ({ index, count }) => index / Math.max(1, count);

const strobe = (id: string, name: string, hz: number, duty: number, color: Rgb, phase: Phase = together): EffectDefinition => ({
  id,
  name,
  category: "strobo",
  swatch: css(color),
  frame: (context): EffectFrame => ({ level: square(context.t * hz + phase(context), duty), color }),
});

const burst = (id: string, name: string, flashes: number, color: Rgb): EffectDefinition => ({
  id,
  name,
  category: "strobo",
  swatch: css(color),
  frame: ({ t }): EffectFrame => {
    const cycle = (t % 1.6) / 1.6;
    const slot = cycle * 8;
    const on = slot < flashes * 2 && Math.floor(slot) % 2 === 0;
    return { level: on ? 1 : 0, color };
  },
});

const random = (id: string, name: string, hz: number, colorful: boolean): EffectDefinition => ({
  id,
  name,
  category: "strobo",
  swatch: colorful ? css(MAGENTA) : css(WHITE),
  frame: ({ t, index }): EffectFrame => {
    const step = Math.floor(t * hz);
    const on = noise(step * 31 + index * 7) > 0.55 && (t * hz) % 1 < 0.5;
    return { level: on ? 1 : 0, color: colorful ? hsv(noise(step * 13 + index)) : WHITE };
  },
});

export const STROBO: readonly EffectDefinition[] = [
  strobe("strobo-lento", "Strobo lento", 3, 0.2, WHITE),
  strobe("strobo", "Strobo", 6, 0.25, WHITE),
  strobe("strobo-medio", "Strobo medio", 10, 0.3, WHITE),
  strobe("strobo-veloce", "Strobo veloce", 14, 0.35, WHITE),
  strobe("strobo-ultra", "Strobo ultra", 16, 0.4, WHITE),
  strobe("strobo-alternato", "Strobo alternato", 6, 0.25, WHITE, alternate),
  strobe("strobo-onda", "Strobo a onda", 6, 0.25, WHITE, wave),
  strobe("strobo-rosso", "Strobo rosso", 8, 0.3, RED),
  strobe("strobo-blu", "Strobo blu", 8, 0.3, BLUE),
  strobe("strobo-ghiaccio", "Strobo ghiaccio", 8, 0.3, CYAN),
  strobe("strobo-uv", "Strobo viola", 8, 0.3, VIOLET),
  strobe("strobo-magenta", "Strobo magenta", 8, 0.3, MAGENTA),
  burst("flash-doppio", "Doppio flash", 2, WHITE),
  burst("flash-triplo", "Triplo flash", 3, WHITE),
  burst("flash-singolo", "Flash singolo", 1, WHITE),
  random("strobo-random", "Strobo casuale", 14, false),
  random("strobo-random-colori", "Strobo casuale colori", 12, true),
  {
    id: "strobo-arcobaleno",
    name: "Strobo arcobaleno",
    category: "strobo",
    swatch: css(hsv(0.8)),
    frame: ({ t }): EffectFrame => ({ level: square(t * 8, 0.3), color: hsv(Math.floor(t * 8) / 7) }),
  },
];
