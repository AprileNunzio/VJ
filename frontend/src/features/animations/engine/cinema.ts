import { drawGlow, glowSprite } from "./glow.ts";

const bokehCache = new Map<string, HTMLCanvasElement>();
const vignetteCache = new Map<string, HTMLCanvasElement>();
let grainTile: HTMLCanvasElement | undefined;
let grainPattern: CanvasPattern | null | undefined;
let constrainedCache: boolean | undefined;

export const isConstrainedGpu = (): boolean => {
  if (constrainedCache !== undefined) return constrainedCache;
  let result = false;
  try {
    const cores = navigator.hardwareConcurrency || 4;
    const ua = navigator.userAgent.toLowerCase();
    const isArmLinux = ua.includes("linux") && (ua.includes("arm") || ua.includes("aarch64"));
    const probe = document.createElement("canvas");
    const gl = probe.getContext("webgl") ?? probe.getContext("experimental-webgl");
    if (gl && "getExtension" in gl) {
      const ctx = gl as WebGLRenderingContext;
      const ext = ctx.getExtension("WEBGL_debug_renderer_info");
      if (ext) {
        const renderer = String(ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? "").toLowerCase();
        if (
          renderer.includes("v3d") ||
          renderer.includes("vc4") ||
          renderer.includes("videocore") ||
          renderer.includes("swiftshader") ||
          renderer.includes("llvmpipe")
        ) {
          result = true;
        }
      }
    }
    if (isArmLinux && cores <= 4) result = true;
  } catch {
    result = false;
  }
  constrainedCache = result;
  return result;
};

const ensureGrainTile = (): HTMLCanvasElement => {
  if (grainTile) return grainTile;
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext("2d");
  if (g) {
    const img = g.createImageData(size, size);
    const data = img.data;
    let seed = 0x9e3779b9;
    for (let i = 0; i < data.length; i += 4) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const v = (seed >>> 24) & 0xff;
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }
  grainTile = canvas;
  return canvas;
};

