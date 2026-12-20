import type { Rgb } from "./effect-types.ts";

export const clamp = (value: number, low = 0, high = 1): number => Math.min(high, Math.max(low, value));

export const fract = (value: number): number => value - Math.floor(value);

export const saw = (phase: number): number => fract(phase);

export const triangle = (phase: number): number => 1 - Math.abs(2 * fract(phase) - 1);

export const sine = (phase: number): number => 0.5 - 0.5 * Math.cos(2 * Math.PI * phase);

export const square = (phase: number, duty = 0.5): number => (fract(phase) < duty ? 1 : 0);

export const noise = (seed: number): number => {
  let state = (Math.floor(seed) * 0x9e3779b1) >>> 0;
  state = Math.imul(state ^ (state >>> 15), 0x85ebca6b) >>> 0;
  state = Math.imul(state ^ (state >>> 13), 0xc2b2ae35) >>> 0;
  return ((state ^ (state >>> 16)) >>> 0) / 0xffffffff;
};

export const hsv = (hue: number, saturation = 1, value = 1): Rgb => {
  const h = fract(hue) * 6;
  const sector = Math.floor(h);
  const f = h - sector;
  const p = value * (1 - saturation);
  const q = value * (1 - saturation * f);
  const r = value * (1 - saturation * (1 - f));
  const table: readonly Rgb[] = [
    [value, r, p],
    [q, value, p],
    [p, value, r],
    [p, q, value],
    [r, p, value],
    [value, p, q],
  ];
  const [red, green, blue] = table[sector % 6] ?? [0, 0, 0];
  return [Math.round(red * 255), Math.round(green * 255), Math.round(blue * 255)];
};

export const mix = (from: Rgb, to: Rgb, amount: number): Rgb => {
  const k = clamp(amount);
  return [
    Math.round(from[0] + (to[0] - from[0]) * k),
    Math.round(from[1] + (to[1] - from[1]) * k),
    Math.round(from[2] + (to[2] - from[2]) * k),
  ];
};

export const paletteAt = (palette: readonly Rgb[], position: number, smooth: boolean): Rgb => {
  const size = palette.length;
  const scaled = fract(position / size) * size;
  const base = Math.floor(scaled);
  const current = palette[base % size] ?? [0, 0, 0];
  if (!smooth) return current;
  return mix(current, palette[(base + 1) % size] ?? current, scaled - base);
};

export const css = (rgb: Rgb): string => `rgb(${rgb[0]} ${rgb[1]} ${rgb[2]})`;

export const WHITE: Rgb = [255, 255, 255];
export const WARM: Rgb = [255, 190, 110];
export const RED: Rgb = [255, 0, 0];
export const GREEN: Rgb = [0, 255, 60];
export const BLUE: Rgb = [0, 40, 255];
export const CYAN: Rgb = [0, 230, 255];
export const MAGENTA: Rgb = [255, 0, 200];
export const YELLOW: Rgb = [255, 220, 0];
export const ORANGE: Rgb = [255, 110, 0];
export const VIOLET: Rgb = [150, 0, 255];
export const PINK: Rgb = [255, 70, 140];
export const BLACK: Rgb = [0, 0, 0];
