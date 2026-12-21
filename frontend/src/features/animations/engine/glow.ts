const cache = new Map<string, HTMLCanvasElement>();

export const glowSprite = (color: string, size = 128): HTMLCanvasElement => {
  const key = `${color}:${size}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext("2d");
  if (g) {
    const half = size / 2;
    const outer = g.createRadialGradient(half, half, 0, half, half, half);
    outer.addColorStop(0, "rgba(255,255,255,1)");
    outer.addColorStop(0.08, "#ffffff");
    outer.addColorStop(0.18, color);
    outer.addColorStop(0.38, color);
    outer.addColorStop(0.62, "rgba(0,0,0,0)");
    outer.addColorStop(1, "rgba(0,0,0,0)");
    g.globalAlpha = 0.85;
    g.fillStyle = outer;
    g.fillRect(0, 0, size, size);
    const halo = g.createRadialGradient(half, half, 0, half, half, half);
    halo.addColorStop(0, color);
    halo.addColorStop(0.35, color);
    halo.addColorStop(1, "rgba(0,0,0,0)");
    g.globalCompositeOperation = "lighter";
    g.globalAlpha = 0.35;
    g.fillStyle = halo;
    g.fillRect(0, 0, size, size);
    g.globalCompositeOperation = "source-over";
    g.globalAlpha = 1;
  }
  cache.set(key, canvas);
  return canvas;
};

export const drawGlow = (
  g: CanvasRenderingContext2D,
  sprite: HTMLCanvasElement,
  x: number,
  y: number,
  radius: number,
  alpha: number,
): void => {
  const clamped = Math.max(0, Math.min(1, alpha));
  if (clamped <= 0.002 || radius <= 0.2) return;
  g.globalAlpha = clamped;
  g.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
};

export const fadeFrame = (
  g: CanvasRenderingContext2D,
  width: number,
  height: number,
  amount: number,
  rgb = "0,0,0",
): void => {
  g.globalCompositeOperation = "source-over";
  g.globalAlpha = 1;
  g.fillStyle = `rgba(${rgb},${amount})`;
  g.fillRect(0, 0, width, height);
};

export const hsl = (hue: number, saturation: number, lightness: number, alpha = 1): string =>
  `hsla(${((hue % 360) + 360) % 360},${saturation}%,${lightness}%,${alpha})`;