export const bokehSprite = (color: string, size = 128): HTMLCanvasElement => {
  const key = `${color}:${size}`;
  const cached = bokehCache.get(key);
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext("2d");
  if (g) {
    const half = size / 2;
    const r = half * 0.88;
    const fill = g.createRadialGradient(half, half, r * 0.1, half, half, r);
    fill.addColorStop(0, "rgba(255,255,255,0.08)");
    fill.addColorStop(0.76, "rgba(255,255,255,0.14)");
    fill.addColorStop(0.92, color);
    fill.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = fill;
    g.beginPath();
    g.arc(half, half, r, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = color;
    g.globalAlpha = 0.55;
    g.lineWidth = Math.max(1.5, size * 0.02);
    g.beginPath();
    g.arc(half, half, r * 0.9, 0, Math.PI * 2);
    g.stroke();
    g.globalAlpha = 1;
  }
  bokehCache.set(key, canvas);
  return canvas;
};

export const drawAnamorphicFlare = (
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  alpha: number,
): void => {
  const a = Math.max(0, Math.min(1, alpha));
  if (a <= 0.005 || radius <= 1) return;
  const prev = g.globalCompositeOperation;
  g.globalCompositeOperation = "lighter";
  drawGlow(g, glowSprite(color, 128), x, y, radius * 0.65, a * 0.85);
  const stretch = radius * 3.8;
  const band = Math.max(1.5, radius * 0.08);
  const grad = g.createLinearGradient(x - stretch, y, x + stretch, y);
  grad.addColorStop(0, "rgba(0,0,0,0)");
  grad.addColorStop(0.32, color);
  grad.addColorStop(0.5, "#ffffff");
  grad.addColorStop(0.68, color);
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.globalAlpha = a * 0.72;
  g.fillStyle = grad;
  g.fillRect(x - stretch, y - band * 0.5, stretch * 2, band);
  g.globalAlpha = a * 0.28;
  g.fillRect(x - stretch * 0.7, y - band * 2.2, stretch * 1.4, band * 4.4);
  g.globalAlpha = 1;
  g.globalCompositeOperation = prev;
};

export const drawStarburst = (
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  alpha: number,
  rays = 4,
  rotation = 0,
): void => {
  const a = Math.max(0, Math.min(1, alpha));
  if (a <= 0.005 || radius <= 0.5) return;
  const prev = g.globalCompositeOperation;
  g.globalCompositeOperation = "lighter";
  g.save();
  g.translate(x, y);
  if (rotation !== 0) g.rotate(rotation);
  g.globalAlpha = a;
  g.fillStyle = color;
  const inner = Math.max(0.6, radius * 0.09);
  for (let i = 0; i < rays; i++) {
    const angle = (i / rays) * Math.PI * 2;
    g.save();
    g.rotate(angle);
    g.beginPath();
    g.moveTo(0, -radius);
    g.quadraticCurveTo(inner, -inner, inner * 1.8, 0);
    g.quadraticCurveTo(inner, inner, 0, radius);
    g.quadraticCurveTo(-inner, inner, -inner * 1.8, 0);
    g.quadraticCurveTo(-inner, -inner, 0, -radius);
    g.fill();
    g.restore();
  }
  g.fillStyle = "#ffffff";
  g.beginPath();
  g.arc(0, 0, Math.max(0.9, radius * 0.14), 0, Math.PI * 2);
  g.fill();
  g.restore();
  g.globalAlpha = 1;
  g.globalCompositeOperation = prev;
};

export const drawVignette = (g: CanvasRenderingContext2D, w: number, h: number, strength = 0.58): void => {
  const qw = Math.max(64, Math.round(w / 4));
  const qh = Math.max(64, Math.round(h / 4));
  const key = `${qw}x${qh}:${strength.toFixed(2)}`;
  let layer = vignetteCache.get(key);
  if (!layer) {
    layer = document.createElement("canvas");
    layer.width = qw;
    layer.height = qh;
    const lg = layer.getContext("2d");
    if (lg) {
      const cx = qw / 2;
      const cy = qh / 2;
      const outer = Math.hypot(cx, cy);
      const grad = lg.createRadialGradient(cx, cy, outer * 0.36, cx, cy, outer * 1.02);
      grad.addColorStop(0, "rgba(0,0,0,0)");
      grad.addColorStop(0.68, `rgba(0,0,0,${(strength * 0.25).toFixed(3)})`);
      grad.addColorStop(1, `rgba(0,0,0,${strength.toFixed(3)})`);
      lg.fillStyle = grad;
      lg.fillRect(0, 0, qw, qh);
    }
    if (vignetteCache.size > 16) vignetteCache.clear();
    vignetteCache.set(key, layer);
  }
  const prev = g.globalCompositeOperation;
  g.globalCompositeOperation = "source-over";
  g.globalAlpha = 1;
  g.drawImage(layer, 0, 0, w, h);
  g.globalCompositeOperation = prev;
};

export const drawFilmGrain = (g: CanvasRenderingContext2D, w: number, h: number, clock: number, alpha = 0.032): void => {
  if (alpha <= 0.001 || isConstrainedGpu()) return;
  const tile = ensureGrainTile();
  if (grainPattern === undefined) grainPattern = g.createPattern(tile, "repeat");
  if (!grainPattern) return;
  const prev = g.globalCompositeOperation;
  g.globalCompositeOperation = "overlay";
  g.globalAlpha = alpha;
  const ox = -Math.floor((clock * 97) % 128);
  const oy = -Math.floor((clock * 131) % 128);
  g.save();
  g.translate(ox, oy);
  g.fillStyle = grainPattern;
  g.fillRect(-ox, -oy, w, h);
  g.restore();
  g.globalAlpha = 1;
  g.globalCompositeOperation = prev;
};

export const drawRidgeSilhouette = (
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  horizonY: number,
  amplitude: number,
  color: string,
  phase: number,
): void => {
  const prev = g.globalCompositeOperation;
  g.globalCompositeOperation = "source-over";
  g.globalAlpha = 1;
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(0, h);
  const steps = 80;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = t * w;
    const y =
      horizonY -
      Math.abs(Math.sin(t * 4.2 + phase)) * amplitude * 0.65 -
      Math.abs(Math.sin(t * 9.7 + phase * 1.9)) * amplitude * 0.25 -
      Math.abs(Math.sin(t * 21.3 - phase * 0.8)) * amplitude * 0.1;
    g.lineTo(x, y);
  }
  g.lineTo(w, h);
  g.closePath();
  g.fill();
  g.globalCompositeOperation = prev;
};
