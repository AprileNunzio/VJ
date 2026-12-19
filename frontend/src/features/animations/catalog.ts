import type { AnimationDefinition } from "./engine/types.ts";
import { christmasTree } from "./gallery/christmas/christmas-tree/index.ts";
import { northernAurora } from "./gallery/christmas/northern-aurora/index.ts";
import { ornamentRain } from "./gallery/christmas/ornament-rain/index.ts";
import { shootingStars } from "./gallery/christmas/shooting-stars/index.ts";
import { snowfall } from "./gallery/christmas/snowfall/index.ts";
import { stringLights } from "./gallery/christmas/string-lights/index.ts";
import { champagneBubbles } from "./gallery/new-year/champagne-bubbles/index.ts";
import { confettiCannon } from "./gallery/new-year/confetti-cannon/index.ts";
import { countdown } from "./gallery/new-year/countdown/index.ts";
import { fireworks } from "./gallery/new-year/fireworks/index.ts";
import { goldenGlitter } from "./gallery/new-year/golden-glitter/index.ts";
import { newYearText } from "./gallery/new-year/new-year-text/index.ts";
import { neonTunnel } from "./gallery/modern/neon-tunnel/index.ts";
import { particleVortex } from "./gallery/modern/particle-vortex/index.ts";
import { plasmaWaves } from "./gallery/modern/plasma-waves/index.ts";

export const ANIMATIONS: readonly AnimationDefinition[] = [
  snowfall,
  christmasTree,
  stringLights,
  northernAurora,
  shootingStars,
  ornamentRain,
  fireworks,
  countdown,
  confettiCannon,
  champagneBubbles,
  newYearText,
  goldenGlitter,
  neonTunnel,
  particleVortex,
  plasmaWaves,
];

export const findAnimation = (id: string): AnimationDefinition | undefined =>
  ANIMATIONS.find((animation) => animation.id === id);
