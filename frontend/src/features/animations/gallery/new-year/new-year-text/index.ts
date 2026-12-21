import { drawFilmGrain, drawStarburst, drawVignette } from "../../../engine/cinema.ts";
import { drawGlow, fadeFrame, glowSprite, hsl } from "../../../engine/glow.ts";
import { range } from "../../../engine/random.ts";
import type { AnimationDefinition } from "../../../engine/types.ts";

interface Particle {
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  tx: number;
  ty: number;
  hue: number;
}

type Stage = "gather" | "hold" | "scatter";

const STAGE_SECONDS: Readonly<Record<Stage, number>> = { gather: 2.8, hold: 3.6, scatter: 1.9 };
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
  const size = Math.min(w / (text.length * 0.76), h * 0.32);
  g.font = `900 ${size}px system-ui, sans-serif`;
  g.fillText(text, w / 2, h / 2);
  const data = g.getImageData(0, 0, w, h).data;
  const step = Math.max(3, Math.round(Math.min(w, h) / 140));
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
  description: "Tipografia di luce che converge con scia luminosa ed esplode in scintille.",
  accent: "#ff5e9c",
  create: ({ width, height, random, audio }) => {
    let w = width;
    let h = height;
    let clock = 0;
    let stage: Stage = "gather";
    let elapsed = 0;
    let particles: Particle[] = [];
    const sprites = Array.from({ length: 18 }, (_, i) => glowSprite(hsl(i * 20, 100, 64), 64));
    const text = `BUON ${new Date().getFullYear() + 1}`;
    const build = (): void => {
      particles = sampleText(text, w, h).map(([tx, ty]) => {
        const x = random() * w;
        const y = random() * h;
        return { x, y, px: x, py: y, vx: 0, vy: 0, tx, ty, hue: (tx / w) * 300 + 20 };
      });
    };
    build();
    return {
      update(dt) {
        clock += dt;
        elapsed += dt;
        if (elapsed > STAGE_SECONDS[stage]) {
          elapsed = 0;
          stage = NEXT_STAGE[stage];
          if (stage === "hold") [659.25, 830.61, 987.77].forEach((f, i) => audio.bell(f, i * 0.12));
          if (stage === "scatter") {
            audio.noise(0.9, { gain: 0.28, cutoff: 1200 });
            particles = particles.map((p) => {
              const angle = Math.atan2(p.y - h / 2, p.x - w / 2) + range(random, -0.45, 0.45);
              const speed = range(random, 220, 820);
              return { ...p, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed };
            });
          }
          if (stage === "gather") {
            particles = particles.map((p) => ({ ...p, vx: 0, vy: 0 }));
          }
        }
        particles = particles.map((p) => {
          if (stage === "scatter") {
            return {
              ...p,
              px: p.x,
              py: p.y,
              x: p.x + p.vx * dt,
              y: p.y + p.vy * dt,
              vx: p.vx * 0.968,
              vy: p.vy * 0.968 + 140 * dt,
            };
          }
          const pull = stage === "gather" ? 3.8 : 10;
          const k = Math.min(1, pull * dt);
          return {
            ...p,
            px: p.x,
            py: p.y,
            x: p.x + (p.tx - p.x) * k,
            y: p.y + (p.ty - p.y) * k,
          };
        });
      },
      render(g) {
        fadeFrame(g, w, h, 0.22, "3,4,14");
        g.globalCompositeOperation = "lighter";
        const sweepX = ((elapsed / STAGE_SECONDS.hold) * 1.4 - 0.2) * w;
        g.lineCap = "round";
        for (const p of particles) {
          const boost = stage === "hold" ? Math.max(0, 1 - Math.abs(p.x - sweepX) / (w * 0.14)) : 0;
          const idx = Math.floor((((p.hue + clock * 18) % 360) + 360) % 360 / 20);
          const sprite = sprites[idx] ?? sprites[0]!;
          if (stage === "scatter") {
            g.globalAlpha = 0.85;
            g.strokeStyle = hsl(p.hue + clock * 18, 100, 72);
            g.lineWidth = 2.2;
            g.beginPath();
            g.moveTo(p.px, p.py);
            g.lineTo(p.x, p.y);
            g.stroke();
          }
          drawGlow(g, sprite, p.x, p.y, (stage === "hold" ? 6.5 : 5.5) + boost * 8, 0.72 + boost * 0.28);
          if (boost > 0.82 && Math.sin(clock * 22 + p.x) > 0.85) {
            drawStarburst(g, p.x, p.y, 12, "#ffffff", boost, 4);
          }
        }
        drawVignette(g, w, h, 0.56);
        drawFilmGrain(g, w, h, clock, 0.024);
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
