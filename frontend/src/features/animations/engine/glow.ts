const cache = new Map<string, HTMLCanvasElement>();

export const glowSprite = (color: string, size = 64): HTMLCanvasElement => {
  const key = `${color}:${size}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext("2d");
  if (g) {
    const half = size / 2;
    const gradient = g.createRadialGradient(half, half, 0, half, half, half);
    gradient.addColorStop(0, "#ffffff");
    gradient.addColorStop(0.18, color);
    gradient.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gradient;
    g.fillRect(0, 0, size, size);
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
  g.globalAlpha = Math.max(0, Math.min(1, alpha));
  g.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
};

export const fadeFrame = (g: CanvasRenderingContext2D, width: number, height: number, amount: number): void => {
  g.globalCompositeOperation = "source-over";
  g.globalAlpha = 1;
  g.fillStyle = `rgba(0,0,0,${amount})`;
  g.fillRect(0, 0, width, height);
};

export const hsl = (hue: number, saturation: number, lightness: number, alpha = 1): string =>
  `hsla(${hue % 360},${saturation}%,${lightness}%,${alpha})`;
