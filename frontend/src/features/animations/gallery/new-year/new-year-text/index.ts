import { drawGlow, fadeFrame, glowSprite, hsl } from "../../../engine/glow.ts";
import { range } from "../../../engine/random.ts";
import type { AnimationDefinition } from "../../../engine/types.ts";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  tx: number;
  ty: number;
  hue: number;
}

type Stage = "gather" | "hold" | "scatter";

const STAGE_SECONDS: Readonly<Record<Stage, number>> = { gather: 3, hold: 3.5, scatter: 1.8 };
const NEXT_STAGE: Readonly<Record<Stage, Stage>> = { gather: "hold", hold: "scatter", scatter: "gather" };

const sampleText = (text: string, w: number, h: number): Array<[number, number]> => {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d", { willReadFrequently: true });
  if (!g) return [];
  g.fillStyle = "#fff";
  g.textAlign = "center";
  g.textBaseline = "middle";
  const size = Math.min(w / (text.length * 0.78), h * 0.3);
  g.font = `900 ${size}px system-ui, sans-serif`;
  g.fillText(text, w / 2, h / 2);
  const data = g.getImageData(0, 0, w, h).data;
  const step = Math.max(3, Math.round(Math.min(w, h) / 120));
  const points: Array<[number, number]> = [];
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      if ((data[(y * w + x) * 4 + 3] ?? 0) > 128) points.push([x, y]);
    }
  }
  return points;
};

export const newYearText: AnimationDefinition = {
  id: "new-year-text",
  name: "Auguri in particelle",
  category: "newYear",
  description: "Le particelle si radunano a comporre «Buon Anno» e poi esplodono.",
  accent: "#ff5e9c",
  create: ({ width, height, random, audio }) => {
    let w = width;
    let h = height;
    let stage: Stage = "gather";
    let elapsed = 0;
    let particles: Particle[] = [];
    const sprites = Array.from({ length: 12 }, (_, i) => glowSprite(hsl(i * 30, 100, 62), 32));
    const text = `BUON ${new Date().getFullYear() + 1}`;
    const build = (): void => {
      particles = sampleText(text, w, h).map(([tx, ty]) => ({
        x: random() * w,
        y: random() * h,
        vx: 0,
        vy: 0,
        tx,
        ty,
        hue: (tx / w) * 300 + 20,
      }));
    };
    build();
    return {
      update(dt) {
        elapsed += dt;
        if (elapsed > STAGE_SECONDS[stage]) {
          elapsed = 0;
          stage = NEXT_STAGE[stage];
          if (stage === "hold") [659.25, 830.61, 987.77].forEach((f, i) => audio.bell(f, i * 0.12));
          if (stage === "scatter") {
            audio.noise(0.9, { gain: 0.3, cutoff: 1200 });
            particles = particles.map((p) => {
              const angle = random() * Math.PI * 2;
              const speed = range(random, 150, 700);
              return { ...p, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed };
            });
          }
          if (stage === "gather") particles = particles.map((p) => ({ ...p, vx: 0, vy: 0 }));
        }
        particles = particles.map((p) => {
          if (stage === "scatter") return { ...p, x: p.x + p.vx * dt, y: p.y + p.vy * dt, vx: p.vx * 0.97, vy: p.vy * 0.97 + 120 * dt };
          const pull = stage === "gather" ? 3.2 : 8;
          return { ...p, x: p.x + (p.tx - p.x) * Math.min(1, pull * dt), y: p.y + (p.ty - p.y) * Math.min(1, pull * dt) };
        });
      },
      render(g) {
        fadeFrame(g, w, h, 0.25);
        g.globalCompositeOperation = "lighter";
        const shimmer = stage === "hold" ? 1 : 0.7;
        for (const p of particles) {
          g.globalAlpha = shimmer;
          const sprite = sprites[Math.floor((p.hue % 360) / 30)] ?? sprites[0];
          if (sprite) drawGlow(g, sprite, p.x, p.y, 6, shimmer * 0.9);
        }
        g.globalAlpha = 1;
        g.globalCompositeOperation = "source-over";
      },
      resize(nw, nh) {
        w = nw;
        h = nh;
        build();
      },
      dispose() {
        particles = [];
      },
    };
  },
};
