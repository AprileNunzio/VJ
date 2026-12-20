export type Rgb = readonly [number, number, number];

export type EffectCategory = "strobo" | "spot" | "ritmo" | "chase" | "colori" | "dimmer" | "movimento" | "party";

export interface EffectContext {
  readonly t: number;
  readonly index: number;
  readonly count: number;
}

export interface EffectFrame {
  readonly level: number;
  readonly color?: Rgb;
  readonly pan?: number;
  readonly tilt?: number;
}

export interface EffectDefinition {
  readonly id: string;
  readonly name: string;
  readonly category: EffectCategory;
  readonly swatch: string;
  readonly frame: (context: EffectContext) => EffectFrame;
}

export const CATEGORIES: readonly { readonly id: EffectCategory; readonly label: string }[] = [
  { id: "strobo", label: "Strobo" },
  { id: "spot", label: "Occhio di bue" },
  { id: "ritmo", label: "Ritmata" },
  { id: "chase", label: "Sequenze" },
  { id: "colori", label: "Colori" },
  { id: "dimmer", label: "Luminosità" },
  { id: "movimento", label: "Movimento" },
  { id: "party", label: "Discoteca" },
];
