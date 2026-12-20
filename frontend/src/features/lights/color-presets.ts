export interface ColorPreset {
  readonly label: string;
  readonly rgb: readonly [number, number, number];
  readonly white: number;
}

export const COLOR_PRESETS: readonly ColorPreset[] = [
  { label: "Rosso", rgb: [255, 0, 0], white: 0 },
  { label: "Arancio", rgb: [255, 90, 0], white: 0 },
  { label: "Giallo", rgb: [255, 200, 0], white: 0 },
  { label: "Verde", rgb: [0, 255, 0], white: 0 },
  { label: "Ciano", rgb: [0, 255, 255], white: 0 },
  { label: "Blu", rgb: [0, 0, 255], white: 0 },
  { label: "Viola", rgb: [150, 0, 255], white: 0 },
  { label: "Rosa", rgb: [255, 0, 140], white: 0 },
  { label: "Bianco", rgb: [255, 255, 255], white: 255 },
];

export const hexToRgb = (hex: string): readonly [number, number, number] | undefined => {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!match) return undefined;
  return [parseInt(match[1] ?? "0", 16), parseInt(match[2] ?? "0", 16), parseInt(match[3] ?? "0", 16)];
};

export const rgbToHex = (rgb: readonly number[]): string =>
  `#${rgb
    .slice(0, 3)
    .map((value) => Math.min(255, Math.max(0, value)).toString(16).padStart(2, "0"))
    .join("")}`;
