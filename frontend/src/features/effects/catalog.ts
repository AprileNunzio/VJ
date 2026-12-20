import { CHASE } from "./catalog-chase.ts";
import { COLORI } from "./catalog-colori.ts";
import { DIMMER } from "./catalog-dimmer.ts";
import { MOVIMENTO } from "./catalog-movimento.ts";
import { PARTY } from "./catalog-party.ts";
import { RITMO } from "./catalog-ritmo.ts";
import { SPOT } from "./catalog-spot.ts";
import { STROBO } from "./catalog-strobo.ts";
import type { EffectDefinition } from "./effect-types.ts";

export const EFFECTS: readonly EffectDefinition[] = [...STROBO, ...SPOT, ...RITMO, ...CHASE, ...COLORI, ...DIMMER, ...MOVIMENTO, ...PARTY];

export const QUICK_EFFECT_IDS: readonly string[] = ["occhio-di-bue", "strobo", "strobo-veloce", "ritmata-128", "arcobaleno", "polizia", "disco-ball", "fulmine"];

export const findEffect = (id: string): EffectDefinition | undefined => EFFECTS.find((effect) => effect.id === id);
